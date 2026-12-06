FROM ghcr.io/astral-sh/uv:0.9.18 AS uv
FROM node:24-bookworm-slim AS web
WORKDIR /web
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY app ./app
COPY components ./components
COPY lib ./lib
COPY public ./public
COPY next.config.ts postcss.config.mjs tsconfig.json ./
RUN npm run build

FROM python:3.11-slim
COPY --from=uv /uv /usr/local/bin/uv
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev
COPY --from=web /web/out ./out
COPY mochi ./mochi
COPY fixtures/friday-lab.json ./fixtures/friday-lab.json
RUN useradd --system mochi && mkdir /data && chown mochi /data
USER mochi
ENV MOCHI_DB=/data/mail.sqlite3
EXPOSE 8000
CMD ["/app/.venv/bin/uvicorn", "mochi.app:create_app", "--factory", "--host", "0.0.0.0", "--port", "8000"]
