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
	@echo "  test                    Запустить все тесты в контейнере (алиас backend-test)"
	@echo "  backend-test            Запустить тесты backend через pytest в контейнере"
	@echo "  backend-test-nomig      Запустить тесты backend без миграций (--no-migrations)"
	@echo "  backend-lint            Запустить линтер ruff для backend в контейнере"
	@echo "  backend-shell           Открыть интерактивную оболочку в контейнере backend"
	@echo "  frontend-build          Собрать Docker-образы frontend (crm и client)"
	@echo "  frontend-up             Пересобрать и запустить контейнеры crm и client"
	@echo "  frontend-logs           Выводить журналы контейнеров crm и client"
	@echo "  crm-dev                 Запустить Vite dev-сервер CRM в Docker (порт 5173)"
	@echo "  client-dev              Запустить Vite dev-сервер Client в Docker (порт 5174)"
	@echo "  clean                   Остановить контейнеры и удалить тома"
	@echo "  check_comment           Проверка на наличие валидных комментариев в Python коде"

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

.PHONY: crm-dev
crm-dev:
	docker run --rm -it -v "$(CURDIR)/frontend:/app" -w /app -p 5173:5173 node:22-alpine sh -c "npm install && npm run dev:crm -- --host 0.0.0.0"

.PHONY: client-dev
client-dev:
	docker run --rm -it -v "$(CURDIR)/frontend:/app" -w /app -p 5174:5174 node:22-alpine sh -c "npm install && npm run dev:client -- --host 0.0.0.0"

.PHONY: clean
clean:
	$(COMPOSE) down -v

.PHONY: check_comment
check_comment:
	python .agents/skills/project-map-builder/scripts/generate_project_map.py --root "E:\Projects\lang-school-platform\backend" --output-dir "E:\Projects\lang-school-platform\.tmp"

.PHONY: get_endpoints
get_endpoints:
	uv run python backend/scripts/export_endpoints.py "E:\Projects\lang-school-platform\backend" "E:\Projects\lang-school-platform\.tmp\endpoints.md"