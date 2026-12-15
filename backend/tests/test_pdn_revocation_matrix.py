"""Интеграционные и модульные тесты матрицы ПДн, каскадного отзыва и анонимизации."""

from datetime import date, timedelta
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

import pytest
from django.conf import settings
from django.utils import timezone

from src.admissions.models import GroupApplication, GuestApplicant, GuestChild
from src.authn.models import PortalScope, UserSession
from src.dictionaries.models import (
    AgeCategory,
    Classroom,
    ContactType,
    Language,
    Level,
    RelationType,
)
from src.education.models import (
    AttendanceStatus,
    Certificate,
    ElectronicJournal,
    GroupLesson,
    GroupMember,
    LessonGrade,
    Schedule,
    ScheduleStatus,
    StudyGroup,
    StudyGroupLifecycleStatus,
    StudyPlan,
)
from src.users.models import (
    ClientLifecycleStatus,
    ClientProfile,
    ClientRelationship,
    ConsentActionType,
    ConsentSignMethod,
    ContractConsentAudit,
    ContractType,
    EmployeeProfile,
    EmployeeRole,
    LegalBasisDataCategory,
    PersonalDataCategory,
    PersonContact,
)
from src.users.pdn_revocation_services import (
    compute_email_hash,
    get_allowed_pdn_categories,
)
from src.users.services import confirm_client_consent, revoke_client_consent


@pytest.fixture
def pdn_env(db, user_factory, tmp_path, monkeypatch):
    """Создаёт изолированное окружение с двумя клиентами, ребёнком, заявкой, оценкой и сертификатом."""
    monkeypatch.setattr(settings, "MEDIA_ROOT", tmp_path)
    marker = f"TEST_PDN_{uuid4().hex[:8]}"

    lang = Language.objects.create(code="en", name="Английский", is_active=True)
    level = Level.objects.create(code="A2", name="Базовый", order=1, is_active=True)
    age_cat = AgeCategory.objects.create(
        code="teens", name="Подростки", age_from=12, age_to=17, is_active=True
    )
    classroom = Classroom.objects.create(name="Каб. 101", capacity=10, is_active=True)
    plan = StudyPlan.objects.create(
        name="Английский A2",
        code="UP-PDN-1",
        language=lang,
        level=level,
        age_category=age_cat,
        is_active=True,
    )
    group = StudyGroup.objects.create(
        code="GRP-PDN-1",
        name="Группа ПДн",
        language=lang,
        level=level,
        age_category_ref=age_cat,
        default_classroom=classroom,
        study_plan=plan,
        start_date=timezone.localdate() - timedelta(days=5),
        capacity=10,
        lifecycle_status=StudyGroupLifecycleStatus.ACTIVE,
        is_enrollment_open=False,
    )

    contact_type = ContactType.objects.create(name="Telegram", code="telegram")
    rel_type = RelationType.objects.create(name="Мать")

    # Целевой ученик (несовершеннолетний)
    child_email = f"{marker}_child@example.local"
    child_user = user_factory(
        email=f"{marker}_child@example.com",
        email=child_email,
        first_name=f"{marker}_Имя",
        last_name=f"{marker}_Фамилия",
        middle_name=f"{marker}_Отчество",
        birth_date=date(2012, 5, 10),
        primary_phone="+79990001122",
    )
    child = ClientProfile.objects.create(
        user=child_user,
        notes=f"Заметка {marker}",
        lifecycle_status=ClientLifecycleStatus.ACTIVE,
    )
    PersonContact.objects.create(
        person=child_user,
        contact_type=contact_type,
        value=f"@{marker}_tg",
    )
    UserSession.objects.create(user=child_user, portal=PortalScope.CABINET)

    # Родитель
    parent_user = user_factory(
        email=f"{marker}_parent@example.com",
        email=f"{marker}_parent@example.local",
        first_name="Анна",
        last_name="Родителева",
        primary_phone="+79990003344",
    )
    parent = ClientProfile.objects.create(
        user=parent_user,
        lifecycle_status=ClientLifecycleStatus.ACTIVE,
    )
    ClientRelationship.objects.create(
        parent_client=parent,
        child_client=child,
        relation_type=rel_type,
    )

    # Второй независимый клиент
    other_user = user_factory(
        email=f"{marker}_other@example.com",
        email="other@example.local",
        first_name="Ольга",
        last_name="Независимая",
        primary_phone="+79990005566",
    )
    other = ClientProfile.objects.create(
        user=other_user,
        notes="Чужая заметка",
        lifecycle_status=ClientLifecycleStatus.ACTIVE,
    )

    # Все 4 согласия/договора для целевого ученика (публикацию подписывает представитель)
    for ctype in (
        ContractType.EDUCATION,
        ContractType.PDN,
        ContractType.MARKETING,
    ):
        confirm_client_consent(
            child,
            contract_type=ctype,
            sign_method=ConsentSignMethod.SMS_CODE,
            sign_identifier=child_email,
        )
    confirm_client_consent(
        parent,
        subject_client=child,
        contract_type=ContractType.CERTIFICATE_PUBLICATION,
        sign_method=ConsentSignMethod.SMS_CODE,
        sign_identifier=parent_user.email,
    )
    confirm_client_consent(
        other,
        contract_type=ContractType.PDN,
        sign_method=ConsentSignMethod.SMS_CODE,
    )

    # Участие в группе и оценка
    member = GroupMember.objects.create(group=group, client=child, is_active=True)
    gl = GroupLesson.objects.create(group=group, lesson_number=1, topic="Урок 1")
    sched = Schedule.objects.create(
        group=group,
        group_lesson=gl,
        actual_classroom=classroom,
        scheduled_start_at=timezone.now() - timedelta(hours=2),
        scheduled_end_at=timezone.now() - timedelta(hours=1),
        status=ScheduleStatus.COMPLETED,
    )
    ej = ElectronicJournal.objects.create(
        schedule=sched,
        client=child,
        attendance_status=AttendanceStatus.PRESENT,
    )
    grade = LessonGrade.objects.create(electronic_journal=ej, grade_value=5)

    # Заявка с маркером
    guest = GuestApplicant.objects.create(
        first_name=f"{marker}_Гость",
        last_name="Заявитель",
        phone="+79990001122",
        email=child_email,
    )
    guest_child = GuestChild.objects.create(
        guest_applicant=guest,
        relation_type=rel_type,
        first_name=f"{marker}_Ребёнок",
        last_name="Гость",
        birth_date=date(2012, 5, 10),
    )
    application = GroupApplication.objects.create(
        guest_applicant=guest,
        target_guest_child=guest_child,
        converted_client=child,
        target_group=group,
        client_description=f"Комментарий {marker}",
    )

    # Сертификат и файлы на диске
    cert_dir = Path(tmp_path) / "certificates"
    cert_dir.mkdir(parents=True, exist_ok=True)
    png_file = cert_dir / "test_cert.png"
    pdf_file = cert_dir / "test_cert.pdf"
    png_file.write_bytes(b"png-bytes")
    pdf_file.write_bytes(b"pdf-bytes")

    cert = Certificate.objects.create(
        certificate_number="CERT-TEST-0001",
        client=child,
        group=group,
        study_plan=plan,
        student_full_name=f"{marker}_Фамилия {marker}_Имя",
        study_plan_name=plan.name,
        png_path="certificates/test_cert.png",
        pdf_path="certificates/test_cert.pdf",
    )

    # Сотрудник CRM для проверки просмотра архивного профиля и защиты EmployeeProfile
    manager_user = user_factory(first_name="Менеджер", last_name="Тестов")
    manager = EmployeeProfile.objects.create(
        user=manager_user, role=EmployeeRole.MANAGER, is_active=True
    )

    return {
        "marker": marker,
        "child": child,
        "child_email": child_email,
        "parent": parent,
        "other": other,
        "member": member,
        "grade": grade,
        "application": application,
        "cert": cert,
        "png_file": png_file,
        "pdf_file": pdf_file,
        "manager": manager,
    }


