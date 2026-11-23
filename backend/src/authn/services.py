"""Сервисный слой для выпуска, ротации, отзыва stateful JWT и управления аккаунтом."""
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from urllib.parse import urlparse

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.db import transaction
from django.db.models import Exists, F
from django.utils import timezone
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from rest_framework.request import Request
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.token_blacklist.models import OutstandingToken

from src.authn.models import PortalScope, RevocationReason, RevokedToken, TokenType, UserSession
from src.authn.tokens import StatefulAccessToken, StatefulRefreshToken, normalize_jti

User = get_user_model()

# Вычисляется один раз при загрузке модуля, чтобы при попытке входа с несуществующим email
# всё равно выполнялась проверка Argon2 и сохранялось примерно одинаковое время ответа.
_DUMMY_ARGON2_HASH = make_password("dummy-constant-time-secret", hasher="argon2")


class AuthServiceError(Exception):
    """Базовое исключение сервисного слоя аутентификации."""


class InvalidCredentialsError(AuthServiceError):
    """Выбрасывается при неверных учётных данных (email/пароль)."""


class InvalidTokenError(AuthServiceError):
    """Выбрасывается при повреждённом, истёкшем или невалидном токене."""


class TokenReuseError(AuthServiceError):
    """Выбрасывается при обнаружении повторного использования refresh-токена."""


class SessionNotFoundError(AuthServiceError):
    """Выбрасывается, если запрашиваемая сессия пользователя не найдена."""


class PasswordResetInvalidError(AuthServiceError):
    """Выбрасывается при невалидном или истёкшем токене сброса пароля."""


class PortalAccessDeniedError(AuthServiceError):
    """Выбрасывается, если у пользователя нет профиля для входа в выбранный портал."""


def resolve_request_portal(
    request: Request | None,
    explicit_portal: str | None = None,
) -> str | None:
    """
    Определяет целевой портал (`crm` или `cabinet`) по домену (Host/Origin) или `X-Portal`.

    Проверка домена (`CRM_DOMAIN` / `CABINET_DOMAIN`) имеет приоритет над заголовком
    и параметром запроса, чтобы исключить подмену портала на разных доменах.

    Args:
        request (Request | None): Входящий HTTP-запрос DRF или None.
        explicit_portal (str | None): Явно переданный портал (например, из тела login).

    Returns:
        str | None: `crm`, `cabinet`, `api` или None, если портал не определён.
    """
    if request is not None:
        host = request.get_host().split(":")[0].lower() if hasattr(request, "get_host") else ""
        origin_host = ""
        origin = request.META.get("HTTP_ORIGIN", "")
        if origin:
            origin_host = (urlparse(origin).hostname or "").lower()

        crm_domain = getattr(settings, "CRM_DOMAIN", "").lower()
        cabinet_domain = getattr(settings, "CABINET_DOMAIN", "").lower()

        if crm_domain and (host == crm_domain or origin_host == crm_domain):
            return PortalScope.CRM
        if cabinet_domain and (host == cabinet_domain or origin_host == cabinet_domain):
            return PortalScope.CABINET

        header_portal = request.META.get("HTTP_X_PORTAL", "").strip().lower()
        if header_portal in (PortalScope.CRM, PortalScope.CABINET):
            return header_portal

    if explicit_portal in (PortalScope.CRM, PortalScope.CABINET, PortalScope.API):
        return explicit_portal
    return None


def assert_user_allowed_for_portal(user: User, portal: str) -> None:
    """
    Проверяет, имеет ли пользователь право входа в указанный портал.

    Args:
        user (User): Аутентифицированный пользователь.
        portal (str): Целевой портал (`crm`, `cabinet` или `api`).

    Raises:
        PortalAccessDeniedError: Если у пользователя отсутствует нужный профиль.
    """
    if portal == PortalScope.CRM:
        if user.is_superuser:
            return
        employee = getattr(user, "employee_profile", None)
        if employee is None or not employee.is_active:
            raise PortalAccessDeniedError("Доступ к CRM разрешён только активным сотрудникам.")
    elif portal == PortalScope.CABINET and not hasattr(user, "client_profile"):
        raise PortalAccessDeniedError("Доступ в личный кабинет разрешён только клиентам.")


