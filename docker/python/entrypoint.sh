#!/bin/sh
set -e

echo "Applying database migrations..."
/app/.venv/bin/python manage.py migrate --noinput

if [ "${APP_ENV}" = "development" ] && [ "${DJANGO_RUNSERVER}" = "true" ]; then
  echo "Starting Django development server..."
  exec /app/.venv/bin/python manage.py runserver 0.0.0.0:8000
fi

echo "Collecting static files..."
/app/.venv/bin/python manage.py collectstatic --noinput

echo "Starting Gunicorn (Django sync WSGI)..."
exec /app/.venv/bin/gunicorn -c /app/gunicorn.conf.py src.config.wsgi:application
