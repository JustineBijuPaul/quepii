# Development

```bash
cp .env.development.example .env
docker compose up -d postgres redis
pnpm install
pnpm db:migrate
pnpm dev:api
pnpm dev:web
```

Local compose maps **Postgres → localhost:5434** and **Redis → localhost:6380** to avoid clashing with other local stacks.

Health: `GET http://localhost:3001/health`  
Ready: `GET http://localhost:3001/ready`

Synthetic seed: `pnpm db:seed` (refuses `NODE_ENV=production`).