@dataclass(frozen=True, slots=True)
class TokenPair:
    """Метаданные выпущенной пары access/refresh токенов."""

    access: str
    refresh: str
    access_expires_at: datetime
    expires_in: int
    sid: uuid.UUID


def _extract_client_ip(request: Request | None) -> str | None:
    """
    Извлекает IP-адрес клиента из заголовка X-Forwarded-For или REMOTE_ADDR.

    Args:
        request (Request | None): Входящий HTTP-запрос DRF или None.

    Returns:
        str | None: IP-адрес клиента или None.
    """
    if request is None:
        return None
    forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded_for:
        return forwarded_for.split(",")[0].strip()[:45]
    remote_addr = request.META.get("REMOTE_ADDR")
    return remote_addr[:45] if remote_addr else None


def _extract_user_agent(request: Request | None) -> str:
    """
    Извлекает и обрезает заголовок User-Agent до 512 символов.

    Args:
        request (Request | None): Входящий HTTP-запрос DRF или None.

    Returns:
        str: Строка User-Agent (пустая, если заголовок отсутствует).
    """
    if request is None:
        return ""
    return str(request.META.get("HTTP_USER_AGENT", ""))[:512]


def _exp_to_utc_datetime(exp_claim: float) -> datetime:
    """
    Преобразует UNIX-метку `exp` в timezone-aware datetime в UTC.

    Args:
        exp_claim (float): Значение UNIX timestamp из claim `exp`.

    Returns:
        datetime: Время истечения срока действия в часовом поясе UTC.
    """
    return datetime.fromtimestamp(float(exp_claim), tz=UTC)


def _build_session_revocation_records(
    session: UserSession,
    reason: str,
) -> list[RevokedToken]:
    """
    Формирует записи `RevokedToken` для всех известных JTI указанной сессии.

    Args:
        session (UserSession): Сессия пользователя, токены которой отзываются.
        reason (str): Причина отзыва из `RevocationReason`.

    Returns:
        list[RevokedToken]: Список объектов для пакетной вставки в denylist.
    """
    records: list[RevokedToken] = []
    if session.current_access_jti and session.current_access_expires_at:
        records.append(
            RevokedToken(
                jti=normalize_jti(session.current_access_jti),
                user=session.user,
                token_type=TokenType.ACCESS,
                sid=session.sid,
                expires_at=session.current_access_expires_at,
                reason=reason,
            )
        )
    if session.current_refresh_jti and session.current_refresh_expires_at:
        records.append(
            RevokedToken(
                jti=normalize_jti(session.current_refresh_jti),
                user=session.user,
                token_type=TokenType.REFRESH,
                sid=session.sid,
                expires_at=session.current_refresh_expires_at,
                reason=reason,
            )
        )
    return records


def _revoke_session_locked(session: UserSession, reason: str) -> None:
    """
    Вносит известные JTI в denylist и помечает заблокированную `UserSession` отозванной.

    Args:
        session (UserSession): Заблокированная через `select_for_update` сессия.
        reason (str): Причина отзыва из `RevocationReason`.
    """
    records = _build_session_revocation_records(session, reason)
    if records:
        RevokedToken.objects.bulk_create(records, ignore_conflicts=True)
    if session.revoked_at is None:
        session.revoked_at = timezone.now()
        session.save(update_fields=["revoked_at"])


def authenticate_by_email(email: str, password: str) -> User:
    """
    Аутентифицирует активного пользователя по email и паролю.

    Даже при отсутствии пользователя выполняет проверку Argon2-хэша, чтобы
    время ответа оставалось равномерным и не позволяло перебирать email.

    Args:
        email (str): Электронная почта пользователя.
        password (str): Пароль в открытом виде.

    Returns:
        User: Аутентифицированный активный пользователь.

    Raises:
        InvalidCredentialsError: При неверном пароле, отсутствии или неактивности.
    """
    normalized_email = email.strip().lower()
    user = User.objects.filter(email__iexact=normalized_email).first()
    if user is None:
        check_password(password, _DUMMY_ARGON2_HASH)
        raise InvalidCredentialsError("Invalid email or password.")

    if not user.check_password(password) or not user.is_active:
        raise InvalidCredentialsError("Invalid email or password.")

    return user


