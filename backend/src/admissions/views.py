"""Представления модуля приёма и обработки заявок."""

from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.admissions import services
from src.admissions.models import GroupApplication, SubmissionChannel
from src.admissions.serializers import (
    ApplicationCreateClientSerializer,
    ApplicationEnrollSerializer,
    ApplicationNoteSerializer,
    ApplicationStatusTransitionSerializer,
    ApplicationUpdateSerializer,
    GroupApplicationAuditSerializer,
    GroupApplicationDetailSerializer,
    GroupApplicationSerializer,
    InternalApplicationCreateSerializer,
    PublicApplicationCreateSerializer,
    RelatedApplicationBriefSerializer,
)
from src.core.permissions import IsManager
from src.users.serializers import ClientProfileSerializer
from src.users.services import ClientServiceError, PersonInput, normalize_phone


class PublicApplicationCreateView(APIView):
    """Принимает публичную гостевую заявку с сайта без аутентификации."""

    permission_classes = (AllowAny,)
    authentication_classes = ()

    def post(self, request: Request) -> Response:
        """
        Создаёт гостевую заявку, запись ребёнка (опционально) и аудит согласия.

        Args:
            request (Request): Входящий HTTP-запрос с данными заявки.

        Returns:
            Response: Созданная заявка со статусом 201.
        """
        # TODO: ограничение заявок с одного IP через счетчик в Redis + nginx
        serializer = PublicApplicationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        child_input = None
        if data.get("child"):
            c = data["child"]
            child_input = services.GuestChildInput(
                first_name=c["first_name"],
                last_name=c["last_name"],
                middle_name=c.get("middle_name", ""),
                birth_date=c["birth_date"],
                relation_type=c["relation_type_id"],
            )

        application = services.submit_guest_application(
            applicant=PersonInput(
                first_name=data["first_name"],
                last_name=data["last_name"],
                middle_name=data.get("middle_name", ""),
                birth_date=data.get("birth_date"),
                phone=data["phone"],
                email=data.get("email"),
            ),
            target_language=data["target_language_id"],
            target_level=data.get("target_level_id"),
            target_group=data.get("target_group_id"),
            client_description=data.get("client_description", ""),
            child=child_input,
            sign_method=data["sign_method"],
            document_version=data["document_version"],
            marketing_consent_accepted=data.get("marketing_consent_accepted", False),
            marketing_document_version=data.get("marketing_document_version", "1.0"),
            request=request,
        )
        return Response(
            GroupApplicationSerializer(application).data,
            status=status.HTTP_201_CREATED,
        )


