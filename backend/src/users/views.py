"""Представления модуля пользователей и клиентов CRM."""
from datetime import date

from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.authn.throttles import AuthIPRateThrottle
from src.core.pagination import StandardResultsSetPagination
from src.core.permissions import IsManager, IsStudent
from src.education.models import GroupMember
from src.users.models import (
    AccountRecoveryRequest,
    ClientContract,
    ClientProfile,
    ClientRelationship,
    ConsentSignMethod,
    ContractConsentAudit,
    ContractType,
    LegalDocumentVersion,
)
from src.users.pdn_revocation_services import (
    approve_account_recovery_request,
    create_account_recovery_request,
    get_active_legal_bases,
    reject_account_recovery_request,
    restore_anonymized_client_by_email,
)
from src.users.serializers import (
    AccountRecoveryRequestCreateSerializer,
    AccountRecoveryRequestSerializer,
    AddChildToParentSerializer,
    ApproveRecoveryRequestSerializer,
    ClientConsentActionSerializer,
    ClientContractSerializer,
    ClientDetailSerializer,
    ClientGroupMembershipSerializer,
    ClientListItemSerializer,
    ClientProfileSerializer,
    ClientRevokeConsentSerializer,
    ClientSelfRevokePdnSerializer,
    ClientUpdateSerializer,
    ConfirmPdnSerializer,
    ContractConsentAuditSerializer,
    CreateClientSerializer,
    LegalDocumentVersionSerializer,
    MyCertificatePublicationActionSerializer,
    RejectRecoveryRequestSerializer,
    RestoreAnonymizedAccountSerializer,
    UserSerializer,
)
from src.users.services import (
    ClientServiceError,
    DuplicateClientError,
    PersonInput,
    archive_and_revoke_client_profile,
    can_show_certificate_public_name,
    confirm_client_consent,
    confirm_client_pdn,
    create_child_for_existing_parent,
    create_client_without_password,
    has_active_consent,
    is_minor_client,
    revoke_client_consent,
    update_client_profile,
)


class CurrentUserView(APIView):
    """Возвращает профиль текущего аутентифицированного пользователя."""

    permission_classes = (IsAuthenticated,)

    def get(self, request: Request) -> Response:
        """
        Возвращает сериализованные данные текущего пользователя.

        Args:
            request (Request): Входящий HTTP-запрос DRF.

        Returns:
            Response: JSON-ответ с профилем пользователя.
        """
        serializer = UserSerializer(request.user)
        return Response(serializer.data)


