COMPOSE = docker compose

.DEFAULT_GOAL := help

.PHONY: help
help:
	@echo "Доступные команды (Docker):"
	@echo "  up                      Запустить все сервисы в фоновом режиме"
	@echo "  dev                     Развернуть dev-среду (сборка, запуск, uv sync, migrate)"
	@echo "  down                    Остановить все сервисы"
	@echo "  build                   Собрать все Docker-образы"
	@echo "  restart                 Перезапустить все сервисы"
	@echo "  logs                    Выводить журналы всех сервисов"
	@echo "  ps                      Показать запущенные контейнеры"
	@echo "  backend-sync            Синхронизировать зависимости Python через uv в контейнере"
	@echo "  backend-migrate         Применить миграции Django в контейнере"
	@echo "  backend-makemigrations  Создать новые миграции Django в контейнере"
	@echo "  backend-cleanup         Удалить истёкшие токены из denylist в контейнере"
	@echo "  backend-test            Запустить тесты backend через pytest в контейнере"
	@echo "  backend-lint            Запустить линтер ruff для backend в контейнере"
	@echo "  backend-shell           Открыть интерактивную оболочку в контейнере backend"
	@echo "  clean                   Остановить контейнеры и удалить тома"
	@echo "  check_comment           Проверка на наличие валидных комментариев в Python коде"

.PHONY: up
up:
	$(COMPOSE) up -d

.PHONY: dev
dev:
	$(COMPOSE) up -d --build
	$(COMPOSE) exec backend uv sync
	$(COMPOSE) exec backend uv run python manage.py migrate

.PHONY: down
down:
	$(COMPOSE) down

.PHONY: build
build:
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

.PHONY: backend-migrate
backend-migrate:
	$(COMPOSE) exec backend uv run python manage.py migrate

.PHONY: backend-makemigrations
backend-makemigrations:
	$(COMPOSE) exec backend uv run python manage.py makemigrations

.PHONY: backend-cleanup
backend-cleanup:
	$(COMPOSE) exec backend uv run python manage.py cleanup_expired

.PHONY: backend-test
backend-test:
	$(COMPOSE) exec backend uv run pytest

.PHONY: backend-lint
backend-lint:
	$(COMPOSE) exec backend uv run ruff check src tests

.PHONY: backend-shell
backend-shell:
	$(COMPOSE) exec backend sh

.PHONY: clean
clean:
	$(COMPOSE) down -v

.PHONY: check_comment
check_comment:
	python .agents/skills/project-map-builder/scripts/generate_project_map.py --root "E:\Projects\lang-school-platform\backend" --output-dir "E:\Projects\lang-school-platform\.tmp"
