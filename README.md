# lesfric

A personal life system: Reflect, Record and Reach. Currently built: identity and Reflect → Commit (backend).

## Running it

Needs Node 22.13+, pnpm 10 (`npm i -g pnpm@10`) and Docker or Podman.

```sh
pnpm install
pnpm db:up                                   # MongoDB (replica set) on localhost:27018
cp apps/api/.env.example apps/api/.env       # then set JWT_SECRET: openssl rand -base64 48
pnpm dev                                     # API on http://localhost:4000/api/v1
```

Checks: `pnpm typecheck`, `pnpm lint`.
