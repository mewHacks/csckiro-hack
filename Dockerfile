FROM ghcr.io/astral-sh/uv:0.9.18 AS uv
FROM node:24-bookworm-slim AS web
WORKDIR /web
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY app ./app
COPY components ./components
COPY lib ./lib
COPY public ./public
COPY next.config.ts tsconfig.json ./
RUN npm run build

FROM python:3.11-slim
COPY --from=uv /uv /usr/local/bin/uv
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev
COPY --from=web /web/out ./out
COPY toolprint ./toolprint
COPY fixtures/friday-lab.json ./fixtures/friday-lab.json
RUN useradd --system toolprint && mkdir /data && chown toolprint /data
USER toolprint
ENV TOOLPRINT_DB=/data/mail.sqlite3
VOLUME ["/data"]
EXPOSE 8000
CMD ["/app/.venv/bin/uvicorn", "toolprint.app:create_app", "--factory", "--host", "0.0.0.0", "--port", "8000"]
