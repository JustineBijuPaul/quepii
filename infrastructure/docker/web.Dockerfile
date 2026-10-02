FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.26.2 --activate
WORKDIR /app

FROM base AS build
ARG NEXT_PUBLIC_API_URL=https://quepii.129.225.113.86.nip.io/api
ARG NEXT_PUBLIC_APK_DOWNLOAD_URL=https://quepii.129.225.113.86.nip.io/downloads/quepii.apk
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_APK_DOWNLOAD_URL=$NEXT_PUBLIC_APK_DOWNLOAD_URL
ENV NODE_ENV=production

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY apps/web/package.json apps/web/
COPY apps/mobile/package.json apps/mobile/
COPY apps/api/package.json apps/api/
COPY apps/worker/package.json apps/worker/
COPY packages ./packages
COPY apps/web ./apps/web

RUN pnpm install --frozen-lockfile --ignore-scripts --filter @quepii/web...
RUN pnpm --filter @quepii/types build \
 && pnpm --filter @quepii/crypto build \
 && pnpm --filter @quepii/shared build \
 && pnpm --filter @quepii/tokens build \
 && pnpm --filter @quepii/ui build \
 && pnpm --filter @quepii/api-client build \
 && pnpm --filter @quepii/web build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
RUN addgroup -S quepii && adduser -S quepii -G quepii
COPY --from=build /app/apps/web/public ./apps/web/public
COPY --from=build /app/apps/web/.next/standalone ./
COPY --from=build /app/apps/web/.next/static ./apps/web/.next/static
USER quepii
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