class ClientListCreateView(APIView):
    """Список клиентов и представителей с фильтрацией и создание клиента без пароля."""

    permission_classes = (IsManager,)

    def get(self, request: Request) -> Response:
        """
        Возвращает пагинированный список клиентов и представителей в CRM.

        Args:
            request (Request): HTTP-запрос с query-параметрами поиска и фильтрации.

        Returns:
            Response: Пагинированный список клиентов.
        """
        qs = (
            ClientProfile.objects.select_related("user")
            .prefetch_related(
                "user__contacts__contact_type",
                "group_memberships__group",
                "parent_relationships",
            )
            .order_by("-created_at")
        )

        params = request.query_params
        if search := params.get("search"):
            s = search.strip()
            qs = qs.filter(
                Q(user__first_name__icontains=s)
                | Q(user__last_name__icontains=s)
                | Q(user__middle_name__icontains=s)
                | Q(user__email__icontains=s)
                | Q(user__primary_phone__icontains=s)
            )
        if lifecycle_status := params.get("lifecycle_status"):
            qs = qs.filter(lifecycle_status=lifecycle_status)

        category = params.get("category")
        if category == "child":
            today = date.today()
            cutoff = date(today.year - 18, today.month, today.day)
            qs = qs.filter(
                Q(user__birth_date__gt=cutoff) | Q(parent_relationships__isnull=False)
            ).distinct()
        elif category == "adult":
            today = date.today()
            cutoff = date(today.year - 18, today.month, today.day)
            qs = qs.filter(
                Q(user__birth_date__lte=cutoff) | Q(user__birth_date__isnull=True),
                parent_relationships__isnull=True,
            ).distinct()

        pdn = params.get("pdn_confirmed")
        if pdn == "true":
            qs = qs.filter(
                subject_contracts__consent_audits__action_type="granted",
                subject_contracts__consent_audits__revoked_at__isnull=True,
            ).distinct()
        elif pdn == "false":
            qs = qs.exclude(
                subject_contracts__consent_audits__action_type="granted",
                subject_contracts__consent_audits__revoked_at__isnull=True,
            ).distinct()

        has_groups = params.get("has_groups")
        if has_groups == "true":
            qs = qs.filter(group_memberships__is_active=True).distinct()
        elif has_groups == "false":
            qs = qs.exclude(group_memberships__is_active=True).distinct()

        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(qs, request, view=self)
        serializer = ClientListItemSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)

    def post(self, request: Request) -> Response:
        """
        Создаёт взрослого клиента или ребёнка с привязкой к родителю без пароля.

        Args:
            request (Request): Авторизованный HTTP-запрос сотрудника CRM.

        Returns:
            Response: Данные созданного клиента (и родителя при наличии) со статусом 201.
        """
        serializer = CreateClientSerializer(data=request.data)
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

        try:
            client_profile, parent_profile = create_client_without_password(
                client_data=client_input,
                parent_data=parent_input,
                relation_type=data.get("relation_type_id"),
            )
        except DuplicateClientError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)
        except ClientServiceError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        payload: dict = {"client": ClientProfileSerializer(client_profile).data}
        if parent_profile is not None:
            payload["parent"] = ClientProfileSerializer(parent_profile).data

        application_id = data.get("application_id")
        if application_id is not None:
            from src.admissions.models import GroupApplication

            application = GroupApplication.objects.filter(pk=application_id).first()
            if application is not None:
                if parent_profile is not None:
                    application.client_applicant = parent_profile
                    application.target_client_child = client_profile
                else:
                    application.client_applicant = client_profile
                application.converted_client = client_profile
                application.save(
                    update_fields=["client_applicant", "target_client_child", "converted_client"]
                )
                payload["application_id"] = application.pk

        return Response(payload, status=status.HTTP_201_CREATED)


class ClientDetailView(APIView):
    """Детальная карточка клиента и редактирование его данных в CRM."""

    permission_classes = (IsManager,)

    def _get_client(self, pk: int) -> ClientProfile:
        """
        Возвращает профиль клиента с предзагруженными связями или 404.

        Args:
            pk (int): Идентификатор профиля клиента.

        Returns:
            ClientProfile: Профиль клиента.
        """
        return get_object_or_404(
            ClientProfile.objects.select_related("user").prefetch_related(
                "user__contacts__contact_type",
                "group_memberships__group",
                "parent_relationships__parent_client__user",
                "parent_relationships__relation_type",
                "child_relationships__child_client__user",
                "child_relationships__relation_type",
            ),
            pk=pk,
        )

    def get(self, request: Request, pk: int) -> Response:
        """
        Возвращает полную карточку клиента (контакты, связи, аудит ПДн, группы).

        Args:
            request (Request): Авторизованный HTTP-запрос менеджера CRM.
            pk (int): Идентификатор профиля клиента.

        Returns:
            Response: Детальная карточка клиента со статусом 200.
        """
        client_profile = self._get_client(pk)
        return Response(ClientDetailSerializer(client_profile).data, status=status.HTTP_200_OK)

    def patch(self, request: Request, pk: int) -> Response:
        """
        Частично обновляет данные клиента в CRM.

        Args:
            request (Request): Авторизованный HTTP-запрос с изменяемыми полями.
            pk (int): Идентификатор профиля клиента.

        Returns:
            Response: Обновлённая карточка клиента (200) или ошибка конфликта (409).
        """
        client_profile = self._get_client(pk)
        serializer = ClientUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        try:
            updated = update_client_profile(
                client_profile,
                validated_data=serializer.validated_data,
            )
        except DuplicateClientError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)
        except ClientServiceError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(ClientDetailSerializer(updated).data, status=status.HTTP_200_OK)


