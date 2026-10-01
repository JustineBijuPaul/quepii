FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.26.2 --activate
WORKDIR /app

FROM base AS build
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/worker/package.json apps/worker/
COPY apps/web/package.json apps/web/
COPY apps/mobile/package.json apps/mobile/
COPY packages ./packages
COPY apps/api ./apps/api
COPY database ./database
# Install full workspace (needed for root TypeScript + pnpm linking)
RUN pnpm install --frozen-lockfile --ignore-scripts --filter @quepii/api...
RUN pnpm --filter @quepii/types build \
 && pnpm --filter @quepii/crypto build \
 && pnpm --filter @quepii/shared build \
 && pnpm --filter @quepii/config build \
 && pnpm --filter @quepii/validation build \
 && pnpm --filter @quepii/protocol build \
 && test -f packages/shared/dist/index.d.ts \
 && pnpm --filter @quepii/api build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S quepii && adduser -S quepii -G quepii \
 && apk add --no-cache wget
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /app/packages ./packages
COPY --from=build /app/database ./database
USER quepii
EXPOSE 3001
HEALTHCHECK CMD wget -qO- http://127.0.0.1:3001/health || exit 1
CMD ["node", "apps/api/dist/main.js"]
