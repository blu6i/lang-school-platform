"""Лёгкий планировщик фоновых задач для синхронизации статусов учебных групп."""

from __future__ import annotations

import logging
import os
import signal
import subprocess
import sys
import time
from datetime import datetime, timedelta

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [scheduler] %(levelname)s: %(message)s",
)
logger = logging.getLogger("scheduler")

_RUNNING = True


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


def _next_daily_06_00(now: datetime) -> datetime:
    """Вычисляет следующее время 06:00 от текущего момента."""
    target = now.replace(hour=6, minute=0, second=0, microsecond=0)
    if target <= now:
        target += timedelta(days=1)
    return target


def main() -> int:
    """Основной цикл планировщика: старт групп в 06:00 и завершение каждые 15 минут."""
    signal.signal(signal.SIGTERM, _handle_stop)
    signal.signal(signal.SIGINT, _handle_stop)

    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "src.config.settings")
    logger.info("Планировщик запущен. Расписание: start в 06:00, complete каждые 15 минут.")

    # Нагоняем пропущенные переходы при старте контейнера
    _run_manage("start")
    _run_manage("complete")

    now = datetime.now()
    next_start_run = _next_daily_06_00(now)
    next_complete_run = now + timedelta(minutes=15)

    while _RUNNING:
        now = datetime.now()
        if now >= next_start_run:
            _run_manage("start")
            next_start_run = _next_daily_06_00(datetime.now())

        if now >= next_complete_run:
            _run_manage("complete")
            next_complete_run = datetime.now() + timedelta(minutes=15)

        sleep_until = min(next_start_run, next_complete_run)
        sleep_seconds = max(1.0, min(30.0, (sleep_until - datetime.now()).total_seconds()))
        time.sleep(sleep_seconds)

    return 0


if __name__ == "__main__":
    sys.exit(main())
