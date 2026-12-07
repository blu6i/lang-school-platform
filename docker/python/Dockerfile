FROM python:3.14-slim AS base

COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /bin/

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy

WORKDIR /app

# Install dependencies first for better layer caching
COPY backend/pyproject.toml backend/uv.lock* backend/.python-version ./
RUN uv sync --frozen --no-install-project --no-dev

# Copy application code
COPY backend/ ./
RUN uv sync --frozen --no-dev

# Copy container runtime configs outside /app so bind-mounting ./backend:/app in dev won't shadow them
COPY docker/python/gunicorn.conf.py /etc/gunicorn.conf.py
COPY docker/python/scheduler.py /etc/scheduler.py
COPY docker/python/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh

EXPOSE 8000

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
