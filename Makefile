COMPOSE = docker compose
COMPOSE_DEV = $(COMPOSE) -f docker-compose.yml -f docker-compose.dev.yml

.DEFAULT_GOAL := help

.PHONY: help
help:
	@echo "Доступные команды (Docker):"
	@echo "  init                    Создать .env из .env.example (если ещё не создан)"
	@echo "  up                      Запустить все сервисы в фоновом режиме"
	@echo "  dev                     Развернуть dev-среду (сборка, запуск, uv sync, migrate)"
	@echo "  down                    Остановить все сервисы"
	@echo "  build                   Собрать все Docker-образы"
	@echo "  restart                 Перезапустить все сервисы"
	@echo "  logs                    Выводить журналы всех сервисов"
	@echo "  ps                      Показать запущенные контейнеры"
	@echo "  migrate                 Применить миграции Django (алиас backend-migrate)"
	@echo "  backend-sync            Синхронизировать зависимости Python через uv в контейнере"
	@echo "  backend-migrate         Применить миграции Django в контейнере"
	@echo "  backend-makemigrations  Создать новые миграции Django в контейнере"
	@echo "  backend-cleanup         Удалить истёкшие токены из denylist в контейнере"
	@echo "  backend-sync-groups     Синхронизировать статусы учебных групп (cron-задача)"
	@echo "  test                    Запустить все тесты в контейнере (алиас backend-test)"
	@echo "  backend-test            Запустить тесты backend через pytest в контейнере"
	@echo "  backend-test-nomig      Запустить тесты backend без миграций (--no-migrations)"
	@echo "  backend-lint            Запустить линтер ruff для backend в контейнере"
	@echo "  backend-shell           Открыть интерактивную оболочку в контейнере backend"
	@echo "  frontend-build          Собрать Docker-образы frontend (crm и client)"
	@echo "  frontend-up             Пересобрать и запустить контейнеры crm и client"
	@echo "  frontend-logs           Выводить журналы контейнеров crm и client"
	@echo "  backend-map             Построить карту backend (.docs/backend/*.md) в контейнере backend"
	@echo "  backend-map-check       То же, но с ошибкой (exit 1), если есть невалидные docstrings"
	@echo "  check_comment           Алиас backend-map-check (проверка docstrings backend в Docker)"
	@echo "  get_endpoints           Экспортировать эндпоинты backend в .tmp/endpoints.md"
	@echo "  frontend-map            Построить карту фронтенда (.docs/frontend/*.md) через TypeScript AST в контейнере crm"
	@echo "  frontend-map-check      То же, но с ошибкой (exit 1), если есть невалидный обязательный JSDoc"
	@echo "  crm-dev                 Запустить Vite dev-сервер CRM в Docker (порт 5173)"
	@echo "  client-dev              Запустить Vite dev-сервер Client в Docker (порт 5174)"
	@echo "  clean                   Остановить контейнеры и удалить тома"

.env:
	@test -f .env || cp .env.example .env

.PHONY: init
init: .env
	@echo ".env готов (создан из .env.example, если отсутствовал)"

.PHONY: up
up: .env
	$(COMPOSE) up -d

.PHONY: dev
dev: .env
	$(COMPOSE_DEV) up -d --build
	$(COMPOSE_DEV) exec backend uv sync
	$(COMPOSE_DEV) exec backend uv run python manage.py migrate

.PHONY: down
down:
	$(COMPOSE) down

.PHONY: build
build: .env
	$(COMPOSE) build

.PHONY: restart
restart:
	$(COMPOSE) restart

.PHONY: logs
logs:
	$(COMPOSE) logs -f

.PHONY: ps
ps:
	$(COMPOSE) ps

.PHONY: backend-sync
backend-sync:
	$(COMPOSE) exec backend uv sync

.PHONY: migrate
migrate: backend-migrate

.PHONY: backend-migrate
backend-migrate:
	$(COMPOSE) exec backend uv run python manage.py migrate

.PHONY: backend-makemigrations
backend-makemigrations:
	$(COMPOSE) exec backend uv run python manage.py makemigrations

.PHONY: backend-cleanup
backend-cleanup:
	$(COMPOSE) exec backend uv run python manage.py cleanup_expired

.PHONY: backend-sync-groups
backend-sync-groups:
	$(COMPOSE) exec backend uv run python manage.py sync_study_groups

.PHONY: test
test: backend-test

.PHONY: backend-test
backend-test:
	$(COMPOSE) exec backend uv run pytest -v

.PHONY: backend-test-nomig
backend-test-nomig:
	$(COMPOSE) exec backend uv run pytest -v --no-migrations

.PHONY: backend-lint
backend-lint:
	$(COMPOSE) exec backend uv run ruff check src tests

.PHONY: backend-shell
backend-shell:
	$(COMPOSE) exec backend sh

.PHONY: frontend-build
frontend-build: .env
	$(COMPOSE) build crm client

.PHONY: frontend-up
frontend-up: .env
	$(COMPOSE) up -d --build crm client
	$(COMPOSE) restart nginx

.PHONY: frontend-logs
frontend-logs:
	$(COMPOSE) logs -f crm client

# Карта фронтенда: скрипт запускается в образе dev-сервиса crm (node + typescript из /app/node_modules);
# корень репозитория монтируется в /repo, чтобы скрипт скилла и каталог .docs были доступны в контейнере.
FRONTEND_MAP_RUN = $(COMPOSE_DEV) run --rm --no-deps -T -v "$(CURDIR):/repo" crm \
	node /repo/.agents/skills/frontend-map-builder/scripts/generate_frontend_map.mjs \
	--frontend-dir /app --output-dir /repo/.docs/frontend --display-prefix frontend

BACKEND_MAP_RUN = $(COMPOSE) run --rm --no-deps --entrypoint "" -T -v "$(CURDIR):/repo" backend \
	uv run python /repo/.agents/skills/project-map-builder/scripts/generate_project_map.py \
	--root /app --output-dir /repo/.docs/backend

.PHONY: backend-map
backend-map:
	$(BACKEND_MAP_RUN)

.PHONY: backend-map-check
backend-map-check:
	$(BACKEND_MAP_RUN) --strict

.PHONY: check_comment
check_comment: backend-map-check

.PHONY: frontend-map
frontend-map:
	$(FRONTEND_MAP_RUN)

.PHONY: frontend-map-check
frontend-map-check:
	$(FRONTEND_MAP_RUN) --strict

.PHONY: crm-dev
crm-dev:
	docker run --rm -it -v "$(CURDIR)/frontend:/app" -w /app -p 5173:5173 node:22-alpine sh -c "npm install && npm run dev:crm -- --host 0.0.0.0"

.PHONY: client-dev
client-dev:
	docker run --rm -it -v "$(CURDIR)/frontend:/app" -w /app -p 5174:5174 node:22-alpine sh -c "npm install && npm run dev:client -- --host 0.0.0.0"

.PHONY: clean
clean:
	$(COMPOSE) down -v

.PHONY: get_endpoints
get_endpoints:
	$(COMPOSE) run --rm --no-deps --entrypoint "" -T -v "$(CURDIR):/repo" backend \
		uv run python /repo/backend/scripts/export_endpoints.py /repo/backend /repo/.tmp/endpoints.md
