"""Представления API и сериализаторы для цифровых сертификатов."""
from __future__ import annotations

from pathlib import Path

from django.conf import settings
from django.db.models import Q
from django.http import FileResponse, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, serializers, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.authn.throttles import CertificateDownloadThrottle, CertificateVerifyThrottle
from src.core.permissions import IsAdmin, IsManager, IsStudent
from src.dictionaries.models import SchoolContact, SchoolInfo
from src.education.certificate_generator import ensure_certificate_files
from src.education.certificate_services import reissue_certificate
from src.education.journal_views import IsManagerOrGroupTeacher, _get_journal_group
from src.education.models import Certificate, CertificateStatus
from src.users.models import ClientProfile, ClientRelationship
from src.users.services import can_show_certificate_public_name


class CertificateSerializer(serializers.ModelSerializer):
    """Сериализатор метаданных цифрового сертификата."""

    class Meta:
        model = Certificate
        fields = (
            "id",
            "certificate_number",
            "verification_token",
            "client_id",
            "group_id",
            "group_code",
            "group_name",
            "study_plan_id",
            "study_plan_name",
            "language_name",
            "level_code",
            "level_name",
            "student_full_name",
            "director_full_name",
            "final_grade",
            "attendance_percent",
            "status",
            "issued_at",
            "revoked_at",
            "revoke_reason",
            "superseded_by_id",
        )


class CertificateRevokeInputSerializer(serializers.Serializer):
    """Входной сериализатор аннулирования сертификата руководителем."""

    reason = serializers.CharField(max_length=500, allow_blank=False, trim_whitespace=True)


class CertificateVerificationSerializer(serializers.ModelSerializer):
    """Публичный сериализатор сведений о сертификате для проверки по QR-коду."""

    is_personal_data_hidden = serializers.SerializerMethodField()
    student_full_name = serializers.SerializerMethodField()
    school_requisites = serializers.SerializerMethodField()

    class Meta:
        model = Certificate
        fields = (
            "certificate_number",
            "status",
            "is_personal_data_hidden",
            "student_full_name",
            "school_full_name",
            "school_short_name",
            "school_requisites",
            "study_plan_name",
            "language_name",
            "level_name",
            "issued_at",
            "revoked_at",
            "revoke_reason",
        )

    def get_is_personal_data_hidden(self, obj: Certificate) -> bool:
        """Возвращает True, если ФИО владельца скрыто настройками конфиденциальности.

        Args:
            obj: Экземпляр сертификата.

        Returns:
            Признак скрытия персональных данных.
        """
        return not can_show_certificate_public_name(obj.client)

    def get_student_full_name(self, obj: Certificate) -> str | None:
        """Возвращает ФИО владельца только при наличии явного согласия на публикацию.

        Args:
            obj: Экземпляр сертификата.

        Returns:
            ФИО слушателя или `None` в обезличенном режиме.
        """
        if not can_show_certificate_public_name(obj.client):
            return None
        return obj.student_full_name

    def get_school_requisites(self, obj: Certificate) -> dict[str, object]:
        """Возвращает реквизиты и контакты школы из справочника SchoolInfo.

        Args:
            obj: Экземпляр сертификата.

        Returns:
            Словарь с наименованием, индексом, адресом и контактами школы.
        """
        school = SchoolInfo.objects.order_by("id").first()
        contacts = []
        if school is not None:
            contacts = [
                {
                    "type": c.contact_type.name,
                    "value": c.value,
                }
                for c in SchoolContact.objects.filter(school=school)
                .select_related("contact_type")
                .order_by("order", "id")
            ]
        return {
            "full_name": obj.school_full_name or (school.full_name if school else ""),
            "short_name": obj.school_short_name or (school.short_name if school else ""),
            "address": school.address if school else "",
            "postal_code": school.postal_code if school else "",
            "contacts": contacts,
        }


def _can_access_certificate(request: Request, cert: Certificate) -> bool:
    """Проверяет право пользователя на просмотр и скачивание конкретного сертификата.

    Args:
        request: Входящий HTTP-запрос DRF.
        cert: Целевой экземпляр сертификата.

    Returns:
        True, если пользователь имеет доступ к сертификату.
    """
    user = request.user
    if not user or not user.is_authenticated:
        return False
    if user.is_superuser:
        return True

    emp = getattr(user, "employee_profile", None)
    if emp is not None and emp.is_active:
        return True

    client_profile = getattr(user, "client_profile", None)
    if client_profile is not None:
        if cert.client_id == client_profile.id:
            return True
        return ClientRelationship.objects.filter(
            parent_client=client_profile,
            child_client_id=cert.client_id,
        ).exists()
    return False


