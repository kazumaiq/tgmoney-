# Production image for the CYBER SYNDICATE API + Telegram bot.
# Build context: repository root  ->  docker build -f server/Dockerfile .
# If Docker Hub rate-limits you: --build-arg NODE_IMAGE=public.ecr.aws/docker/library/node:22-slim
ARG NODE_IMAGE=node:22-slim
FROM ${NODE_IMAGE}

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
COPY server/package.json server/package.json
COPY client/package.json client/package.json
RUN npm ci --workspace=server

COPY shared shared
COPY server server
WORKDIR /app/server
RUN npx prisma generate && npm run build

ENV NODE_ENV=production
ENV PORT=3001
EXPOSE 3001

# Sync schema, upsert seed data (idempotent), then start the API.
CMD ["sh", "-c", "npx prisma migrate deploy && npm run db:seed && node dist/index.js"]
