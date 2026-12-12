# RAMSport production container.
#
# Builds the Next.js server (standalone output) that serves the UI and the
# same-origin `/api/*` route handlers. Works on Hugging Face Docker Spaces and
# any container host.
#
# Required at runtime:
#   DATABASE_URL             PostgreSQL connection string (durable storage)
#   RAMSPORT_SESSION_SECRET  at least 32 random characters
# Optional:
#   RAMSPORT_PUBLIC_HOST     canonical host behind a rewriting proxy
#   RAMSPORT_DATA_DIR        filesystem fallback directory (default .ramsport-data)

FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:22-bookworm-slim AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_STANDALONE=1 \
    NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=7860 \
    HOSTNAME=0.0.0.0 \
    RAMSPORT_DATA_DIR=/data

# Hugging Face Spaces runs the container as UID 1000.
RUN groupadd --gid 1000 user \
  && useradd --uid 1000 --gid 1000 --create-home user \
  && mkdir -p /data \
  && chown user:user /data

COPY --from=builder --chown=user:user /app/.next/standalone ./
COPY --from=builder --chown=user:user /app/.next/static ./.next/static
COPY --from=builder --chown=user:user /app/public ./public

USER user
EXPOSE 7860
CMD ["node", "server.js"]
