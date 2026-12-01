# syntax=docker/dockerfile:1
# Multi-stage build: dependencies and build tools never reach the runtime image.
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# No secrets at build time; every value is injected at runtime from the secret manager.
RUN NODE_ENV=production npx next build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN groupadd --system slss && useradd --system --gid slss --home /app slss \
 && mkdir -p /data/evidence && chown slss:slss /data/evidence && chmod 700 /data/evidence
COPY --from=build --chown=slss:slss /app/.next/standalone ./
COPY --from=build --chown=slss:slss /app/.next/static ./.next/static
COPY --from=build --chown=slss:slss /app/public ./public
# Migrations are NOT run by this image. The deploy pipeline runs `npm run db:migrate` from the
# repository with the owner connection (DATABASE_MIGRATION_URL) before rolling out a new version.
USER slss
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