def _build_certificate_file_response(
    *,
    abs_path: Path,
    rel_path: str,
    content_type: str,
    disposition: str,
) -> HttpResponse:
    """Формирует HTTP-ответ с файлом через X-Accel-Redirect или FileResponse.

    Args:
        abs_path: Абсолютный путь к файлу на диске.
        rel_path: Относительный путь от `MEDIA_ROOT`.
        content_type: MIME-тип отдаваемого файла.
        disposition: Значение заголовка `Content-Disposition`.

    Returns:
        HTTP-ответ для отдачи файла клиенту.
    """
    if getattr(settings, "USE_X_ACCEL_REDIRECT", False):
        response = HttpResponse(content_type=content_type)
        response["X-Accel-Redirect"] = f"/protected-media/{rel_path}"
    else:
        response = FileResponse(abs_path.open("rb"), content_type=content_type)
    response["Content-Disposition"] = disposition
    response["Cache-Control"] = "private, max-age=300"
    return response


class ClientCertificatesListView(APIView):
    """Список цифровых сертификатов клиента для CRM (с опциональным фильтром по группе)."""

    permission_classes = (IsManager,)

    def get(self, request: Request, client_id: int) -> Response:
        """Возвращает список сертификатов указанного клиента.

        Args:
            request: Входящий HTTP-запрос (опционально `?group_id=`).
            client_id: Идентификатор профиля клиента.

        Returns:
            JSON-список сертификатов клиента.
        """
        client = get_object_or_404(ClientProfile, pk=client_id)
        qs = Certificate.objects.filter(client=client).order_by("-issued_at", "-id")
        raw_group_id = request.query_params.get("group_id")
        if raw_group_id and raw_group_id.isdigit():
            qs = qs.filter(group_id=int(raw_group_id))
        return Response(CertificateSerializer(qs, many=True).data)


class GroupCertificatesListView(APIView):
    """Список цифровых сертификатов учебной группы (путь Группа -> Клиент -> Сертификаты)."""

    permission_classes = (IsManagerOrGroupTeacher,)

    def get(self, request: Request, pk: int) -> Response:
        """Возвращает список сертификатов по учебной группе.

        Args:
            request: Входящий HTTP-запрос.
            pk: Идентификатор учебной группы.

        Returns:
            JSON-список сертификатов группы.
        """
        group = _get_journal_group(request, pk)
        qs = Certificate.objects.filter(group=group).order_by("-issued_at", "-id")
        return Response(CertificateSerializer(qs, many=True).data)


class MyCertificatesListView(APIView):
    """Список сертификатов текущего пользователя клиентского портала и его детей."""

    permission_classes = (IsStudent,)

    def get(self, request: Request) -> Response:
        """Возвращает сертификаты ученика и привязанных к нему детей.

        Args:
            request: Входящий HTTP-запрос клиента.

        Returns:
            JSON-список сертификатов.
        """
        client_profile: ClientProfile = request.user.client_profile
        child_ids = list(
            ClientRelationship.objects.filter(parent_client=client_profile).values_list(
                "child_client_id", flat=True
            )
        )
        qs = Certificate.objects.filter(
            Q(client=client_profile) | Q(client_id__in=child_ids)
        ).order_by("-issued_at", "-id")
        return Response(CertificateSerializer(qs, many=True).data)


class CertificatePreviewView(APIView):
    """Отдача PNG-предпросмотра сертификата с ограничением частоты запросов."""

    permission_classes = (permissions.IsAuthenticated,)
    throttle_classes = (CertificateDownloadThrottle,)

    def get(self, request: Request, pk: int) -> HttpResponse:
        """Возвращает PNG-изображение предпросмотра сертификата.

        Args:
            request: Входящий HTTP-запрос.
            pk: Идентификатор сертификата.

        Returns:
            HTTP-ответ с PNG-изображением или 403 при отсутствии прав.
        """
        cert = get_object_or_404(Certificate, pk=pk)
        if not _can_access_certificate(request, cert):
            return Response(
                {"detail": "Недостаточно прав для просмотра этого сертификата."},
                status=status.HTTP_403_FORBIDDEN,
            )
        png_abs, _ = ensure_certificate_files(cert)
        return _build_certificate_file_response(
            abs_path=png_abs,
            rel_path=cert.png_path,
            content_type="image/png",
            disposition=f'inline; filename="{cert.certificate_number}.png"',
        )