def issue_tokens(
    user: User,
    request: Request | None = None,
    portal: str = PortalScope.API,
) -> TokenPair:
    """
    Создаёт новую `UserSession` и выпускает пару stateful access/refresh токенов.

    Args:
        user (User): Аутентифицированный пользователь.
        request (Request | None): Входящий HTTP-запрос для фиксации IP и User-Agent.
        portal (str): Портал назначения (`crm`, `cabinet` или `api`).

    Returns:
        TokenPair: Выпущенная пара токенов и метаданные сессии.
    """
    assert_user_allowed_for_portal(user, portal)
    now = timezone.now()
    with transaction.atomic():
        session = UserSession.objects.create(
            user=user,
            portal=portal,
            last_used_at=now,
            user_agent=_extract_user_agent(request),
            ip=_extract_client_ip(request),
        )
        refresh = StatefulRefreshToken.for_user_session(user, session.sid, portal=portal)
        access = refresh.access_token

        access_exp = _exp_to_utc_datetime(access["exp"])
        refresh_exp = _exp_to_utc_datetime(refresh["exp"])

        session.current_access_jti = normalize_jti(access["jti"])
        session.current_access_expires_at = access_exp
        session.current_refresh_jti = normalize_jti(refresh["jti"])
        session.current_refresh_expires_at = refresh_exp
        session.save(
            update_fields=[
                "current_access_jti",
                "current_access_expires_at",
                "current_refresh_jti",
                "current_refresh_expires_at",
            ]
        )

    expires_in = max(0, int((access_exp - now).total_seconds()))
    return TokenPair(
        access=str(access),
        refresh=str(refresh),
        access_expires_at=access_exp,
        expires_in=expires_in,
        sid=session.sid,
    )


def rotate_refresh(raw_refresh: str, request: Request | None = None) -> TokenPair:
    """
    Атомарно валидирует и ротирует refresh-токен с защитой от повторного использования.

    Если уже ротированный или отозванный refresh-токен предъявлен повторно,
    отзывает всю сессию (`reason=rotation_reuse`) и выбрасывает `TokenReuseError`
    после фиксации отзыва в БД.

    Args:
        raw_refresh (str): Строковое представление refresh-токена.
        request (Request | None): Входящий HTTP-запрос для обновления IP/User-Agent.

    Returns:
        TokenPair: Новая пара токенов в рамках той же сессии `sid`.

    Raises:
        InvalidTokenError: Если токен некорректен, истёк или сессия не найдена.
        TokenReuseError: Если обнаружено повторное использование токена.
    """
    try:
        token = StatefulRefreshToken(raw_refresh)
    except TokenError as exc:
        raise InvalidTokenError("Invalid or expired refresh token.") from exc

    raw_sid = token.get("sid")
    raw_jti = token.get("jti")
    raw_ver = token.get("ver")
    raw_sub = token.get("sub")
    if not raw_sid or not raw_jti or raw_ver is None or not raw_sub:
        raise InvalidTokenError("Malformed refresh token claims.")

    try:
        sid = uuid.UUID(str(raw_sid))
    except ValueError as exc:
        raise InvalidTokenError("Invalid session identifier.") from exc

    jti = normalize_jti(raw_jti)
    now = timezone.now()
    reuse_detected = False
    token_pair: TokenPair | None = None

    with transaction.atomic():
        session = (
            UserSession.objects.select_for_update()
            .select_related("user")
            .filter(sid=sid)
            .first()
        )
        if session is None:
            raise InvalidTokenError("Session not found.")

        user = session.user
        token_portal = str(token.get("portal", PortalScope.API))
        expected_portal = resolve_request_portal(request)
        if expected_portal and expected_portal != PortalScope.API and session.portal != expected_portal:
            raise InvalidTokenError("Refresh token is not valid for this portal.")
        if token_portal != session.portal:
            raise InvalidTokenError("Refresh token portal mismatch.")

        if (
            str(user.pk) != str(raw_sub)
            or not user.is_active
            or int(raw_ver) != user.token_version
            or session.revoked_at is not None
            or RevokedToken.objects.filter(jti=jti).exists()
        ):
            _revoke_session_locked(session, RevocationReason.ROTATION_REUSE)
            reuse_detected = True
        else:
            RevokedToken.objects.bulk_create(
                [
                    RevokedToken(
                        jti=jti,
                        user=user,
                        token_type=TokenType.REFRESH,
                        sid=session.sid,
                        expires_at=_exp_to_utc_datetime(token["exp"]),
                        reason=RevocationReason.ROTATED,
                    )
                ],
                ignore_conflicts=True,
            )

            new_refresh = StatefulRefreshToken.for_user_session(
                user,
                session.sid,
                portal=session.portal,
            )
            new_access = new_refresh.access_token
            access_exp = _exp_to_utc_datetime(new_access["exp"])
            refresh_exp = _exp_to_utc_datetime(new_refresh["exp"])

            session.last_used_at = now
            session.current_access_jti = normalize_jti(new_access["jti"])
            session.current_access_expires_at = access_exp
            session.current_refresh_jti = normalize_jti(new_refresh["jti"])
            session.current_refresh_expires_at = refresh_exp
            if request is not None:
                session.user_agent = _extract_user_agent(request)
                session.ip = _extract_client_ip(request)
            session.save(
                update_fields=[
                    "last_used_at",
                    "current_access_jti",
                    "current_access_expires_at",
                    "current_refresh_jti",
                    "current_refresh_expires_at",
                    "user_agent",
                    "ip",
                ]
            )
            expires_in = max(0, int((access_exp - now).total_seconds()))
            token_pair = TokenPair(
                access=str(new_access),
                refresh=str(new_refresh),
                access_expires_at=access_exp,
                expires_in=expires_in,
                sid=session.sid,
            )

    if reuse_detected or token_pair is None:
        raise TokenReuseError("Refresh token reuse detected; session revoked.")

    return token_pair