class ApplicationListCreateView(APIView):
    """Список заявок с фильтрацией по контактам и подача внутренней заявки."""

    permission_classes = (IsAuthenticated,)

    def get(self, request: Request) -> Response:
        """
        Возвращает заявки (менеджерам — все, клиентам — только свои) с фильтрацией.

        Args:
            request (Request): Авторизованный HTTP-запрос с опциональными `phone`, `email`, `contact`.

        Returns:
            Response: Список заявок со статусом 200.
        """
        employee = getattr(request.user, "employee_profile", None)
        qs = GroupApplication.objects.select_related(
            "guest_applicant",
            "target_guest_child",
            "client_applicant__user",
            "target_group",
            "locked_by",
        ).prefetch_related("audits__changed_employee__user")

        if request.user.is_superuser or (
            employee is not None and employee.is_active and employee.role in ("admin", "manager")
        ):
            items = qs.all()
        else:
            client_profile = getattr(request.user, "client_profile", None)
            if client_profile is None:
                return Response(
                    {"detail": "Недостаточно прав."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            items = qs.filter(client_applicant=client_profile)

        params = request.query_params
        if phone := params.get("phone"):
            norm_phone = normalize_phone(phone) or phone.strip()
            items = items.filter(
                Q(guest_applicant__phone__icontains=norm_phone)
                | Q(client_applicant__user__primary_phone__icontains=norm_phone)
            )
        if email := params.get("email"):
            clean_email = email.strip()
            items = items.filter(
                Q(guest_applicant__email__iexact=clean_email)
                | Q(client_applicant__user__email__iexact=clean_email)
            )
        if contact := params.get("contact"):
            c = contact.strip()
            norm_c = normalize_phone(c)
            contact_q = (
                Q(guest_applicant__email__icontains=c)
                | Q(client_applicant__user__email__icontains=c)
                | Q(guest_applicant__phone__icontains=c)
                | Q(client_applicant__user__primary_phone__icontains=c)
            )
            if norm_c:
                contact_q |= Q(guest_applicant__phone=norm_c) | Q(
                    client_applicant__user__primary_phone=norm_c
                )
            items = items.filter(contact_q)

        if app_status := params.get("status") or params.get("current_status"):
            items = items.filter(current_status=app_status)
        if channel := params.get("submission_channel"):
            items = items.filter(submission_channel=channel)

        return Response(
            GroupApplicationSerializer(items, many=True, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )

    def post(self, request: Request) -> Response:
        """
        Создаёт заявку из личного кабинета (`cabinet`) или CRM (`crm`).

        Args:
            request (Request): Авторизованный HTTP-запрос.

        Returns:
            Response: Созданная заявка со статусом 201 или ошибка 400.
        """
        # TODO: Проверка чей ребенок
        serializer = InternalApplicationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        employee = getattr(request.user, "employee_profile", None)
        is_crm_staff = bool(
            request.user.is_superuser
            or (
                employee is not None
                and employee.is_active
                and employee.role in ("admin", "manager")
            )
        )

        if is_crm_staff and data.get("client_applicant_id") is not None:
            client_applicant = data["client_applicant_id"]
            channel = SubmissionChannel.CRM
            created_employee = employee
        else:
            client_applicant = getattr(request.user, "client_profile", None)
            if client_applicant is None:
                return Response(
                    {"detail": "У пользователя отсутствует профиль клиента."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            channel = SubmissionChannel.CABINET
            created_employee = None

        application = services.submit_internal_application(
            client_applicant=client_applicant,
            target_language=data["target_language_id"],
            submission_channel=channel,
            target_client_child=data.get("target_client_child_id"),
            created_employee=created_employee,
            target_level=data.get("target_level_id"),
            target_group=data.get("target_group_id"),
            client_description=data.get("client_description", ""),
        )
        return Response(
            GroupApplicationSerializer(application).data,
            status=status.HTTP_201_CREATED,
        )


class ApplicationDetailView(APIView):
    """Детальная карточка заявки и обновление её полей в CRM."""

    permission_classes = (IsManager,)

    def _get_application(self, pk: int) -> GroupApplication:
        """
        Возвращает заявку с предзагруженными связями или 404.

        Args:
            pk (int): Идентификатор заявки.

        Returns:
            GroupApplication: Экземпляр заявки.
        """
        return get_object_or_404(
            GroupApplication.objects.select_related(
                "guest_applicant",
                "target_guest_child",
                "client_applicant__user",
                "target_group",
                "locked_by",
            ).prefetch_related("audits__changed_employee__user"),
            pk=pk,
        )

    def get(self, request: Request, pk: int) -> Response:
        """
        Возвращает детальную информацию по заявке и связанные заявки.

        Args:
            request (Request): Авторизованный HTTP-запрос менеджера CRM.
            pk (int): Идентификатор заявки.

        Returns:
            Response: Детальная заявка со статусом 200.
        """
        application = self._get_application(pk)
        return Response(
            GroupApplicationDetailSerializer(application, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )

    def patch(self, request: Request, pk: int) -> Response:
        """
        Частично обновляет поля заявки (группу, уровень, язык, комментарий).

        Args:
            request (Request): Авторизованный HTTP-запрос с обновляемыми полями.
            pk (int): Идентификатор заявки.

        Returns:
            Response: Обновлённая детальная заявка (200) или 409 при блокировке.
        """
        application = self._get_application(pk)
        serializer = ApplicationUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        employee = getattr(request.user, "employee_profile", None)
        try:
            updated = services.update_application_details(
                application=application,
                validated_data=serializer.validated_data,
                changed_employee=employee,
                actor_user=request.user,
            )
        except services.ApplicationLockedError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)

        return Response(
            GroupApplicationDetailSerializer(updated, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )


class ApplicationRelatedListView(APIView):
    """Список связанных заявок по контактным данным заявителя."""

    permission_classes = (IsManager,)

    def get(self, request: Request, pk: int) -> Response:
        """
        Возвращает связанные заявки для указанной заявки.

        Args:
            request (Request): Авторизованный HTTP-запрос менеджера CRM.
            pk (int): Идентификатор заявки.

        Returns:
            Response: Список связанных заявок со статусом 200.
        """
        application = get_object_or_404(
            GroupApplication.objects.select_related(
                "guest_applicant",
                "client_applicant__user",
            ),
            pk=pk,
        )
        related = services.get_related_applications(application)
        return Response(
            RelatedApplicationBriefSerializer(related, many=True).data,
            status=status.HTTP_200_OK,
        )


class ApplicationStatusTransitionView(APIView):
    """Переводит заявку в новый статус в CRM (при `approved` конвертирует в клиента)."""

    permission_classes = (IsManager,)

    def post(self, request: Request, pk: int) -> Response:
        """
        Изменяет статус заявки и фиксирует аудит перехода.

        Args:
            request (Request): Авторизованный HTTP-запрос менеджера CRM.
            pk (int): Идентификатор заявки.

        Returns:
            Response: Обновлённая заявка (200) или ошибка перехода (400).
        """
        serializer = ApplicationStatusTransitionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        employee = getattr(request.user, "employee_profile", None)
        try:
            application = services.transition_application_status(
                application_id=pk,
                new_status=data["new_status"],
                changed_employee=employee,
                actor_user=request.user,
                description=data.get("description", ""),
                release_lock=data.get("release_lock", False),
            )
        except services.ApplicationLockedError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)
        except services.InvalidStatusTransitionError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(
            GroupApplicationSerializer(application, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )


class ApplicationCreateClientView(APIView):
    """Создаёт профиль клиента (или ребёнка с родителем) по заявке и привязывает его."""

    permission_classes = (IsManager,)

    def post(self, request: Request, pk: int) -> Response:
        """
        Создаёт профиль клиента по уточнённым данным и привязывает к заявке `pk`.

        Args:
            request (Request): Авторизованный HTTP-запрос менеджера CRM.
            pk (int): Идентификатор заявки.

        Returns:
            Response: Обновлённая заявка и созданные профили со статусом 201.
        """
        serializer = ApplicationCreateClientSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        client_input = PersonInput(
            first_name=data["first_name"],
            last_name=data["last_name"],
            middle_name=data.get("middle_name", ""),
            birth_date=data.get("birth_date"),
            phone=data.get("phone"),
            email=data.get("email"),
        )
        parent_input = None
        if data.get("is_child") and data.get("parent"):
            p = data["parent"]
            parent_input = PersonInput(
                first_name=p["first_name"],
                last_name=p["last_name"],
                middle_name=p.get("middle_name", ""),
                birth_date=p.get("birth_date"),
                phone=p["phone"],
                email=p.get("email"),
            )

        employee = getattr(request.user, "employee_profile", None)
        try:
            application, client_profile, parent_profile = services.create_client_from_application(
                application_id=pk,
                client_data=client_input,
                parent_data=parent_input,
                relation_type=data.get("relation_type_id"),
                changed_employee=employee,
                actor_user=request.user,
            )
        except services.ApplicationLockedError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)
        except (services.ApplicationServiceError, ClientServiceError) as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        payload: dict = {
            "application": GroupApplicationDetailSerializer(
                application,
                context={"request": request},
            ).data,
            "client": ClientProfileSerializer(client_profile).data,
        }
        if parent_profile is not None:
            payload["parent"] = ClientProfileSerializer(parent_profile).data
        return Response(payload, status=status.HTTP_201_CREATED)


class ApplicationEnrollView(APIView):
    """Зачисляет клиента по заявке в учебную группу (`group_members`)."""

    permission_classes = (IsManager,)

    def post(self, request: Request, pk: int) -> Response:
        """
        Добавляет клиента заявки в учебную группу и возвращает статус допуска по ПДн.

        Args:
            request (Request): Авторизованный HTTP-запрос менеджера CRM.
            pk (int): Идентификатор заявки.

        Returns:
            Response: Данные записи в группе и флаг `has_pdn_consent` (201).
        """
        serializer = ApplicationEnrollSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        employee = getattr(request.user, "employee_profile", None)
        try:
            member, has_pdn_consent = services.enroll_application_client(
                application_id=pk,
                group=data.get("group_id"),
                client_profile=data.get("client_id"),
                changed_employee=employee,
                actor_user=request.user,
            )
        except services.ApplicationLockedError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)
        except (services.ApplicationServiceError, ClientServiceError) as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(
            {
                "group_member_id": member.pk,
                "client_id": member.client_id,
                "group_id": member.group_id,
                "is_active": member.is_active,
                "has_pdn_consent": has_pdn_consent,
            },
            status=status.HTTP_201_CREATED,
        )


class ApplicationDuplicateView(APIView):
    """Создаёт дубликат заявки в статусе `new` без старой истории изменений."""

    permission_classes = (IsManager,)

    def post(self, request: Request, pk: int) -> Response:
        """
        Копирует контакты и учебные данные заявки в новую заявку со статусом `new`.

        Args:
            request (Request): Авторизованный HTTP-запрос менеджера CRM.
            pk (int): Идентификатор исходной заявки.

        Returns:
            Response: Созданная заявка-дубликат со статусом 201.
        """
        employee = getattr(request.user, "employee_profile", None)
        try:
            copy_app = services.duplicate_application(
                application_id=pk,
                created_employee=employee,
            )
        except services.ApplicationServiceError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_404_NOT_FOUND)

        return Response(
            GroupApplicationDetailSerializer(copy_app).data,
            status=status.HTTP_201_CREATED,
        )


class ApplicationNoteCreateView(APIView):
    """Добавляет заметку в историю аудита заявки без смены статуса."""

    permission_classes = (IsManager,)

    def post(self, request: Request, pk: int) -> Response:
        """
        Записывает заметку менеджера в `group_application_audits`.

        Args:
            request (Request): Авторизованный HTTP-запрос с полем `description`.
            pk (int): Идентификатор заявки.

        Returns:
            Response: Созданная запись аудита со статусом 201.
        """
        serializer = ApplicationNoteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        employee = getattr(request.user, "employee_profile", None)
        try:
            audit = services.add_application_note(
                application_id=pk,
                description=serializer.validated_data["description"],
                changed_employee=employee,
                actor_user=request.user,
            )
        except services.ApplicationLockedError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)
        except services.InvalidStatusTransitionError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_404_NOT_FOUND)

        return Response(
            GroupApplicationAuditSerializer(audit).data,
            status=status.HTTP_201_CREATED,
        )


class ApplicationTakeView(APIView):
    """Закрепляет заявку в работу за текущим сотрудником («Взять в работу»)."""

    permission_classes = (IsManager,)

    def post(self, request: Request, pk: int) -> Response:
        """
        Устанавливает `locked_by` на текущего сотрудника, если заявка свободна.

        Args:
            request (Request): Авторизованный HTTP-запрос менеджера CRM.
            pk (int): Идентификатор заявки.

        Returns:
            Response: Обновлённая заявка (200) или 409, если уже в работе у другого.
        """
        employee = getattr(request.user, "employee_profile", None)
        try:
            application = services.take_application_in_work(
                application_id=pk,
                user=request.user,
                employee=employee,
            )
        except services.ApplicationLockedError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)
        except services.ApplicationServiceError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_404_NOT_FOUND)

        return Response(
            GroupApplicationDetailSerializer(application, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )


class ApplicationReleaseView(APIView):
    """Освобождает заявку из работы (снимает блокировку `locked_by`)."""

    permission_classes = (IsManager,)

    def post(self, request: Request, pk: int) -> Response:
        """
        Снимает `locked_by` с заявки `pk`.

        Args:
            request (Request): Авторизованный HTTP-запрос менеджера или администратора.
            pk (int): Идентификатор заявки.

        Returns:
            Response: Обновлённая заявка (200) или 409 при чужой блокировке.
        """
        employee = getattr(request.user, "employee_profile", None)
        try:
            application = services.release_application_lock(
                application_id=pk,
                user=request.user,
                employee=employee,
            )
        except services.ApplicationLockedError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)
        except services.ApplicationServiceError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_404_NOT_FOUND)

        return Response(
            GroupApplicationDetailSerializer(application, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )
