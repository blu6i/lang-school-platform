"""Management-команда наполнения базы данных обезличенными демонстрационными данными."""
from __future__ import annotations

from datetime import date, datetime, time, timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from src.admissions.models import (
    ApplicationConsentAudit,
    ApplicationStatus,
    ConsentActionType,
    ConsentType,
    GroupApplication,
    GroupApplicationAudit,
    GuestApplicant,
    GuestChild,
    SubmissionChannel,
)
from src.dictionaries.models import (
    AgeCategory,
    BellSchedule,
    CheckpointType,
    Classroom,
    ClassroomEquipment,
    ClassroomEquipmentLink,
    ContactType,
    Language,
    Level,
    RelationType,
    SchoolContact,
    SchoolInfo,
    StaffPosition,
)
from src.education.certificate_services import sync_client_certificate_for_group
from src.education.models import (
    AttendanceStatus,
    Certificate,
    CheckpointGrade,
    ElectronicJournal,
    GradeAuditAction,
    GroupLesson,
    GroupLessonCheckpoint,
    GroupLessonHomework,
    GroupMember,
    GroupMembershipAction,
    GroupMembershipAudit,
    GroupScheduleSlot,
    HomeworkGrade,
    LessonGrade,
    LessonGradeChangeAudit,
    Schedule,
    ScheduleStatus,
    StudyGroup,
    StudyGroupLifecycleStatus,
    StudyPlan,
    StudyPlanCheckpoint,
    StudyPlanHomework,
    StudyPlanLesson,
)
from src.users.models import (
    ClientContract,
    ClientLifecycleStatus,
    ClientProfile,
    ClientRelationship,
    ConsentSignMethod,
    ContractConsentAudit,
    ContractStatus,
    ContractType,
    EmployeeProfile,
    EmployeeRole,
    TeacherQualification,
    User,
)
from src.users.services import confirm_client_consent

DEMO_PASSWORD = "DemoPassword123!"