def revoke_token(
    jti: str,
    token_type: str,
    expires_at: datetime,
    user: User | None,
    sid: uuid.UUID | str,
    reason: str,
) -> None:
    """
    Идемпотентно добавляет один JTI в таблицу denylist.

    Args:
        jti (str): Идентификатор токена (`jti`).
        token_type (str): Тип токена (`access` или `refresh`).
        expires_at (datetime): Время истечения срока действия токена в UTC.
        user (User | None): Пользователь, которому принадлежит токен.
        sid (uuid.UUID | str): Идентификатор сессии.
        reason (str): Причина отзыва из `RevocationReason`.
    """
    with transaction.atomic():
        RevokedToken.objects.bulk_create(
            [
                RevokedToken(
                    jti=normalize_jti(jti),
                    user=user,
                    token_type=token_type,
                    sid=uuid.UUID(str(sid)),
                    expires_at=expires_at,
                    reason=reason,
                )
            ],
            ignore_conflicts=True,
        )


def revoke_session(sid: uuid.UUID | str, reason: str, user: User | None = None) -> bool:
    """
    Отзывает конкретную сессию и вносит все её известные JTI в denylist.

    Args:
        sid (uuid.UUID | str): Идентификатор отзываемой сессии.
        reason (str): Причина отзыва из `RevocationReason`.
        user (User | None): Опциональный владелец сессии для проверки принадлежности.

    Returns:
        bool: True, если сессия найдена и отозвана, иначе False.
    """
    try:
        parsed_sid = uuid.UUID(str(sid))
    except ValueError:
        return False

    with transaction.atomic():
        qs = UserSession.objects.select_for_update().select_related("user").filter(sid=parsed_sid)
        if user is not None:
            qs = qs.filter(user=user)
        session = qs.first()
        if session is None:
            return False
        _revoke_session_locked(session, reason)
        return True