class ClientConfirmPdnView(APIView):
    """Подтверждение согласия клиента на обработку персональных данных (152-ФЗ / 63-ФЗ)."""

    permission_classes = (IsManager,)

    def post(self, request: Request, pk: int) -> Response:
        """
        Создаёт запись аудита подтверждения согласия на обработку ПДн.

        Args:
            request (Request): Авторизованный HTTP-запрос менеджера CRM.
            pk (int): Идентификатор профиля клиента.

        Returns:
            Response: Созданная запись аудита согласия со статусом 201.
        """
        client_profile = get_object_or_404(
            ClientProfile.objects.select_related("user"),
            pk=pk,
        )
        serializer = ConfirmPdnSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        audit = confirm_client_pdn(
            client_profile,
            sign_method=data["sign_method"],
            document_version=data["document_version"],
            sign_identifier=data.get("sign_identifier", ""),
            request=request,
        )
        return Response(
            ContractConsentAuditSerializer(audit).data,
            status=status.HTTP_201_CREATED,
        )


class ClientArchiveView(APIView):
    """Архивирование профиля клиента в CRM."""

    permission_classes = (IsManager,)

    def post(self, request: Request, pk: int) -> Response:
        """
        Переводит клиента в статус `archived`.

        Args:
            request (Request): Авторизованный HTTP-запрос менеджера CRM.
            pk (int): Идентификатор профиля клиента.

        Returns:
            Response: Обновлённая карточка клиента со статусом 200.
        """
        client_profile = get_object_or_404(
            ClientProfile.objects.select_related("user"),
            pk=pk,
        )
        archived = archive_and_revoke_client_profile(
            client_profile,
            actor_user=request.user,
            request=request,
        )
        return Response(ClientProfileSerializer(archived).data, status=status.HTTP_200_OK)


class ClientGroupsView(APIView):
    """Список учебных групп конкретного клиента."""

    permission_classes = (IsManager,)

    def get(self, request: Request, pk: int) -> Response:
        """
        Возвращает список учебных групп, в которых числится клиент.

        Args:
            request (Request): Авторизованный HTTP-запрос менеджера CRM.
            pk (int): Идентификатор профиля клиента.

        Returns:
            Response: Список записей участия в группах со статусом 200.
        """
        client_profile = get_object_or_404(ClientProfile, pk=pk)
        memberships = (
            GroupMember.objects.filter(client=client_profile)
            .select_related("group")
            .order_by("-is_active", "group__name")
        )
        return Response(
            ClientGroupMembershipSerializer(memberships, many=True).data,
            status=status.HTTP_200_OK,
        )


class ClientChildrenCreateView(APIView):
    """Создание профиля ребёнка и привязка к существующему родителю."""

    permission_classes = (IsManager,)

    def post(self, request: Request, pk: int) -> Response:
        """
        Создаёт профиль ребёнка без пароля и привязывает его к родителю `pk`.

        Args:
            request (Request): Авторизованный HTTP-запрос менеджера CRM.
            pk (int): Идентификатор `ClientProfile` родителя/представителя.

        Returns:
            Response: Созданный профиль ребёнка со статусом 201.
        """
        parent_profile = get_object_or_404(
            ClientProfile.objects.select_related("user"),
            pk=pk,
        )
        serializer = AddChildToParentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            child_profile = create_child_for_existing_parent(
                parent_profile=parent_profile,
                child_data=PersonInput(
                    first_name=data["first_name"],
                    last_name=data["last_name"],
                    middle_name=data.get("middle_name", ""),
                    birth_date=data["birth_date"],
                    phone=data.get("phone"),
                    email=data.get("email"),
                ),
                relation_type=data["relation_type_id"],
            )
        except DuplicateClientError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)
        except ClientServiceError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        application_id = data.get("application_id")
        if application_id is not None:
            from src.admissions.models import GroupApplication

            application = GroupApplication.objects.filter(pk=application_id).first()
            if application is not None:
                application.client_applicant = parent_profile
                application.target_client_child = child_profile
                application.converted_client = child_profile
                application.save(
                    update_fields=["client_applicant", "target_client_child", "converted_client"]
                )

        return Response(
            {
                "child": ClientProfileSerializer(child_profile).data,
                "parent": ClientProfileSerializer(parent_profile).data,
            },
            status=status.HTTP_201_CREATED,
        )


