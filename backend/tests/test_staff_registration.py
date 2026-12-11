"""Тесты регистрации внутренних сотрудников CRM, токенов приглашения и RBAC."""

from collections.abc import Callable
from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.core import mail
from django.utils import timezone
from rest_framework.test import APIClient

from src.dictionaries.models import Language, Level
from src.users.models import (
    EmployeeInviteToken,
    EmployeeProfile,
    EmployeeRole,
    TeacherQualification,
)

User = get_user_model()


def _auth_crm(
    user_factory: Callable[..., User],
    *,
    email: str,
    role: str,
) -> tuple[APIClient, EmployeeProfile]:
    """Создаёт активного сотрудника с заданной ролью и авторизует его на портале CRM."""
    client = APIClient()
    user = user_factory(email=email, password="StrongPassword99!")
    emp = EmployeeProfile.objects.create(user=user, role=role, is_active=True)
    resp = client.post(
        "/api/auth/login",
        {"email": user.email, "password": "StrongPassword99!", "portal": "crm"},
        format="json",
    )
    assert resp.status_code == 200
    tokens = resp.json()
    client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {tokens['access']}",
        HTTP_X_PORTAL="crm",
    )
    return client, emp


@pytest.mark.django_db
class TestStaffRegistrationAndRBAC:
    """Набор тестов для управления внутренними пользователями CRM и активации аккаунтов."""

    @pytest.mark.parametrize(
        "role",
        [EmployeeRole.MANAGER, EmployeeRole.METHODIST, EmployeeRole.TEACHER],
    )
    def test_non_admin_cannot_access_staff_endpoints(
        self,
        user_factory: Callable[..., User],
        role: str,
    ) -> None:
        """Проверяет, что только руководитель имеет доступ к эндпоинтам /api/users/staff/."""
        client, _ = _auth_crm(user_factory, email=f"{role}@school.ru", role=role)
        assert client.get("/api/users/staff/").status_code == 403
        assert (
            client.post(
                "/api/users/staff/",
                {
                    "first_name": "Иван",
                    "last_name": "Тестов",
                    "phone": "+79991112233",
                    "email": "new@school.ru",
                    "role": EmployeeRole.MANAGER,
                },
                format="json",
            ).status_code
            == 403
        )

    def test_anonymous_cannot_access_staff_endpoints(self) -> None:
        """Проверяет отказ 401 для неавторизованного запроса к списку сотрудников."""
        anon = APIClient()
        assert anon.get("/api/users/staff/").status_code == 401

    def test_create_staff_and_invite_activation_flow(
        self,
        user_factory: Callable[..., User],
    ) -> None:
        """Проверяет создание сотрудника, проверку токена, установку пароля и вход в CRM."""
        admin_client, _ = _auth_crm(
            user_factory,
            email="director@school.ru",
            role=EmployeeRole.ADMIN,
        )

        create_resp = admin_client.post(
            "/api/users/staff/",
            {
                "first_name": "Дмитрий",
                "last_name": "Козлов",
                "middle_name": "Сергеевич",
                "birth_date": "1994-05-14",
                "phone": "+79253456789",
                "email": "kozlov@school.ru",
                "role": EmployeeRole.METHODIST,
                "hire_date": "2026-12-10",
            },
            format="json",
        )
        assert create_resp.status_code == 201
        payload = create_resp.json()
        assert payload["employee"]["role"] == EmployeeRole.METHODIST
        assert payload["employee"]["account_status"] == "pending"
        raw_token = payload["invite_token"]
        assert payload["invite_path"] == f"/crm/activate?token={raw_token}"

        # Проверяем список и счётчики
        list_resp = admin_client.get("/api/users/staff/?status=pending")
        assert list_resp.status_code == 200
        assert list_resp.json()["counts"]["pending"] == 1
        assert len(list_resp.json()["results"]) == 1

        # Публичная проверка токена
        anon = APIClient()
        validate_resp = anon.get(f"/api/auth/invite/validate?token={raw_token}")
        assert validate_resp.status_code == 200
        assert validate_resp.json()["email"] == "kozlov@school.ru"
        assert validate_resp.json()["role"] == EmployeeRole.METHODIST

        # Несовпадение паролей отклоняется
        mismatch_resp = anon.post(
            "/api/auth/invite/accept",
            {
                "token": raw_token,
                "password": "NewStrongPassword99!",
                "password_confirm": "DifferentPassword99!",
            },
            format="json",
        )
        assert mismatch_resp.status_code == 400

        # Успешная активация и автоматическая выдача токенов CRM
        accept_resp = anon.post(
            "/api/auth/invite/accept",
            {
                "token": raw_token,
                "password": "NewStrongPassword99!",
                "password_confirm": "NewStrongPassword99!",
            },
            format="json",
        )
        assert accept_resp.status_code == 200
        assert "access" in accept_resp.json()
        assert accept_resp.json()["portal"] == "crm"

        # Повторное использование токена запрещено
        reuse_resp = anon.get(f"/api/auth/invite/validate?token={raw_token}")
        assert reuse_resp.status_code == 400

        # Статус сотрудника изменился на active
        emp_id = payload["employee"]["id"]
        detail_resp = admin_client.get(f"/api/users/staff/{emp_id}/")
        assert detail_resp.status_code == 200
        assert detail_resp.json()["account_status"] == "active"

    def test_teacher_created_only_via_teachers_with_mandatory_crm_invite(
        self,
        user_factory: Callable[..., User],
    ) -> None:
        """Проверяет запрет создания преподавателя через /staff/ и авто-инвайт при создании в /teachers/."""
        admin_client, _ = _auth_crm(
            user_factory,
            email="director2@school.ru",
            role=EmployeeRole.ADMIN,
        )
        lang = Language.objects.create(code="ENG", name="Английский")
        level = Level.objects.create(code="B2", name="Upper-Intermediate")

        # Через /api/users/staff/ создавать преподавателя запрещено
        forbidden_via_staff = admin_client.post(
            "/api/users/staff/",
            {
                "first_name": "Анна",
                "last_name": "Петрова",
                "birth_date": "1992-08-20",
                "phone": "+79034567890",
                "email": "petrova@school.ru",
                "role": EmployeeRole.TEACHER,
            },
            format="json",
        )
        assert forbidden_via_staff.status_code == 400

        # Создание через /api/users/teachers/ обязательно требует email и сразу выдаёт доступ в CRM
        mail.outbox.clear()
        resp = admin_client.post(
            "/api/users/teachers/",
            {
                "first_name": "Анна",
                "last_name": "Петрова",
                "birth_date": "1992-08-20",
                "phone": "+79034567890",
                "email": "petrova@school.ru",
                "qualifications": [{"language": lang.id, "level": level.id}],
            },
            format="json",
        )
        assert resp.status_code == 201
        payload = resp.json()
        assert TeacherQualification.objects.filter(employee_id=payload["id"]).count() == 1
        assert "invite_token" in payload
        assert payload["invite_path"] == f"/crm/activate?token={payload['invite_token']}"
        assert len(mail.outbox) == 1
        assert mail.outbox[0].to == ["petrova@school.ru"]

        # Преподаватель может сразу активировать аккаунт по ссылке из письма
        anon = APIClient()
        accept_resp = anon.post(
            "/api/auth/invite/accept",
            {
                "token": payload["invite_token"],
                "password": "TeacherPassword99!",
                "password_confirm": "TeacherPassword99!",
            },
            format="json",
        )
        assert accept_resp.status_code == 200
        assert accept_resp.json()["portal"] == "crm"

    def test_resend_invite_and_expired_token(
        self,
        user_factory: Callable[..., User],
    ) -> None:
        """Проверяет перевыпуск ссылки приглашения и отклонение просроченного токена."""
        admin_client, _ = _auth_crm(
            user_factory,
            email="director3@school.ru",
            role=EmployeeRole.ADMIN,
        )
        create_resp = admin_client.post(
            "/api/users/staff/",
            {
                "first_name": "Артём",
                "last_name": "Волков",
                "phone": "+79161234567",
                "email": "volkov@school.ru",
                "role": EmployeeRole.MANAGER,
            },
            format="json",
        )
        assert create_resp.status_code == 201
        old_token = create_resp.json()["invite_token"]
        emp_id = create_resp.json()["employee"]["id"]

        resend_resp = admin_client.post(f"/api/users/staff/{emp_id}/resend-invite/")
        assert resend_resp.status_code == 200
        new_token = resend_resp.json()["invite_token"]
        assert new_token != old_token

        anon = APIClient()
        assert anon.get(f"/api/auth/invite/validate?token={old_token}").status_code == 400
        assert anon.get(f"/api/auth/invite/validate?token={new_token}").status_code == 200

        # Просроченный токен
        EmployeeInviteToken.objects.filter(employee_id=emp_id).update(
            expires_at=timezone.now() - timedelta(hours=1)
        )
        assert anon.get(f"/api/auth/invite/validate?token={new_token}").status_code == 400

    def test_self_protection_and_deactivate_restore(
        self,
        user_factory: Callable[..., User],
    ) -> None:
        """Проверяет защиту собственного аккаунта руководителя и блокировку/восстановление."""
        admin_client, admin_emp = _auth_crm(
            user_factory,
            email="boss@school.ru",
            role=EmployeeRole.ADMIN,
        )

        # Нельзя изменить свою роль или деактивировать самого себя
        self_role_resp = admin_client.patch(
            f"/api/users/staff/{admin_emp.id}/",
            {
                "first_name": admin_emp.user.first_name or "Иван",
                "last_name": admin_emp.user.last_name or "Иванов",
                "phone": "+79990001122",
                "email": admin_emp.user.email,
                "role": EmployeeRole.MANAGER,
            },
            format="json",
        )
        assert self_role_resp.status_code == 400

        self_deactivate_resp = admin_client.post(
            f"/api/users/staff/{admin_emp.id}/deactivate/"
        )
        assert self_deactivate_resp.status_code == 400

        # Создаём менеджера, деактивируем и восстанавливаем
        mgr_user = user_factory(email="mgr@school.ru", password="StrongPassword99!")
        mgr_emp = EmployeeProfile.objects.create(
            user=mgr_user,
            role=EmployeeRole.MANAGER,
            is_active=True,
        )
        deact_resp = admin_client.post(f"/api/users/staff/{mgr_emp.id}/deactivate/")
        assert deact_resp.status_code == 200
        assert deact_resp.json()["account_status"] == "deactivated"

        rest_resp = admin_client.post(f"/api/users/staff/{mgr_emp.id}/restore/")
        assert rest_resp.status_code == 200
        assert rest_resp.json()["account_status"] == "active"

    def test_create_staff_without_phone_and_hire_date(
        self,
        user_factory: Callable[..., User],
    ) -> None:
        """Проверяет регистрацию сотрудника CRM без телефона и даты найма."""
        admin_client, _ = _auth_crm(
            user_factory,
            email="director4@school.ru",
            role=EmployeeRole.ADMIN,
        )
        resp = admin_client.post(
            "/api/users/staff/",
            {
                "first_name": "Ольга",
                "last_name": "Соколова",
                "email": "sokolova@school.ru",
                "role": EmployeeRole.MANAGER,
            },
            format="json",
        )
        assert resp.status_code == 201
        emp = resp.json()["employee"]
        assert emp["phone"] is None
        assert emp["hire_date"] is None