def revoke_all_for_user(
    user: User,
    reason: str,
    exclude_sid: uuid.UUID | str | None = None,
) -> None:
    """
    Отзывает все сессии пользователя.

    Если `exclude_sid` не указан, атомарно увеличивает `user.token_version`,
    мгновенно инвалидируя все ранее выданные токены одним UPDATE, и вносит
    активные JTI в denylist. Если передан `exclude_sid` (например, при смене
    пароля с сохранением текущей сессии), отзываются только остальные сессии.

    Args:
        user (User): Пользователь, сессии которого отзываются.
        reason (str): Причина отзыва из `RevocationReason`.
        exclude_sid (uuid.UUID | str | None): Идентификатор сессии-исключения.
    """
    now = timezone.now()
    parsed_exclude: uuid.UUID | None = None
    if exclude_sid is not None:
        parsed_exclude = uuid.UUID(str(exclude_sid))

    with transaction.atomic():
        if parsed_exclude is None:
            User.objects.filter(pk=user.pk).update(token_version=F("token_version") + 1)
            user.refresh_from_db(fields=["token_version"])

        sessions_qs = UserSession.objects.select_for_update().filter(
            user=user,
            revoked_at__isnull=True,
        )
        if parsed_exclude is not None:
            sessions_qs = sessions_qs.exclude(sid=parsed_exclude)

        sessions = list(sessions_qs)
        records: list[RevokedToken] = []
        for session in sessions:
            records.extend(_build_session_revocation_records(session, reason))

        if records:
            RevokedToken.objects.bulk_create(records, ignore_conflicts=True)

        if sessions:
            UserSession.objects.filter(pk__in=[s.pk for s in sessions]).update(revoked_at=now)


def logout_with_optional_refresh(
    raw_refresh: str | None,
    current_access_token: StatefulAccessToken | dict | None,
    user: User | None,
) -> None:
    """
    Идемпотентно завершает сессию по `raw_refresh` или по текущему access-токену.

    Не выбрасывает исключений, если токен уже истёк или был отозван ранее.

    Args:
        raw_refresh (str | None): Опциональный refresh-токен из тела запроса.
        current_access_token (StatefulAccessToken | dict | None): Текущий access-токен.
        user (User | None): Текущий аутентифицированный пользователь.
    """
    if raw_refresh:
        try:
            token = StatefulRefreshToken(raw_refresh)
            sid = token.get("sid")
            if sid:
                revoke_session(sid, RevocationReason.LOGOUT, user=user)
            return
        except TokenError:
            # Истёкший или некорректный refresh: пробуем завершить текущую сессию из access.
            pass

    if current_access_token is not None:
        sid = current_access_token.get("sid")
        if sid:
            revoke_session(sid, RevocationReason.LOGOUT, user=user)


def is_revoked(jti: str, sid: uuid.UUID | str, ver: int, user: User) -> bool:
    """
    Проверяет, отозван ли токен (по версии, статусу сессии или denylist JTI).

    Выполняет проверку версии в памяти и ровно один запрос к БД по `UserSession`
    с подзапросом `Exists(RevokedToken)`.

    Args:
        jti (str): Идентификатор токена (`jti`).
        sid (uuid.UUID | str): Идентификатор сессии (`sid`).
        ver (int): Версия токенов из claim `ver`.
        user (User): Экземпляр пользователя.

    Returns:
        bool: True, если токен или сессия отозваны, иначе False.
    """
    if int(ver) != user.token_version or not user.is_active:
        return True

    try:
        parsed_sid = uuid.UUID(str(sid))
    except ValueError:
        return True

    normalized_jti = normalize_jti(jti)
    row = (
        UserSession.objects.filter(sid=parsed_sid, user_id=user.pk)
        .annotate(jti_revoked=Exists(RevokedToken.objects.filter(jti=normalized_jti)))
        .values("revoked_at", "jti_revoked")
        .first()
    )
    if row is None:
        return True
    return row["revoked_at"] is not None or bool(row["jti_revoked"])


def change_password(
    user: User,
    old_password: str,
    new_password: str,
    current_sid: uuid.UUID | str | None,
) -> None:
    """
    Меняет пароль авторизованного пользователя.

    Сохраняет текущую сессию (`current_sid`) активной и отзывает все остальные
    активные сессии пользователя.

    Args:
        user (User): Текущий пользователь.
        old_password (str): Действующий пароль для подтверждения.
        new_password (str): Новый пароль.
        current_sid (uuid.UUID | str | None): Идентификатор текущей сессии.

    Raises:
        InvalidCredentialsError: Если текущий пароль указан неверно.
    """
    if not user.check_password(old_password):
        raise InvalidCredentialsError("Current password is incorrect.")

    validate_password(new_password, user=user)
    with transaction.atomic():
        user.set_password(new_password)
        user.save(update_fields=["password"])
        revoke_all_for_user(
            user,
            reason=RevocationReason.PASSWORD_CHANGE,
            exclude_sid=current_sid,
        )