class LegalDocumentListView(APIView):
    """Публичный список актуальных версий юридических документов и согласий."""

    permission_classes = (AllowAny,)
    authentication_classes = ()

    def get(self, request: Request) -> Response:
        """
        Возвращает активные версии документов с опциональной фильтрацией по `doc_type`.

        Args:
            request (Request): Входящий HTTP-запрос.

        Returns:
            Response: Список активных версий юридических документов.
        """
        qs = LegalDocumentVersion.objects.filter(is_active=True).order_by(
            "doc_type",
            "-effective_from",
            "-id",
        )
        if doc_type := request.query_params.get("doc_type"):
            qs = qs.filter(doc_type=doc_type.strip())
        return Response(
            LegalDocumentVersionSerializer(qs, many=True).data,
            status=status.HTTP_200_OK,
        )


class ClientContractsView(APIView):
    """Список договоров и согласий клиента с последним аудитом ПЭП."""

    permission_classes = (IsManager,)

    def get(self, request: Request, pk: int) -> Response:
        """
        Возвращает договоры и согласия клиента `pk`.

        Args:
            request (Request): Авторизованный HTTP-запрос менеджера CRM.
            pk (int): Идентификатор профиля клиента.

        Returns:
            Response: Список договоров с последним аудитом ПЭП.
        """
        client_profile = get_object_or_404(ClientProfile, pk=pk)
        contracts = (
            ClientContract.objects.filter(subject_client=client_profile)
            .select_related("client", "subject_client")
            .prefetch_related("consent_audits__document", "consent_audits__contract")
            .order_by("-valid_from", "-id")
        )
        return Response(
            ClientContractSerializer(contracts, many=True).data,
            status=status.HTTP_200_OK,
        )


class ClientConfirmConsentView(APIView):
    """Подтверждение согласия или договора клиента по типу (`pdn`, `marketing`, `education`)."""

    permission_classes = (IsManager,)

    def post(self, request: Request, pk: int) -> Response:
        """
        Фиксирует подтверждение согласия указанного типа для клиента `pk`.

        Args:
            request (Request): Авторизованный HTTP-запрос менеджера CRM.
            pk (int): Идентификатор профиля клиента.

        Returns:
            Response: Созданная запись аудита согласия со статусом 201.
        """
        client_profile = get_object_or_404(
            ClientProfile.objects.select_related("user"),
            pk=pk,
        )
        serializer = ClientConsentActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        signer_id = data.get("signer_client_id")
        signer_profile = (
            get_object_or_404(ClientProfile.objects.select_related("user"), pk=signer_id)
            if signer_id
            else client_profile
        )
        audit = confirm_client_consent(
            signer_profile,
            contract_type=data["contract_type"],
            subject_client=client_profile,
            sign_method=data["sign_method"],
            document_version=data["document_version"],
            sign_identifier=data.get("sign_identifier", ""),
            performed_at=data.get("performed_at"),
            request=request,
        )
        return Response(
            ContractConsentAuditSerializer(audit).data,
            status=status.HTTP_201_CREATED,
        )


