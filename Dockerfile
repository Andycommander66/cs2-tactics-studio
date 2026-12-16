# Stage 1: Build CS2 Tactical Studio (React + Vite + TypeScript) and sync to MkDocs docs/
FROM node:20-slim AS frontend-builder
WORKDIR /build

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json vite.config.ts index.html ./
COPY public ./public
COPY src ./src
COPY tools/sync-mkdocs.mjs ./tools/sync-mkdocs.mjs
COPY server/notes-sync-server.mjs ./server/notes-sync-server.mjs
COPY mkdocs-material/data ./mkdocs-material/data

RUN npm run build && npm run sync:mkdocs

# Stage 2: Production runtime (MkDocs Material 9.6.8 + Node Sync Server + Nginx)
FROM python:3.12-slim AS runtime

RUN apt-get update \
  && apt-get install -y --no-install-recommends nginx curl ca-certificates \
  && rm -rf /var/lib/apt/lists/* /etc/nginx/sites-enabled/default

# Copy Node 20 binary cleanly from builder stage (zero-package.json runtime dependencies)
COPY --from=frontend-builder /usr/local/bin/node /usr/local/bin/node

RUN pip install --no-cache-dir \
  mkdocs==1.6.1 \
  mkdocs-material==9.6.8 \
  pymdown-extensions==10.21.3

WORKDIR /app
COPY --from=frontend-builder /build/mkdocs-material/data /app/mkdocs-material/data
COPY --from=frontend-builder /build/mkdocs-material/data /app/seed/mkdocs-data
COPY server/notes-sync-server.mjs /app/server/notes-sync-server.mjs
COPY tools/sync-mkdocs.mjs /app/tools/sync-mkdocs.mjs
COPY deploy/nginx.conf /etc/nginx/conf.d/cs2-tactics.conf
COPY deploy/entrypoint.sh /entrypoint.sh

RUN sed -i 's/\r$//' /entrypoint.sh && chmod +x /entrypoint.sh

ENV PORT=3001 \
    HOST=127.0.0.1 \
    NOTES_SYNC_TOKEN=""

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://127.0.0.1/api/notes/health >/dev/null && curl -fsS http://127.0.0.1/ >/dev/null || exit 1

ENTRYPOINT ["/entrypoint.sh"]