# TODO: Добавить отправку и подтверждение кода/ссылки восстановления пароля через почту / СМС.
def confirm_password_reset(uidb64: str, token: str, new_password: str) -> None:
    """
    Подтверждает сброс пароля по токену и отзывает ВСЕ токены и сессии.

    Args:
        uidb64 (str): Base64-кодированный идентификатор пользователя.
        token (str): Одноразовый токен сброса пароля.
        new_password (str): Новый пароль пользователя.

    Raises:
        PasswordResetInvalidError: Если ссылка или токен недействительны.
    """
    try:
        uid = force_str(urlsafe_base64_decode(uidb64))
        user = User.objects.filter(pk=uid).first()
    except (TypeError, ValueError, OverflowError) as exc:
        raise PasswordResetInvalidError("Invalid password reset link.") from exc

    if user is None or not default_token_generator.check_token(user, token):
        raise PasswordResetInvalidError("Invalid or expired password reset token.")

    validate_password(new_password, user=user)
    with transaction.atomic():
        user.set_password(new_password)
        user.save(update_fields=["password"])
        revoke_all_for_user(user, reason=RevocationReason.PASSWORD_RESET)


def deactivate_account(user: User) -> None:
    """
    Деактивирует аккаунт пользователя и отзывает все выданные токены и сессии.

    Args:
        user (User): Пользователь, аккаунт которого деактивируется.
    """
    with transaction.atomic():
        User.objects.filter(pk=user.pk).update(is_active=False)
        user.is_active = False
        revoke_all_for_user(user, reason=RevocationReason.DEACTIVATE)


def restore_account(email: str, password: str) -> User:
    """
    Восстанавливает деактивированный аккаунт после проверки пароля.

    Инкрементирует `token_version` и отзывает все старые сессии, чтобы токены,
    выданные до деактивации, оставались недействительными.

    Args:
        email (str): Электронная почта восстанавливаемого аккаунта.
        password (str): Пароль пользователя в открытом виде.

    Returns:
        User: Восстановленный активный пользователь.

    Raises:
        InvalidCredentialsError: При неверном email или пароле.
    """
    normalized_email = email.strip().lower()
    user = User.objects.filter(email__iexact=normalized_email).first()
    if user is None:
        check_password(password, _DUMMY_ARGON2_HASH)
        raise InvalidCredentialsError("Invalid email or password.")

    if not user.check_password(password):
        raise InvalidCredentialsError("Invalid email or password.")

    with transaction.atomic():
        User.objects.filter(pk=user.pk).update(is_active=True)
        user.is_active = True
        revoke_all_for_user(user, reason=RevocationReason.RESTORE)

    return user


def cleanup_expired(batch_size: int = 1000) -> tuple[int, int]:
    """
    Удаляет истёкшие записи `RevokedToken` и `OutstandingToken` батчами.

    Удаление по первичному ключу небольшими порциями предотвращает длительные
    блокировки таблиц в PostgreSQL.

    Args:
        batch_size (int): Максимальное число записей, удаляемых за одну транзакцию.

    Returns:
        tuple[int, int]: Кортеж `(deleted_revoked, deleted_outstanding)`.
    """
    now = timezone.now()
    deleted_revoked = 0
    deleted_outstanding = 0

    while True:
        pks = list(
            RevokedToken.objects.filter(expires_at__lt=now)
            .values_list("pk", flat=True)[:batch_size]
        )
        if not pks:
            break
        count, _ = RevokedToken.objects.filter(pk__in=pks).delete()
        deleted_revoked += count

    while True:
        pks = list(
            OutstandingToken.objects.filter(expires_at__lt=now)
            .values_list("pk", flat=True)[:batch_size]
        )
        if not pks:
            break
        count, _ = OutstandingToken.objects.filter(pk__in=pks).delete()
        deleted_outstanding += count

    return deleted_revoked, deleted_outstanding
