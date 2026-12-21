FROM python:3.13-slim-bookworm

COPY --from=ghcr.io/astral-sh/uv:0.14.0 /uv /uvx /bin/

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_NO_CACHE=1 \
    PATH="/app/.venv/bin:${PATH}"

WORKDIR /app

COPY pyproject.toml uv.lock ./
COPY app ./app
COPY alembic.ini ./
COPY alembic ./alembic

RUN uv sync --frozen --no-dev --no-install-project \
    && groupadd --system --gid 10001 firlix \
    && useradd --system --uid 10001 --gid firlix -K SYS_UID_MAX=10001 --no-create-home firlix

USER 10001:10001

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
