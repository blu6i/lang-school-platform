"""Планировщик статусов учебных групп: старт в 06:00 и завершение по окончанию урока через LISTEN/NOTIFY."""

from __future__ import annotations

import logging
import os
import signal
import subprocess
import sys
import time
from datetime import UTC, datetime, timedelta

import psycopg

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [scheduler] %(levelname)s: %(message)s",
)
logger = logging.getLogger("scheduler")

_RUNNING = True
_NOTIFY_CHANNEL = "study_group_schedule_changed"
_NEXT_COMPLETION_SQL = """
SELECT MIN(g.last_end)
FROM (
    SELECT MAX(s.scheduled_end_at) AS last_end
    FROM study_groups sg
    JOIN schedules s ON s.group_id = sg.id AND s.status <> 'canceled'
    WHERE sg.lifecycle_status = 'active'
    GROUP BY sg.id
) g
"""


def _handle_stop(signum: int, _frame: object) -> None:
    """Корректно завершает цикл планировщика при получении сигнала остановки."""
    global _RUNNING
    logger.info("Получен сигнал %s, завершение работы планировщика.", signum)
    _RUNNING = False


def _run_manage(mode: str) -> None:
    """Запускает Django management-команду sync_study_groups в дочернем процессе."""
    cmd = ["uv", "run", "--no-sync", "python", "manage.py", "sync_study_groups", "--mode", mode]
    logger.info("Запуск: %s", " ".join(cmd))
    try:
        completed = subprocess.run(cmd, cwd="/app", check=False)
        if completed.returncode != 0:
            logger.error("Команда завершилась с кодом %s", completed.returncode)
    except Exception:
        logger.exception("Ошибка запуска команды sync_study_groups (mode=%s)", mode)


def _next_daily_06_00(now_utc: datetime) -> datetime:
    """Вычисляет следующее время 06:00 (UTC) от текущего момента."""
    target = now_utc.replace(hour=6, minute=0, second=0, microsecond=0)
    if target <= now_utc:
        target += timedelta(days=1)
    return target


def _fetch_next_complete_at(conn: psycopg.Connection) -> datetime | None:
    """Возвращает ближайшее время окончания последнего неотменённого урока активных групп."""
    with conn.cursor() as cur:
        cur.execute(_NEXT_COMPLETION_SQL)
        row = cur.fetchone()
    next_end = row[0] if row else None
    if next_end is None:
        return None
    if next_end.tzinfo is None:
        next_end = next_end.replace(tzinfo=UTC)
    return next_end + timedelta(seconds=1)


def main() -> int:
    """Основной событийный цикл планировщика с PostgreSQL LISTEN/NOTIFY."""
    signal.signal(signal.SIGTERM, _handle_stop)
    signal.signal(signal.SIGINT, _handle_stop)

    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "src.config.settings")
    database_url = os.environ.get("DATABASE_URL", "")
    logger.info(
        "Планировщик запущен. Старт групп в 06:00 UTC, завершение по точному окончанию урока (LISTEN/NOTIFY)."
    )

    # Нагоняем пропущенные переходы при старте контейнера
    _run_manage("start")
    _run_manage("complete")

    next_start_run = _next_daily_06_00(datetime.now(UTC))

    while _RUNNING:
        if not database_url:
            # Фоллбек на случай запуска без DATABASE_URL
            time.sleep(30.0)
            continue

        try:
            with psycopg.connect(database_url, autocommit=True) as conn:
                conn.execute(f"LISTEN {_NOTIFY_CHANNEL}")
                while _RUNNING:
                    now_utc = datetime.now(UTC)
                    if now_utc >= next_start_run:
                        _run_manage("start")
                        next_start_run = _next_daily_06_00(datetime.now(UTC))

                    next_complete_at = _fetch_next_complete_at(conn)
                    if next_complete_at is not None and now_utc >= next_complete_at:
                        _run_manage("complete")
                        continue

                    wake_at = next_start_run
                    if next_complete_at is not None and next_complete_at < wake_at:
                        wake_at = next_complete_at

                    # Ограничиваем таймаут 60с для быстрой реакции на SIGTERM,
                    # но просыпаемся ровно в wake_at или мгновенно по NOTIFY
                    wait_seconds = max(
                        1.0,
                        min(60.0, (wake_at - datetime.now(UTC)).total_seconds()),
                    )
                    for _notify in conn.notifies(timeout=wait_seconds):
                        logger.info("Получено уведомление об изменении расписания, пересчёт времени.")
                        break
        except Exception:
            logger.exception("Ошибка соединения планировщика с PostgreSQL, повтор через 10с.")
            time.sleep(10.0)

    return 0


if __name__ == "__main__":
    sys.exit(main())
