FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.26.2 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/worker/package.json apps/worker/
COPY packages/config/package.json packages/config/
RUN pnpm install --frozen-lockfile --filter @quepii/worker...

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/worker/node_modules ./apps/worker/node_modules
COPY --from=deps /app/packages ./packages
COPY apps/worker ./apps/worker
COPY packages/config ./packages/config
COPY tsconfig.base.json ./
RUN pnpm --filter @quepii/config build && pnpm --filter @quepii/worker build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S quepii && adduser -S quepii -G quepii
COPY --from=build /app/apps/worker/dist ./apps/worker/dist
COPY --from=build /app/apps/worker/package.json ./apps/worker/package.json
COPY --from=build /app/apps/worker/node_modules ./apps/worker/node_modules
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages ./packages
USER quepii
CMD ["node", "apps/worker/dist/main.js"]