class ClientRevokeConsentView(APIView):
    """Отзыв активного согласия клиента по типу (`pdn`, `marketing`, `education`)."""

    permission_classes = (IsManager,)

    def post(self, request: Request, pk: int) -> Response:
        """
        Отзывает активные согласия клиента `pk` указанного типа (152-ФЗ).

        Args:
            request (Request): Авторизованный HTTP-запрос менеджера CRM.
            pk (int): Идентификатор профиля клиента.

        Returns:
            Response: Список созданных записей аудита об отзыве со статусом 200.
        """
        client_profile = get_object_or_404(
            ClientProfile.objects.select_related("user"),
            pk=pk,
        )
        serializer = ClientRevokeConsentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        revoked = revoke_client_consent(
            client_profile,
            contract_type=data["contract_type"],
            sign_method=data["sign_method"],
            sign_identifier=data.get("sign_identifier", ""),
            request=request,
        )
        return Response(
            ContractConsentAuditSerializer(revoked, many=True).data,
            status=status.HTTP_200_OK,
        )


def _serialize_certificate_publication_subjects(
    actor_client: ClientProfile,
) -> list[dict[str, object]]:
    """Формирует список субъектов ПДн, доступных клиенту/представителю для ПЭП-согласия.

    Args:
        actor_client (ClientProfile): Авторизованный профиль клиента/родителя.

    Returns:
        list[dict[str, object]]: Состояния согласий на публикацию ФИО в сертификатах.
    """
    subjects: list[ClientProfile] = []
    if not is_minor_client(actor_client):
        subjects.append(actor_client)
    children = [
        rel.child_client
        for rel in ClientRelationship.objects.filter(parent_client=actor_client)
        .select_related("child_client__user")
        .order_by("id")
    ]
    subjects.extend(children)

    rows: list[dict[str, object]] = []
    for subj in subjects:
        full_name = " ".join(
            part
            for part in (
                subj.user.last_name,
                subj.user.first_name,
                subj.user.middle_name,
            )
            if part
        )
        latest_audit = (
            ContractConsentAudit.objects.filter(
                contract__subject_client=subj,
                contract__contract_type=ContractType.CERTIFICATE_PUBLICATION,
                action_type="granted",
                revoked_at__isnull=True,
            )
            .order_by("-performed_at", "-id")
            .first()
        )
        rows.append(
            {
                "client_id": subj.id,
                "full_name": full_name or subj.case_number,
                "is_minor": is_minor_client(subj),
                "pdn_confirmed": has_active_consent(subj, ContractType.PDN),
                "certificate_publication_confirmed": latest_audit is not None,
                "can_show_public_name": can_show_certificate_public_name(subj),
                "sign_method": latest_audit.sign_method if latest_audit else None,
                "performed_at": latest_audit.performed_at.isoformat() if latest_audit else None,
            }
        )
    return rows


