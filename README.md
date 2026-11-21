# Language School Platform

Платформа языковой школы: Backend API (Django Sync + uv), CRM (React + Vite), клиентский портал (React + Vite), PostgreSQL и Nginx.

## Структура проекта

- `backend/` — Python API (управление зависимостями через `uv`)
- `frontend/crm/` — CRM-система (React + TypeScript + Vite)
- `frontend/client/` — клиентский портал (React + TypeScript + Vite)
- `frontend/shared/` — общие типы и утилиты (npm workspaces)
- `sql/schema.sql` — начальная схема базы данных PostgreSQL
- `docker/` — Dockerfile и конфигурации сервисов (`python`, `frontend`, `nginx`, `postgres`)

## Быстрый старт (Docker)

1. Скопируйте переменные окружения:
   ```bash
   cp .env.example .env
   ```
2. Запустите сервисы:
   ```bash
   make build
   make up
   ```
3. Доступные адреса:
   - Client Portal: `http://localhost/`
   - CRM: `http://localhost/crm/`
   - Backend API Health: `http://localhost/api/health`
   - Django Admin: `http://localhost/admin/`

## Локальная разработка

- **Backend**:
  ```bash
  make backend-sync
  make backend-dev
  make backend-test
  ```
- **Frontend**:
  ```bash
  make frontend-install
  make crm-dev
  make client-dev
  ```
