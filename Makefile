COMPOSE = docker compose

.DEFAULT_GOAL := help

.PHONY: help
help:
	@echo "Доступные команды:"
	@echo "  up                      Запустить все сервисы в фоновом режиме"
	@echo "  down                    Остановить все сервисы"
	@echo "  build                   Собрать все Docker-образы"
	@echo "  restart                 Перезапустить все сервисы"
	@echo "  logs                    Выводить журналы всех сервисов"
	@echo "  ps                      Показать запущенные контейнеры"
	@echo "  backend-sync            Установить или синхронизировать зависимости Python через uv"
	@echo "  backend-dev             Запустить сервер разработки Django локально"
	@echo "  backend-migrate         Применить миграции Django"
	@echo "  backend-makemigrations  Создать новые миграции Django"
	@echo "  backend-test            Запустить тесты backend через pytest"
	@echo "  backend-lint            Запустить линтер ruff для backend"
	@echo "  frontend-install        Установить зависимости npm workspace"
	@echo "  frontend-build          Собрать все workspace frontend"
	@echo "  crm-dev                 Запустить сервер разработки Vite для CRM"
	@echo "  client-dev              Запустить сервер разработки Vite для клиентского портала"
	@echo "  clean                   Остановить контейнеры и удалить тома"

.PHONY: up
up:
	$(COMPOSE) up -d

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
	cd backend && uv sync

.PHONY: backend-dev
backend-dev:
	cd backend && uv run python manage.py runserver 0.0.0.0:8000

.PHONY: backend-migrate
backend-migrate:
	cd backend && uv run python manage.py migrate

.PHONY: backend-makemigrations
backend-makemigrations:
	cd backend && uv run python manage.py makemigrations

.PHONY: backend-test
backend-test:
	cd backend && uv run pytest

.PHONY: backend-lint
backend-lint:
	cd backend && uv run ruff check src tests

.PHONY: frontend-install
frontend-install:
	cd frontend && npm install

.PHONY: frontend-build
frontend-build:
	cd frontend && npm run build

.PHONY: crm-dev
crm-dev:
	cd frontend && npm run dev:crm

.PHONY: client-dev
client-dev:
	cd frontend && npm run dev:client

.PHONY: clean
clean:
	$(COMPOSE) down -v