class CertificateDownloadView(APIView):
    """Скачивание PDF-файла действительного сертификата с троттлингом."""

    permission_classes = (permissions.IsAuthenticated,)
    throttle_classes = (CertificateDownloadThrottle,)

    def get(self, request: Request, pk: int) -> HttpResponse:
        """Возвращает PDF-файл действительного сертификата.

        Args:
            request: Входящий HTTP-запрос.
            pk: Идентификатор сертификата.

        Returns:
            HTTP-ответ с PDF-файлом, 403 при отсутствии прав или 409 для аннулированного.
        """
        cert = get_object_or_404(Certificate, pk=pk)
        if not _can_access_certificate(request, cert):
            return Response(
                {"detail": "Недостаточно прав для скачивания этого сертификата."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if cert.status == CertificateStatus.REVOKED:
            return Response(
                {"detail": "Нельзя скачать PDF аннулированного сертификата."},
                status=status.HTTP_409_CONFLICT,
            )

        raw_unsigned = (request.query_params.get("unsigned") or "").strip().lower()
        unsigned = raw_unsigned in ("1", "true", "yes")
        if unsigned:
            emp = getattr(request.user, "employee_profile", None)
            if not (request.user.is_superuser or (emp is not None and emp.is_active)):
                return Response(
                    {"detail": "Вариант без печати и подписи доступен только сотрудникам."},
                    status=status.HTTP_403_FORBIDDEN,
                )

        _, pdf_abs = ensure_certificate_files(
            cert,
            include_stamp_and_signature=not unsigned,
        )
        rel_pdf = (
            f"certificates/{pdf_abs.name}"
            if unsigned
            else cert.pdf_path
        )
        dl_name = (
            f"{cert.certificate_number}-unsigned.pdf"
            if unsigned
            else f"{cert.certificate_number}.pdf"
        )
        return _build_certificate_file_response(
            abs_path=pdf_abs,
            rel_path=rel_pdf,
            content_type="application/pdf",
            disposition=f'attachment; filename="{dl_name}"',
        )


class CertificateRevokeView(APIView):
    """Аннулирование сертификата руководителем с указанием причины."""

    permission_classes = (IsAdmin,)

    def post(self, request: Request, pk: int) -> Response:
        """Переводит действительный сертификат в статус `revoked`.

        Args:
            request: Входящий HTTP-запрос с полем `reason`.
            pk: Идентификатор сертификата.

        Returns:
            Обновлённые метаданные сертификата или 409, если он уже аннулирован.
        """
        cert = get_object_or_404(Certificate, pk=pk)
        if cert.status == CertificateStatus.REVOKED:
            return Response(
                {"detail": "Сертификат уже аннулирован."},
                status=status.HTTP_409_CONFLICT,
            )

        serializer = CertificateRevokeInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        cert.status = CertificateStatus.REVOKED
        cert.revoked_at = timezone.now()
        cert.revoked_by = getattr(request.user, "employee_profile", None)
        cert.revoke_reason = serializer.validated_data["reason"]
        cert.png_path = ""
        cert.pdf_path = ""
        cert.save(
            update_fields=[
                "status",
                "revoked_at",
                "revoked_by",
                "revoke_reason",
                "png_path",
                "pdf_path",
                "updated_at",
            ]
        )
        return Response(CertificateSerializer(cert).data)


class CertificateReissueView(APIView):
    """Перевыпуск действительного сертификата руководителем с актуальными данными."""

    permission_classes = (IsAdmin,)

    def post(self, request: Request, pk: int) -> Response:
        """Аннулирует старый сертификат и выпускает новый с актуальными ФИО и реквизитами.

        Args:
            request: Входящий HTTP-запрос с полем `reason`.
            pk: Идентификатор перевыпускаемого сертификата.

        Returns:
            Метаданные нового сертификата или 409, если исходный уже аннулирован.
        """
        cert = get_object_or_404(Certificate, pk=pk)
        if cert.status == CertificateStatus.REVOKED:
            return Response(
                {"detail": "Нельзя перевыпустить уже аннулированный сертификат."},
                status=status.HTTP_409_CONFLICT,
            )

        serializer = CertificateRevokeInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            new_cert = reissue_certificate(
                certificate=cert,
                reason=serializer.validated_data["reason"],
                actor_employee=getattr(request.user, "employee_profile", None),
            )
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)

        return Response(CertificateSerializer(new_cert).data, status=status.HTTP_201_CREATED)


class CertificateVerifyView(APIView):
    """Публичная верификация сертификата по криптостойкому токену из QR-кода."""

    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()
    throttle_classes = (CertificateVerifyThrottle,)

    def get(self, request: Request, token: str) -> Response:
        """Возвращает публичные сведения о сертификате по его verification_token.

        Args:
            request: Входящий HTTP-запрос без авторизации.
            token: Криптостойкий токен из QR-кода.

        Returns:
            Сведения о сертификате (с учётом согласия на ПДн и security-заголовков) или 404.
        """
        cert = get_object_or_404(
            Certificate.objects.select_related("client"),
            verification_token=token,
        )
        response = Response(CertificateVerificationSerializer(cert).data)
        response["X-Robots-Tag"] = "noindex, nofollow, noarchive"
        response["Referrer-Policy"] = "no-referrer"
        response["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        response["Pragma"] = "no-cache"
        response["Expires"] = "0"
        return response