def test_pdn_matrix_seeded_by_migration(db):
    """Миграция заполняет 7 категорий ПДн и матрицу правовых оснований."""
    assert PersonalDataCategory.objects.count() >= 7
    assert LegalBasisDataCategory.objects.filter(
        category__code="child_phone", contract_type=ContractType.PDN
    ).exists()
    assert not LegalBasisDataCategory.objects.filter(
        category__code="child_phone", contract_type=ContractType.EDUCATION
    ).exists()


def test_revoke_pdn_while_education_active_cleans_only_consent_fields(pdn_env):
    """При отзыве PDN с активным EDUCATION удаляются child_phone и other_contacts, но профиль не архивируется."""
    child = pdn_env["child"]
    marker = pdn_env["marker"]

    revoke_client_consent(child, contract_type=ContractType.PDN)

    child.refresh_from_db()
    child.user.refresh_from_db()

    # Каскадный отзыв marketing и certificate_publication выполнен
    allowed = get_allowed_pdn_categories(child)
    assert "student_full_name" in allowed
    assert "child_phone" not in allowed
    assert "other_contacts" not in allowed

    # Поля только на основании PDN удалены сразу
    assert child.user.primary_phone is None
    assert not PersonContact.objects.filter(person=child.user).exists()

    # Но профиль не архивирован и ФИО сохранено для исполнения договора EDUCATION
    assert child.lifecycle_status == ClientLifecycleStatus.ACTIVE
    assert marker in child.user.first_name
    assert child.anonymized_at is None


def test_terminate_education_while_pdn_active_keeps_profile(pdn_env):
    """При расторжении EDUCATION с активным PDN клиент остаётся в базе и не архивируется."""
    child = pdn_env["child"]

    revoke_client_consent(child, contract_type=ContractType.EDUCATION)

    child.refresh_from_db()
    child.user.refresh_from_db()
    assert child.lifecycle_status == ClientLifecycleStatus.ACTIVE
    assert child.anonymized_at is None
    assert child.user.primary_phone == "+79990001122"


