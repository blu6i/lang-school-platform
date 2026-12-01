# Language School Platform

Платформа языковой школы: Backend API (Django + DRF + uv), CRM (React + TypeScript + Vite), клиентский портал (React + TypeScript + Vite), PostgreSQL и Nginx.

## Структура проекта

- `backend/` — Python API (управление зависимостями через `uv`)
- `frontend/crm/` — CRM-система (React + TypeScript + Vite)
- `frontend/client/` — клиентский портал (React + TypeScript + Vite)
- `frontend/shared/` — общие UI-компоненты, API-клиент, типы и утилиты (npm workspaces)
- `sql/schema.sql` — начальная схема базы данных PostgreSQL
- `docker/` — Dockerfile и конфигурации сервисов (`python`, `frontend`, `nginx`, `postgres`)

## Быстрый старт (Docker)

1. Инициализируйте переменные окружения (создаст `.env` из `.env.example`, если файла ещё нет):
   ```bash
   make init
   ```
2. Соберите и запустите контейнеры (PostgreSQL, Backend, Frontend `crm` и `client`, Nginx):
   ```bash
   make build
   make up
   ```
   > Для dev-режима с горячей перезагрузкой и автоматическим `uv sync` + `migrate` можно использовать `make dev`.
   > Если нужно пересобрать и поднять только frontend (`crm` и `client`) с перезапуском Nginx — выполните `make frontend-up`.
3. Примените миграции базы данных Django:
   ```bash
   make migrate
   ```
4. Доступные адреса:
   - Client Portal: `http://localhost/`
   - CRM: `http://localhost/crm/`
   - Backend API Health: `http://localhost/api/health`
   - OpenAPI / Swagger UI: `http://localhost/api/docs/`
   - Django Admin: `http://localhost/admin/`

## Разработка и проверки в Docker

- **Backend**:
  - `make backend-sync` — синхронизировать зависимости Python (`uv sync`)
  - `make backend-makemigrations` — создать новые миграции
  - `make migrate` / `make backend-migrate` — применить миграции
  - `make test` (`make backend-test`) — запустить все тесты (`pytest`)
  - `make backend-lint` — проверить код линтером (`ruff`)
- **Frontend**:
  - `make frontend-up` — пересобрать и перезапустить контейнеры `crm` и `client`
  - `make crm-dev` — запустить Vite dev-сервер CRM (порт `5173`)
  - `make client-dev` — запустить Vite dev-сервер Client (порт `5174`)
- **Прочее**:
  - `make logs` — просмотр логов всех сервисов
  - `make down` / `make clean` — остановить сервисы (с удалением томов в `clean`)
