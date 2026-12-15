#!/usr/bin/env bash
# Скрипт актуализации кода с Git и безопасного обновления prod-контейнеров на сервере.
set -euo pipefail

# Переходим в корень репозитория (на уровень выше папки docker/).
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_DIR"

BRANCH="${1:-master}"
COMPOSE_CMD=(docker compose -f docker-compose.yml -f docker-compose.prod.yml)

echo "[1/5] Обновление кода из Git (ветка: $BRANCH)..."
git fetch origin "$BRANCH"
git pull --ff-only origin "$BRANCH"

echo "[2/5] Последовательная пересборка и запуск контейнеров..."
COMPOSE_PARALLEL_LIMIT=1 "${COMPOSE_CMD[@]}" up -d --build

echo "[3/5] Применение миграций Django..."
"${COMPOSE_CMD[@]}" exec -T backend uv run python manage.py migrate --noinput

echo "[4/5] Очистка устаревших Docker-образов..."
docker image prune -f

echo "[5/5] Текущий статус сервисов:"
"${COMPOSE_CMD[@]}" ps