def test_full_anonymization_when_both_pdn_and_education_revoked(pdn_env, api_client):
    """После прекращения PDN и EDUCATION выполняется полная анонимизация без потери бизнес-связей."""
    child = pdn_env["child"]
    other = pdn_env["other"]
    marker = pdn_env["marker"]
    raw_email = pdn_env["child_email"]

    revoke_client_consent(child, contract_type=ContractType.PDN)
    revoke_client_consent(child, contract_type=ContractType.EDUCATION)

    child.refresh_from_db()
    child.user.refresh_from_db()

    # Архивация, хэш почты и срок уничтожения 180 дней
    assert child.lifecycle_status == ClientLifecycleStatus.ARCHIVED
    assert child.email_hash == compute_email_hash(raw_email)
    assert child.anonymized_at is not None
    assert child.purge_after is not None
    assert (child.purge_after - child.anonymized_at).days == 180

    # User обезличен, сессии отозваны
    assert child.user.email is None
    assert child.user.primary_phone is None
    assert child.user.is_active is False
    assert marker not in child.user.first_name
    assert marker not in child.user.last_name
    assert not UserSession.objects.filter(user=child.user, revoked_at__isnull=True).exists()

    # Бизнес-связи (оценки, участие, заявка, сертификат, аудит) сохранены, но маркеры удалены
    assert LessonGrade.objects.filter(pk=pdn_env["grade"].pk).exists()
    pdn_env["member"].refresh_from_db()
    assert pdn_env["member"].is_active is False
    assert pdn_env["member"].is_access_blocked is True

    app = pdn_env["application"]
    app.refresh_from_db()
    app.guest_applicant.refresh_from_db()
    app.target_guest_child.refresh_from_db()
    assert marker not in app.client_description
    assert marker not in app.guest_applicant.first_name
    assert marker not in app.target_guest_child.first_name

    cert = pdn_env["cert"]
    cert.refresh_from_db()
    assert marker not in cert.student_full_name
    assert cert.png_path == ""
    assert cert.pdf_path == ""
    assert not pdn_env["png_file"].exists()
    assert not pdn_env["pdf_file"].exists()

    # Маркеры отсутствуют в аудите
    for audit in ContractConsentAudit.objects.filter(contract__subject_client=child):
        assert marker not in audit.sign_identifier

    # Второй независимый клиент не затронут
    other.refresh_from_db()
    other.user.refresh_from_db()
    assert other.lifecycle_status == ClientLifecycleStatus.ACTIVE
    assert other.user.email == "other@example.local"

    # Повторный вызов идемпотентен
    res_repeat = revoke_client_consent(child, contract_type=ContractType.PDN)
    assert res_repeat == []
    assert not ContractConsentAudit.objects.filter(
        contract__subject_client=child,
        action_type=ConsentActionType.GRANTED,
        revoked_at__isnull=True,
    ).exists()

    # CRM продолжает штатно открывать список и карточку архивного клиента
    api_client.force_authenticate(user=pdn_env["manager"].user)
    assert api_client.get("/api/users/clients/", HTTP_X_PORTAL="crm").status_code == 200
    assert (
        api_client.get(f"/api/users/clients/{child.pk}/", HTTP_X_PORTAL="crm").status_code
        == 200
    )


def test_parent_anonymization_does_not_affect_child(pdn_env):
    """Архивация и анонимизация родителя не затрагивает профиль и обучение ребёнка."""
    parent = pdn_env["parent"]
    child = pdn_env["child"]

    confirm_client_consent(parent, contract_type=ContractType.PDN)
    revoke_client_consent(parent, contract_type=ContractType.PDN)

    parent.refresh_from_db()
    child.refresh_from_db()
    assert parent.lifecycle_status == ClientLifecycleStatus.ARCHIVED
    assert child.lifecycle_status == ClientLifecycleStatus.ACTIVE
    assert child.anonymized_at is None


def test_mid_transaction_error_rolls_back_cleanly(pdn_env):
    """Ошибка в середине транзакции полностью откатывает изменения БД."""
    child = pdn_env["child"]
    marker = pdn_env["marker"]
    revoke_client_consent(child, contract_type=ContractType.EDUCATION)

    with (
        patch(
            "src.users.pdn_revocation_services._anonymize_related_applications",
            side_effect=RuntimeError("Simulated failure"),
        ),
        pytest.raises(RuntimeError, match="Simulated failure"),
    ):
        revoke_client_consent(child, contract_type=ContractType.PDN)

    child.refresh_from_db()
    child.user.refresh_from_db()
    assert child.lifecycle_status == ClientLifecycleStatus.ACTIVE
    assert child.anonymized_at is None
    assert marker in child.user.first_name