class Command(BaseCommand):
    """Заполняет базу обезличенными данными полного цикла обучения и выдачи сертификатов."""

    help = "Заполняет БД обезличенными тестовыми данными (справочники, заявки, группы, журнал, сертификаты)."

    def add_arguments(self, parser) -> None:
        """Регистрирует аргументы командной строки.

        Args:
            parser: Парсер аргументов `argparse`.
        """
        parser.add_argument(
            "--reset",
            action="store_true",
            help="Очистить текущие прикладные данные перед заполнением тестовой БД.",
        )

    @transaction.atomic
    def handle(self, *args, **options) -> None:
        """Выполняет наполнение базы данных тестовыми сущностями.

        Args:
            *args: Позиционные аргументы.
            **options: Параметры команды (`reset`).
        """
        if options.get("reset"):
            self._clear_data()

        dicts = self._seed_dictionaries()
        staff = self._seed_staff(dicts)
        clients = self._seed_clients(dicts)
        plans = self._seed_study_plans(dicts)
        groups = self._seed_groups_and_chain(dicts, staff, clients, plans)

        certs_count = Certificate.objects.count()
        self.stdout.write(
            self.style.SUCCESS(
                "Тестовая БД успешно заполнена: "
                f"сотрудников={len(staff)}, клиентов={len(clients)}, "
                f"учебных планов={len(plans)}, групп={len(groups)}, "
                f"заявок={GroupApplication.objects.count()}, сертификатов={certs_count}."
            )
        )
        self.stdout.write(
            f"Единый пароль для всех тестовых учётных записей: {DEMO_PASSWORD}"
        )

    def _clear_data(self) -> None:
        """Очищает прикладные таблицы перед повторным заполнением."""
        Certificate.objects.all().delete()
        LessonGradeChangeAudit.objects.all().delete()
        LessonGrade.objects.all().delete()
        HomeworkGrade.objects.all().delete()
        CheckpointGrade.objects.all().delete()
        ElectronicJournal.objects.all().delete()
        Schedule.objects.all().delete()
        GroupMembershipAudit.objects.all().delete()
        GroupMember.objects.all().delete()
        GroupScheduleSlot.objects.all().delete()
        GroupApplicationAudit.objects.all().delete()
        GroupApplication.objects.all().delete()
        ApplicationConsentAudit.objects.all().delete()
        GuestChild.objects.all().delete()
        GuestApplicant.objects.all().delete()
        GroupLessonCheckpoint.objects.all().delete()
        GroupLessonHomework.objects.all().delete()
        GroupLesson.objects.all().delete()
        StudyGroup.objects.all().delete()
        StudyPlanCheckpoint.objects.all().delete()
        StudyPlanHomework.objects.all().delete()
        StudyPlanLesson.objects.all().delete()
        StudyPlan.objects.all().delete()
        ContractConsentAudit.objects.all().delete()
        ClientContract.objects.all().delete()
        ClientRelationship.objects.all().delete()
        TeacherQualification.objects.all().delete()
        ClientProfile.objects.all().delete()
        EmployeeProfile.objects.all().delete()
        User.objects.all().delete()

    def _get_or_create_dict(
        self,
        model: type,
        *,
        code: str,
        name: str,
        extra: dict[str, object] | None = None,
    ):
        """Находит справочную запись по `code` или `name`, либо создаёт новую.

        Args:
            model: Модель справочника.
            code: Внутренний код записи.
            name: Отображаемое название на русском языке.
            extra: Дополнительные поля при создании.

        Returns:
            Экземпляр модели справочника.
        """
        existing = model.objects.filter(Q(code=code) | Q(name=name)).first()
        if existing is not None:
            return existing
        defaults = {"code": code, "name": name, "is_active": True}
        if extra:
            defaults.update(extra)
        return model.objects.create(**defaults)

    def _seed_dictionaries(self) -> dict[str, object]:
        """Создаёт базовые справочники, реквизиты школы, звонки и кабинеты.

        Returns:
            Словарь со ссылками на созданные справочные записи.
        """
        phone_ct = self._get_or_create_dict(
            ContactType,
            code="phone",
            name="Телефон",
            extra={"validation_type": "phone"},
        )
        email_ct = self._get_or_create_dict(
            ContactType,
            code="email",
            name="Электронная почта",
            extra={"validation_type": "email"},
        )

        school, _ = SchoolInfo.objects.get_or_create(
            id=1,
            defaults={
                "full_name": "Общество с ограниченной ответственностью «Языковой центр «Пример»",
                "short_name": "ЯЦ «Пример»",
                "address": "г. Москва, ул. Примерная, д. 10, пом. 1",
                "postal_code": "101000",
            },
        )
        SchoolContact.objects.get_or_create(
            school=school,
            contact_type=phone_ct,
            value="+7 (495) 000-00-01",
            defaults={"order": 1},
        )
        SchoolContact.objects.get_or_create(
            school=school,
            contact_type=email_ct,
            value="info@example-school.test",
            defaults={"order": 2},
        )

        lang_en = self._get_or_create_dict(Language, code="en", name="Английский язык")
        lang_de = self._get_or_create_dict(Language, code="de", name="Немецкий язык")

        lvl_a1 = self._get_or_create_dict(
            Level, code="A1", name="Начальный уровень", extra={"order": 1}
        )
        lvl_a2 = self._get_or_create_dict(
            Level, code="A2", name="Базовый уровень", extra={"order": 2}
        )
        lvl_b1 = self._get_or_create_dict(
            Level, code="B1", name="Средний уровень", extra={"order": 3}
        )

        age_teens = self._get_or_create_dict(
            AgeCategory,
            code="teens",
            name="Подростки 12–17 лет",
            extra={"age_from": 12, "age_to": 17},
        )
        age_adults = self._get_or_create_dict(
            AgeCategory,
            code="adults",
            name="Взрослые 18+",
            extra={"age_from": 18, "age_to": 99},
        )

        eq_proj = self._get_or_create_dict(ClassroomEquipment, code="projector", name="Проектор")
        eq_board = self._get_or_create_dict(
            ClassroomEquipment, code="board", name="Интерактивная доска"
        )

        cp_test = self._get_or_create_dict(
            CheckpointType, code="test", name="Контрольное тестирование"
        )
        self._get_or_create_dict(StaffPosition, code="director", name="Руководитель")
        self._get_or_create_dict(StaffPosition, code="teacher", name="Преподаватель")
        rel_parent, _ = RelationType.objects.get_or_create(
            name="Родитель",
            defaults={"is_active": True},
        )

        bell_1, _ = BellSchedule.objects.get_or_create(
            lesson_number=1,
            defaults={"start_time": time(10, 0), "end_time": time(11, 30), "is_active": True},
        )
        bell_2, _ = BellSchedule.objects.get_or_create(
            lesson_number=2,
            defaults={"start_time": time(12, 0), "end_time": time(13, 30), "is_active": True},
        )

        cab_101, _ = Classroom.objects.get_or_create(
            name="Аудитория 101",
            defaults={"floor": 1, "capacity": 12, "is_active": True},
        )
        cab_102, _ = Classroom.objects.get_or_create(
            name="Аудитория 102",
            defaults={"floor": 1, "capacity": 10, "is_active": True},
        )
        ClassroomEquipmentLink.objects.get_or_create(
            classroom=cab_101,
            equipment_type=eq_proj,
            defaults={"quantity": 1},
        )
        ClassroomEquipmentLink.objects.get_or_create(
            classroom=cab_101,
            equipment_type=eq_board,
            defaults={"quantity": 1},
        )

        return {
            "lang_en": lang_en,
            "lang_de": lang_de,
            "lvl_a1": lvl_a1,
            "lvl_a2": lvl_a2,
            "lvl_b1": lvl_b1,
            "age_teens": age_teens,
            "age_adults": age_adults,
            "cp_test": cp_test,
            "rel_parent": rel_parent,
            "bell_1": bell_1,
            "bell_2": bell_2,
            "cab_101": cab_101,
            "cab_102": cab_102,
        }

    def _get_or_create_user(
        self,
        *,
        username: str,
        email: str,
        last_name: str,
        first_name: str,
        middle_name: str = "",
        birth_date: date | None = None,
        phone: str | None = None,
        is_staff: bool = False,
        is_superuser: bool = False,
    ) -> User:
        """Создаёт или возвращает пользователя с заданным тестовым паролем.

        Args:
            username: Логин.
            email: Почта.
            last_name: Фамилия.
            first_name: Имя.
            middle_name: Отчество.
            birth_date: Дата рождения.
            phone: Телефон.
            is_staff: Флаг доступа в Django Admin.
            is_superuser: Флаг суперпользователя.

        Returns:
            Созданный или найденный пользователь `User`.
        """
        user, created = User.objects.get_or_create(
            username=username,
            defaults={
                "email": email,
                "last_name": last_name,
                "first_name": first_name,
                "middle_name": middle_name,
                "birth_date": birth_date,
                "primary_phone": phone,
                "is_staff": is_staff,
                "is_superuser": is_superuser,
                "is_active": True,
            },
        )
        if created:
            user.set_password(DEMO_PASSWORD)
            user.save(update_fields=["password"])
        return user

    def _seed_staff(self, dicts: dict[str, object]) -> dict[str, EmployeeProfile]:
        """Создаёт обезличенных сотрудников всех ролей CRM и компетенции преподавателей.

        Args:
            dicts: Справочники базы данных.

        Returns:
            Словарь профилей сотрудников по ролям.
        """
        director_user = self._get_or_create_user(
            username="demo_director",
            email="director@example.test",
            last_name="Руководитель",
            first_name="Тестовый",
            middle_name="Первый",
            phone="+79000000101",
            is_staff=True,
            is_superuser=True,
        )
        director, _ = EmployeeProfile.objects.get_or_create(
            user=director_user,
            defaults={"role": EmployeeRole.ADMIN, "is_active": True},
        )

        manager_user = self._get_or_create_user(
            username="demo_manager",
            email="manager@example.test",
            last_name="Администратор",
            first_name="Тестовый",
            middle_name="Первый",
            phone="+79000000102",
        )
        manager, _ = EmployeeProfile.objects.get_or_create(
            user=manager_user,
            defaults={"role": EmployeeRole.MANAGER, "is_active": True},
        )

        methodist_user = self._get_or_create_user(
            username="demo_methodist",
            email="methodist@example.test",
            last_name="Методист",
            first_name="Тестовый",
            middle_name="Первый",
            phone="+79000000103",
        )
        methodist, _ = EmployeeProfile.objects.get_or_create(
            user=methodist_user,
            defaults={"role": EmployeeRole.METHODIST, "is_active": True},
        )

        teacher1_user = self._get_or_create_user(
            username="demo_teacher_1",
            email="teacher1@example.test",
            last_name="Преподаватель",
            first_name="Первый",
            middle_name="Тестовый",
            birth_date=date(1990, 5, 15),
            phone="+79000000104",
        )
        teacher1, _ = EmployeeProfile.objects.get_or_create(
            user=teacher1_user,
            defaults={"role": EmployeeRole.TEACHER, "is_active": True},
        )
        TeacherQualification.objects.get_or_create(
            employee=teacher1,
            language=dicts["lang_en"],
            defaults={"level": dicts["lvl_b1"]},
        )

        teacher2_user = self._get_or_create_user(
            username="demo_teacher_2",
            email="teacher2@example.test",
            last_name="Преподаватель",
            first_name="Второй",
            middle_name="Тестовый",
            birth_date=date(1992, 8, 20),
            phone="+79000000105",
        )
        teacher2, _ = EmployeeProfile.objects.get_or_create(
            user=teacher2_user,
            defaults={"role": EmployeeRole.TEACHER, "is_active": True},
        )
        TeacherQualification.objects.get_or_create(
            employee=teacher2,
            language=dicts["lang_de"],
            defaults={"level": dicts["lvl_a2"]},
        )

        return {
            "director": director,
            "manager": manager,
            "methodist": methodist,
            "teacher1": teacher1,
            "teacher2": teacher2,
        }

    def _seed_clients(self, dicts: dict[str, object]) -> dict[str, ClientProfile]:
        """Создаёт обезличенных слушателей, родителя с ребёнком и договоры с согласиями.

        Args:
            dicts: Справочники базы данных.

        Returns:
            Словарь созданных профилей клиентов.
        """
        s1_user = self._get_or_create_user(
            username="demo_student_1",
            email="student1@example.test",
            last_name="Слушатель",
            first_name="Первый",
            middle_name="Тестовый",
            birth_date=date(1998, 3, 10),
            phone="+79000000201",
        )
        s1, _ = ClientProfile.objects.get_or_create(
            user=s1_user,
            defaults={
                "case_number": "DEMO-2026-001",
                "lifecycle_status": ClientLifecycleStatus.ACTIVE,
                "notes": "Согласие на публикацию ФИО в QR-верификации подписано ПЭП.",
            },
        )
        confirm_client_consent(s1, contract_type=ContractType.PDN, sign_method=ConsentSignMethod.SMS_CODE)
        confirm_client_consent(
            s1,
            contract_type=ContractType.CERTIFICATE_PUBLICATION,
            sign_method=ConsentSignMethod.SMS_CODE,
        )

        s2_user = self._get_or_create_user(
            username="demo_student_2",
            email="student2@example.test",
            last_name="Слушатель",
            first_name="Второй",
            middle_name="Тестовый",
            birth_date=date(1996, 7, 22),
            phone="+79000000202",
        )
        s2, _ = ClientProfile.objects.get_or_create(
            user=s2_user,
            defaults={
                "case_number": "DEMO-2026-002",
                "lifecycle_status": ClientLifecycleStatus.ACTIVE,
                "notes": "Режим без ПДн при проверке сертификата по QR-коду.",
            },
        )
        confirm_client_consent(s2, contract_type=ContractType.PDN, sign_method=ConsentSignMethod.SMS_CODE)

        parent_user = self._get_or_create_user(
            username="demo_parent",
            email="parent@example.test",
            last_name="Представитель",
            first_name="Тестовый",
            middle_name="Первый",
            birth_date=date(1985, 1, 12),
            phone="+79000000203",
        )
        parent, _ = ClientProfile.objects.get_or_create(
            user=parent_user,
            defaults={
                "case_number": "DEMO-2026-003",
                "lifecycle_status": ClientLifecycleStatus.ACTIVE,
            },
        )

        child_user = self._get_or_create_user(
            username="demo_child",
            email="child@example.test",
            last_name="Ребёнок",
            first_name="Тестовый",
            middle_name="Первый",
            birth_date=date(2013, 9, 5),
        )
        child, _ = ClientProfile.objects.get_or_create(
            user=child_user,
            defaults={
                "case_number": "DEMO-2026-004",
                "lifecycle_status": ClientLifecycleStatus.ACTIVE,
            },
        )
        ClientRelationship.objects.get_or_create(
            parent_client=parent,
            child_client=child,
            relation_type=dicts["rel_parent"],
        )
        confirm_client_consent(
            parent,
            contract_type=ContractType.PDN,
            subject_client=child,
            sign_method=ConsentSignMethod.PAPER,
        )

        contract, _ = ClientContract.objects.get_or_create(
            contract_number="DOG-DEMO-2026-001",
            defaults={
                "client": parent,
                "subject_client": child,
                "contract_type": ContractType.EDUCATION,
                "status": ContractStatus.ACTIVE,
                "valid_from": timezone.now() - timedelta(days=60),
            },
        )
        ContractConsentAudit.objects.get_or_create(
            contract=contract,
            action_type=ConsentActionType.GRANTED,
            sign_method=ConsentSignMethod.PAPER,
            defaults={
                "performed_at": timezone.now() - timedelta(days=60),
                "sign_identifier": "Бумажный договор № DOG-DEMO-2026-001",
                "hash_ip": "127.0.0.1",
                "user_agent": "seed_demo_data",
                "document_version": "1.0",
            },
        )

        s3_user = self._get_or_create_user(
            username="demo_student_3",
            email="student3@example.test",
            last_name="Слушатель",
            first_name="Третий",
            middle_name="Тестовый",
            birth_date=date(2000, 11, 2),
            phone="+79000000205",
        )
        s3, _ = ClientProfile.objects.get_or_create(
            user=s3_user,
            defaults={
                "case_number": "DEMO-2026-005",
                "lifecycle_status": ClientLifecycleStatus.ACTIVE,
                "notes": "Демонстрация отмены записи в группу.",
            },
        )

        s4_user = self._get_or_create_user(
            username="demo_student_4",
            email="student4@example.test",
            last_name="Слушатель",
            first_name="Четвёртый",
            middle_name="Тестовый",
            birth_date=date(2001, 4, 18),
            phone="+79000000206",
        )
        s4, _ = ClientProfile.objects.get_or_create(
            user=s4_user,
            defaults={
                "case_number": "DEMO-2026-006",
                "lifecycle_status": ClientLifecycleStatus.ACTIVE,
            },
        )

        return {
            "s1": s1,
            "s2": s2,
            "parent": parent,
            "child": child,
            "s3": s3,
            "s4": s4,
        }

    def _seed_study_plans(self, dicts: dict[str, object]) -> dict[str, StudyPlan]:
        """Создаёт учебные планы с уроками, домашними заданиями и контрольными точками.

        Args:
            dicts: Справочники базы данных.

        Returns:
            Словарь учебных планов.
        """
        plan_a2, _ = StudyPlan.objects.get_or_create(
            code="PLAN-EN-A2",
            defaults={
                "name": "Базовый курс английского языка (Ступень 2)",
                "language": dicts["lang_en"],
                "level": dicts["lvl_a2"],
                "age_category": dicts["age_adults"],
                "max_students": 12,
                "description": "Программа для демонстрации выпуска группы и выдачи сертификатов.",
            },
        )
        for num, topic in (
            (1, "Вводное занятие и повторение базовой грамматики"),
            (2, "Деловое и повседневное общение"),
            (3, "Итоговая аттестация по курсу"),
        ):
            lesson, _ = StudyPlanLesson.objects.get_or_create(
                study_plan=plan_a2,
                lesson_number=num,
                defaults={"topic": topic},
            )
            StudyPlanHomework.objects.get_or_create(
                lesson=lesson,
                order=1,
                defaults={"title": f"Практическое задание к уроку {num}"},
            )
            if num == 3:
                StudyPlanCheckpoint.objects.get_or_create(
                    lesson=lesson,
                    order=1,
                    defaults={"title": "Итоговое тестирование по модулю"},
                )

        plan_a1, _ = StudyPlan.objects.get_or_create(
            code="PLAN-EN-A1",
            defaults={
                "name": "Английский язык для начинающих (Ступень 1)",
                "language": dicts["lang_en"],
                "level": dicts["lvl_a1"],
                "age_category": dicts["age_adults"],
                "max_students": 10,
                "description": "Активная учебная группа в процессе прохождения.",
            },
        )
        for num, topic in (
            (1, "Алфавит, фонетика и знакомство"),
            (2, "Повседневные фразы и время"),
            (3, "Промежуточный контроль знаний"),
        ):
            StudyPlanLesson.objects.get_or_create(
                study_plan=plan_a1,
                lesson_number=num,
                defaults={"topic": topic},
            )

        plan_de, _ = StudyPlan.objects.get_or_create(
            code="PLAN-DE-A1",
            defaults={
                "name": "Немецкий язык для подростков (Ступень 1)",
                "language": dicts["lang_de"],
                "level": dicts["lvl_a1"],
                "age_category": dicts["age_teens"],
                "max_students": 10,
                "description": "Программа для набора новой учебной группы.",
            },
        )
        StudyPlanLesson.objects.get_or_create(
            study_plan=plan_de,
            lesson_number=1,
            defaults={"topic": "Знакомство и базовые конструкции"},
        )

        return {"plan_a2": plan_a2, "plan_a1": plan_a1, "plan_de": plan_de}

    def _seed_groups_and_chain(
        self,
        dicts: dict[str, object],
        staff: dict[str, EmployeeProfile],
        clients: dict[str, ClientProfile],
        plans: dict[str, StudyPlan],
    ) -> list[StudyGroup]:
        """Создаёт заявки, учебные группы, расписание, журнал оценок и сертификаты.

        Args:
            dicts: Справочники.
            staff: Сотрудники.
            clients: Клиенты.
            plans: Учебные планы.

        Returns:
            Список созданных учебных групп.
        """
        tz = timezone.get_current_timezone()
        now = timezone.now()
        today = timezone.localdate(now)

        # 1. Выпущенная группа с оценками, отменой записи и выданными сертификатами
        grp_done, created_done = StudyGroup.objects.get_or_create(
            code="GRP-EN-A2-DONE",
            defaults={
                "name": "Английский базовый (выпуск)",
                "language": dicts["lang_en"],
                "level": dicts["lvl_a2"],
                "age_category": "adults",
                "age_category_ref": dicts["age_adults"],
                "default_teacher": staff["teacher1"],
                "default_classroom": dicts["cab_101"],
                "study_plan": plans["plan_a2"],
                "schedule_summary": "Пн, Ср, Пт · 10:00–11:30",
                "start_date": today - timedelta(days=20),
                "end_date": today - timedelta(days=5),
                "capacity": 12,
                "lifecycle_status": StudyGroupLifecycleStatus.COMPLETED,
                "is_enrollment_open": False,
            },
        )
        if created_done:
            self._populate_completed_group(dicts, staff, clients, grp_done, tz, today)

        # 2. Активная группа (прошедшие и будущие уроки для работы с журналом и переносом)
        grp_active, created_active = StudyGroup.objects.get_or_create(
            code="GRP-EN-A1-ACT",
            defaults={
                "name": "Английский начальный (текущая)",
                "language": dicts["lang_en"],
                "level": dicts["lvl_a1"],
                "age_category": "adults",
                "age_category_ref": dicts["age_adults"],
                "default_teacher": staff["teacher1"],
                "default_classroom": dicts["cab_102"],
                "study_plan": plans["plan_a1"],
                "schedule_summary": "Вт, Чт · 12:00–13:30",
                "start_date": today - timedelta(days=7),
                "end_date": today + timedelta(days=14),
                "capacity": 10,
                "lifecycle_status": StudyGroupLifecycleStatus.ACTIVE,
                "is_enrollment_open": True,
            },
        )
        if created_active:
            self._populate_active_group(dicts, staff, clients, grp_active, tz, today)

        # 3. Группа в наборе
        grp_open, _ = StudyGroup.objects.get_or_create(
            code="GRP-DE-A1-OPEN",
            defaults={
                "name": "Немецкий для подростков (набор)",
                "language": dicts["lang_de"],
                "level": dicts["lvl_a1"],
                "age_category": "teens",
                "age_category_ref": dicts["age_teens"],
                "default_teacher": staff["teacher2"],
                "default_classroom": dicts["cab_102"],
                "study_plan": plans["plan_de"],
                "schedule_summary": "Сб · 12:00–13:30",
                "start_date": today + timedelta(days=10),
                "end_date": today + timedelta(days=40),
                "capacity": 10,
                "lifecycle_status": StudyGroupLifecycleStatus.OPEN_SET,
                "is_enrollment_open": True,
            },
        )

        # 4. Заявки на обучение: новая, в обработке, отменённая, одобренная и зачисленная
        self._seed_applications(dicts, staff, clients, grp_done, grp_open)

        return [grp_done, grp_active, grp_open]

    def _populate_completed_group(
        self,
        dicts: dict[str, object],
        staff: dict[str, EmployeeProfile],
        clients: dict[str, ClientProfile],
        grp_done: StudyGroup,
        tz,
        today: date,
    ) -> None:
        """Наполняет завершённую группу уроками, журналом, отменой записи и сертификатами.

        Args:
            dicts: Справочники базы данных.
            staff: Профили сотрудников.
            clients: Профили клиентов.
            grp_done: Завершённая учебная группа.
            tz: Текущий часовой пояс.
            today: Текущая дата.
        """
        GroupScheduleSlot.objects.create(group=grp_done, weekday=0, bell_slot=dicts["bell_1"])

        lessons: list[GroupLesson] = []
        cp_obj: GroupLessonCheckpoint | None = None
        for num, topic in (
            (1, "Вводное занятие и повторение базовой грамматики"),
            (2, "Деловое и повседневное общение"),
            (3, "Итоговая аттестация по курсу"),
        ):
            gl = GroupLesson.objects.create(group=grp_done, lesson_number=num, topic=topic)
            GroupLessonHomework.objects.create(
                group_lesson=gl,
                title=f"Практическое задание к уроку {num}",
                order=1,
            )
            if num == 3:
                cp_obj = GroupLessonCheckpoint.objects.create(
                    group_lesson=gl,
                    checkpoint_type=dicts["cp_test"],
                    title="Итоговое тестирование по модулю",
                    threshold_type="score",
                    pass_threshold=3,
                    order=1,
                )
            lessons.append(gl)

        schedules: list[Schedule] = []
        for idx, gl in enumerate(lessons):
            day = today - timedelta(days=15 - idx * 5)
            schedules.append(
                Schedule.objects.create(
                    group=grp_done,
                    group_lesson=gl,
                    actual_teacher=staff["teacher1"],
                    actual_classroom=dicts["cab_101"],
                    bell_slot=dicts["bell_1"],
                    scheduled_start_at=timezone.make_aware(datetime.combine(day, time(10, 0)), tz),
                    scheduled_end_at=timezone.make_aware(datetime.combine(day, time(11, 30)), tz),
                    status=ScheduleStatus.COMPLETED,
                )
            )

        for key in ("s1", "s2", "child"):
            member = GroupMember.objects.create(
                client=clients[key],
                group=grp_done,
                is_active=True,
            )
            GroupMembershipAudit.objects.create(
                group_member=member,
                action_type=GroupMembershipAction.ENROLLED,
                to_group=grp_done,
                reason="Зачисление в учебную группу по заявлению",
                changed_employee=staff["manager"],
            )
            for s_idx, sched in enumerate(schedules):
                journal = ElectronicJournal.objects.create(
                    schedule=sched,
                    client=clients[key],
                    attendance_status=AttendanceStatus.PRESENT,
                )
                grade_val = 5 if key == "s1" else 4
                grade = LessonGrade.objects.create(
                    electronic_journal=journal,
                    grade_value=grade_val,
                )
                LessonGradeChangeAudit.objects.create(
                    electronic_journal=journal,
                    lesson_grade=grade,
                    action_type=GradeAuditAction.CREATED,
                    new_value=str(grade_val),
                    description="Оценка за работу на занятии",
                    changed_employee=staff["teacher1"],
                )
                if s_idx == 2 and cp_obj is not None:
                    CheckpointGrade.objects.create(
                        electronic_journal=journal,
                        group_checkpoint=cp_obj,
                        score=grade_val,
                    )

        # Отмена записи (исключение из группы с аудитом)
        excluded_member = GroupMember.objects.create(
            client=clients["s3"],
            group=grp_done,
            is_active=False,
        )
        GroupMembershipAudit.objects.create(
            group_member=excluded_member,
            action_type=GroupMembershipAction.ENROLLED,
            to_group=grp_done,
            reason="Первичное зачисление",
            changed_employee=staff["manager"],
        )
        GroupMembershipAudit.objects.create(
            group_member=excluded_member,
            action_type=GroupMembershipAction.EXPELLED,
            from_group=grp_done,
            reason="Отмена записи по заявлению слушателя",
            changed_employee=staff["manager"],
        )

        # Выпуск сертификатов и демонстрация перевыпуска после пересчёта журнала у s2
        for key in ("s1", "s2", "child"):
            sync_client_certificate_for_group(
                group=grp_done,
                client=clients[key],
                actor_employee=staff["director"],
            )

        last_journal = ElectronicJournal.objects.get(schedule=schedules[-1], client=clients["s2"])
        last_grade = LessonGrade.objects.get(electronic_journal=last_journal)
        last_grade.grade_value = 5
        last_grade.save(update_fields=["grade_value"])
        sync_client_certificate_for_group(
            group=grp_done,
            client=clients["s2"],
            actor_employee=staff["director"],
            revoke_reason="Пересчёт по журналу",
        )

    def _populate_active_group(
        self,
        dicts: dict[str, object],
        staff: dict[str, EmployeeProfile],
        clients: dict[str, ClientProfile],
        grp_active: StudyGroup,
        tz,
        today: date,
    ) -> None:
        """Наполняет текущую активную группу прошедшими и будущими занятиями.

        Args:
            dicts: Справочники базы данных.
            staff: Профили сотрудников.
            clients: Профили клиентов.
            grp_active: Активная учебная группа.
            tz: Текущий часовой пояс.
            today: Текущая дата.
        """
        GroupScheduleSlot.objects.create(group=grp_active, weekday=1, bell_slot=dicts["bell_2"])
        member = GroupMember.objects.create(
            client=clients["s4"],
            group=grp_active,
            is_active=True,
        )
        GroupMembershipAudit.objects.create(
            group_member=member,
            action_type=GroupMembershipAction.ENROLLED,
            to_group=grp_active,
            reason="Зачисление в активную группу",
            changed_employee=staff["manager"],
        )

        gl1 = GroupLesson.objects.create(
            group=grp_active, lesson_number=1, topic="Алфавит, фонетика и знакомство"
        )
        gl2 = GroupLesson.objects.create(
            group=grp_active, lesson_number=2, topic="Повседневные фразы и время"
        )
        gl3 = GroupLesson.objects.create(
            group=grp_active, lesson_number=3, topic="Промежуточный контроль знаний"
        )

        past_day = today - timedelta(days=3)
        s_past = Schedule.objects.create(
            group=grp_active,
            group_lesson=gl1,
            actual_teacher=staff["teacher1"],
            actual_classroom=dicts["cab_102"],
            bell_slot=dicts["bell_2"],
            scheduled_start_at=timezone.make_aware(datetime.combine(past_day, time(12, 0)), tz),
            scheduled_end_at=timezone.make_aware(datetime.combine(past_day, time(13, 30)), tz),
            status=ScheduleStatus.COMPLETED,
        )
        journal_past = ElectronicJournal.objects.create(
            schedule=s_past,
            client=clients["s4"],
            attendance_status=AttendanceStatus.PRESENT,
            comment="Хорошая активность на первом занятии",
        )
        LessonGrade.objects.create(electronic_journal=journal_past, grade_value=5)

        for offset, gl in ((3, gl2), (7, gl3)):
            future_day = today + timedelta(days=offset)
            Schedule.objects.create(
                group=grp_active,
                group_lesson=gl,
                actual_teacher=staff["teacher1"],
                actual_classroom=dicts["cab_102"],
                bell_slot=dicts["bell_2"],
                scheduled_start_at=timezone.make_aware(
                    datetime.combine(future_day, time(12, 0)), tz
                ),
                scheduled_end_at=timezone.make_aware(
                    datetime.combine(future_day, time(13, 30)), tz
                ),
                status=ScheduleStatus.PLANNED,
            )

    def _seed_applications(
        self,
        dicts: dict[str, object],
        staff: dict[str, EmployeeProfile],
        clients: dict[str, ClientProfile],
        grp_done: StudyGroup,
        grp_open: StudyGroup,
    ) -> None:
        """Создаёт заявки на обучение на всех стадиях воронки.

        Args:
            dicts: Справочники базы данных.
            staff: Профили сотрудников.
            clients: Профили клиентов.
            grp_done: Завершённая учебная группа.
            grp_open: Учебная группа в открытом наборе.
        """
        if GroupApplication.objects.filter(client_description__startswith="[ТЕСТ]").exists():
            return

        guest = GuestApplicant.objects.create(
            last_name="Заявитель",
            first_name="Гостевой",
            middle_name="Тестовый",
            birth_date=date(1995, 6, 10),
            phone="+79000000301",
            email="guest_applicant@example.test",
        )
        ApplicationConsentAudit.objects.create(
            guest_applicant=guest,
            consent_type=ConsentType.PDN,
            action_type=ConsentActionType.GRANTED,
            performed_at=timezone.now(),
            sign_method="checkbox",
            sign_identifier="guest_applicant@example.test",
            hash_ip="127.0.0.1",
            user_agent="seed_demo_data",
            document_version="1.0",
        )
        app_new = GroupApplication.objects.create(
            guest_applicant=guest,
            submission_channel=SubmissionChannel.WEBSITE,
            target_language=dicts["lang_de"],
            target_level=dicts["lvl_a1"],
            target_group=grp_open,
            client_description="[ТЕСТ] Новая заявка с сайта на немецкий язык",
            current_status=ApplicationStatus.NEW,
        )
        GroupApplicationAudit.objects.create(
            application=app_new,
            previous_status=None,
            new_status=ApplicationStatus.NEW,
            description="Подана заявка через сайт",
        )

        guest_parent = GuestApplicant.objects.create(
            last_name="Заявитель",
            first_name="Родитель",
            middle_name="Тестовый",
            birth_date=date(1987, 2, 14),
            phone="+79000000302",
            email="guest_parent@example.test",
        )
        guest_child = GuestChild.objects.create(
            guest_applicant=guest_parent,
            last_name="Кандидат",
            first_name="Младший",
            middle_name="Тестовый",
            birth_date=date(2012, 4, 20),
            relation_type=dicts["rel_parent"],
        )
        app_review = GroupApplication.objects.create(
            guest_applicant=guest_parent,
            target_guest_child=guest_child,
            submission_channel=SubmissionChannel.WEBSITE,
            target_language=dicts["lang_de"],
            target_level=dicts["lvl_a1"],
            target_group=grp_open,
            client_description="[ТЕСТ] Заявка на ребёнка в обработке администратором",
            current_status=ApplicationStatus.IN_REVIEW,
        )
        GroupApplicationAudit.objects.create(
            application=app_review,
            previous_status=ApplicationStatus.NEW,
            new_status=ApplicationStatus.IN_REVIEW,
            description="Взята в работу администратором",
            changed_employee=staff["manager"],
        )

        app_canceled = GroupApplication.objects.create(
            client_applicant=clients["s3"],
            submission_channel=SubmissionChannel.CRM,
            created_employee=staff["manager"],
            target_language=dicts["lang_en"],
            target_level=dicts["lvl_a2"],
            target_group=grp_done,
            client_description="[ТЕСТ] Отмена записи по инициативе заявителя",
            current_status=ApplicationStatus.CANCELED,
        )
        GroupApplicationAudit.objects.create(
            application=app_canceled,
            previous_status=ApplicationStatus.APPROVED,
            new_status=ApplicationStatus.CANCELED,
            description="Отмена записи по просьбе клиента",
            changed_employee=staff["manager"],
        )

        app_approved = GroupApplication.objects.create(
            client_applicant=clients["s1"],
            converted_client=clients["s1"],
            submission_channel=SubmissionChannel.CABINET,
            target_language=dicts["lang_en"],
            target_level=dicts["lvl_a2"],
            target_group=grp_done,
            client_description="[ТЕСТ] Одобренная заявка с последующим зачислением и выпуском",
            current_status=ApplicationStatus.APPROVED,
        )
        GroupApplicationAudit.objects.create(
            application=app_approved,
            previous_status=ApplicationStatus.IN_REVIEW,
            new_status=ApplicationStatus.APPROVED,
            description="Зачислен в учебную группу",
            changed_employee=staff["manager"],
        )
