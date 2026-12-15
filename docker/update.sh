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

echo "[2/6] Последовательная пересборка и запуск контейнеров..."
COMPOSE_PARALLEL_LIMIT=1 "${COMPOSE_CMD[@]}" up -d --build

echo "[3/6] Перезапуск Nginx для обновления IP-адресов контейнеров..."
"${COMPOSE_CMD[@]}" restart nginx

echo "[4/6] Применение миграций Django..."
"${COMPOSE_CMD[@]}" exec -T backend uv run python manage.py migrate --noinput

echo "[5/6] Очистка устаревших Docker-образов..."
docker image prune -f

echo "[6/6] Текущий статус сервисов:"
"${COMPOSE_CMD[@]}" ps