class MyCertificatePublicationView(APIView):
    """Управление согласием на публикацию ФИО в QR-верификации через ПЭП (152-ФЗ)."""

    permission_classes = (IsStudent,)

    def get(self, request: Request) -> Response:
        """Возвращает доступных для управления субъектов (взрослого клиента и/или детей).

        Args:
            request (Request): Входящий HTTP-запрос клиентского портала.

        Returns:
            Response: Список субъектов и статусов их согласий.
        """
        actor_client: ClientProfile = request.user.client_profile
        return Response(_serialize_certificate_publication_subjects(actor_client))

    def post(self, request: Request) -> Response:
        """Подписывает или отзывает согласие на публикацию ФИО по ПЭП (63-ФЗ / 152-ФЗ).

        Args:
            request (Request): Входящий HTTP-запрос с `subject_client_id`, `enabled`, `pep_code`.

        Returns:
            Response: Обновлённый список субъектов и статусов согласий.
        """
        actor_client: ClientProfile = request.user.client_profile
        serializer = MyCertificatePublicationActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        subject = get_object_or_404(
            ClientProfile.objects.select_related("user"),
            pk=data["subject_client_id"],
        )
        is_own = subject.id == actor_client.id
        is_child = ClientRelationship.objects.filter(
            parent_client=actor_client,
            child_client=subject,
        ).exists()
        if not (is_own or is_child):
            return Response(
                {"detail": "Нет прав на управление согласием указанного ученика."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if data["enabled"]:
            pep_code = (data.get("pep_code") or "").strip()
            if len(pep_code) < 4 or not pep_code.isdigit():
                return Response(
                    {"detail": "Введите цифровой код подтверждения ПЭП (4–6 цифр)."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            confirm_client_consent(
                actor_client,
                contract_type=ContractType.CERTIFICATE_PUBLICATION,
                subject_client=subject,
                sign_method=ConsentSignMethod.SMS_CODE,
                sign_identifier=actor_client.user.primary_phone
                or actor_client.user.email
                or f"client#{actor_client.id}",
                request=request,
            )
        else:
            revoke_client_consent(
                actor_client,
                contract_type=ContractType.CERTIFICATE_PUBLICATION,
                subject_client=subject,
                sign_method=ConsentSignMethod.SMS_CODE,
                request=request,
            )

        return Response(_serialize_certificate_publication_subjects(actor_client))


class ClientSelfRevokePdnView(APIView):
    """Самостоятельный отзыв согласия на обработку ПДн клиентом или родителем."""

    permission_classes = (IsStudent,)

    def post(self, request: Request) -> Response:
        """Отзывает согласие на обработку ПДн для самого клиента или его ребёнка.

        Args:
            request (Request): Авторизованный HTTP-запрос клиентского портала.

        Returns:
            Response: Сводка по отозванным записям, статусу обезличивания и активным основаниям.
        """
        actor_client: ClientProfile = request.user.client_profile
        serializer = ClientSelfRevokePdnSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        subject_id = data.get("subject_client_id") or actor_client.id
        subject = get_object_or_404(
            ClientProfile.objects.select_related("user"),
            pk=subject_id,
        )
        is_own = subject.id == actor_client.id
        is_child = ClientRelationship.objects.filter(
            parent_client=actor_client,
            child_client=subject,
        ).exists()
        if not (is_own or is_child):
            return Response(
                {"detail": "Нет прав на отзыв согласия указанного клиента."},
                status=status.HTTP_403_FORBIDDEN,
            )

        revoked = revoke_client_consent(
            actor_client,
            contract_type=ContractType.PDN,
            subject_client=subject,
            sign_method=data["sign_method"],
            request=request,
        )
        subject.refresh_from_db()
        return Response(
            {
                "revoked_count": len(revoked),
                "anonymized": subject.anonymized_at is not None,
                "active_legal_bases": sorted(get_active_legal_bases(subject)),
            },
            status=status.HTTP_200_OK,
        )


class RestoreAnonymizedAccountView(APIView):
    """Восстановление обезличенного профиля клиента по email в течение 180 дней."""

    authentication_classes = ()
    permission_classes = (AllowAny,)
    throttle_classes = (AuthIPRateThrottle,)

    def post(self, request: Request) -> Response:
        """Ищет обезличенный профиль по хэшу email и восстанавливает доступ.

        Args:
            request (Request): Входящий HTTP-запрос с email и новыми данными клиента.

        Returns:
            Response: Идентификатор восстановленного профиля либо 404 при отсутствии/истечении срока.
        """
        serializer = RestoreAnonymizedAccountSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        restored = restore_anonymized_client_by_email(
            email=data["email"],
            first_name=data.get("first_name", ""),
            last_name=data.get("last_name", ""),
            middle_name=data.get("middle_name", ""),
            primary_phone=data.get("primary_phone"),
            password=data.get("password") or None,
        )
        if restored is None:
            return Response(
                {"detail": "Обезличенный профиль не найден или срок восстановления истёк."},
                status=status.HTTP_404_NOT_FOUND,
            )

        return Response(
            {
                "restored": True,
                "client_id": restored.id,
                "lifecycle_status": restored.lifecycle_status,
            },
            status=status.HTTP_200_OK,
        )


class AccountRecoveryRequestListCreateView(APIView):
    """Подача заявки на восстановление с портала (POST) и список заявок в CRM (GET)."""

    def get_permissions(self):
        """Разрешает анонимную подачу заявки, но просмотр списка — только менеджеру CRM."""
        if self.request.method == "POST":
            return [AllowAny()]
        return [IsManager()]

    def get_authenticators(self):
        """Отключает JWT-аутентификацию для публичной формы подачи заявки."""
        if getattr(self, "request", None) and self.request.method == "POST":
            return []
        return super().get_authenticators()

    def get_throttles(self):
        """Ограничивает частоту анонимной подачи заявок по IP."""
        if self.request.method == "POST":
            return [AuthIPRateThrottle()]
        return super().get_throttles()

    def get(self, request: Request) -> Response:
        """Возвращает пагинированный список заявок на восстановление аккаунта в CRM.

        Args:
            request (Request): Авторизованный HTTP-запрос менеджера CRM.

        Returns:
            Response: Страница со списком заявок на восстановление.
        """
        queryset = AccountRecoveryRequest.objects.select_related(
            "matched_client__user",
            "reviewed_by",
        ).order_by("-created_at", "-id")
        status_filter = request.query_params.get("status", "").strip()
        if status_filter:
            queryset = queryset.filter(status=status_filter)

        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(queryset, request)
        serializer = AccountRecoveryRequestSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)

    def post(self, request: Request) -> Response:
        """Создаёт заявку клиента на восстановление архивного аккаунта.

        Args:
            request (Request): Публичный HTTP-запрос с анкетой восстановления.

        Returns:
            Response: Идентификатор и статус созданной заявки (201).
        """
        serializer = AccountRecoveryRequestCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        created = create_account_recovery_request(
            last_name=data["last_name"],
            first_name=data["first_name"],
            middle_name=data.get("middle_name", ""),
            last_email=data.get("last_email", ""),
            last_phone=data.get("last_phone", ""),
            contact=data["contact"],
            comment=data.get("comment", ""),
        )
        return Response(
            {"id": created.id, "status": created.status},
            status=status.HTTP_201_CREATED,
        )


class ApproveAccountRecoveryRequestView(APIView):
    """Одобрение заявки на восстановление аккаунта сотрудником CRM."""

    permission_classes = (IsManager,)

    def post(self, request: Request, pk: int) -> Response:
        """Восстанавливает профиль клиента и закрывает заявку со статусом `approved`.

        Args:
            request (Request): Авторизованный HTTP-запрос менеджера CRM.
            pk (int): Идентификатор `AccountRecoveryRequest`.

        Returns:
            Response: Обновлённая заявка на восстановление (200).
        """
        recovery_request = get_object_or_404(AccountRecoveryRequest, pk=pk)
        serializer = ApproveRecoveryRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        updated = approve_account_recovery_request(
            recovery_request,
            actor_user=request.user,
            client_id=data.get("client_id"),
            email=data.get("email", ""),
            first_name=data.get("first_name", ""),
            last_name=data.get("last_name", ""),
            middle_name=data.get("middle_name", ""),
            primary_phone=data.get("primary_phone"),
            review_note=data.get("review_note", ""),
        )
        return Response(AccountRecoveryRequestSerializer(updated).data, status=status.HTTP_200_OK)


class RejectAccountRecoveryRequestView(APIView):
    """Отклонение заявки на восстановление аккаунта сотрудником CRM."""

    permission_classes = (IsManager,)

    def post(self, request: Request, pk: int) -> Response:
        """Отклоняет заявку на восстановление со статусом `rejected`.

        Args:
            request (Request): Авторизованный HTTP-запрос менеджера CRM.
            pk (int): Идентификатор `AccountRecoveryRequest`.

        Returns:
            Response: Обновлённая заявка на восстановление (200).
        """
        recovery_request = get_object_or_404(AccountRecoveryRequest, pk=pk)
        serializer = RejectRecoveryRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        updated = reject_account_recovery_request(
            recovery_request,
            actor_user=request.user,
            review_note=serializer.validated_data.get("review_note", ""),
        )
        return Response(AccountRecoveryRequestSerializer(updated).data, status=status.HTTP_200_OK)
