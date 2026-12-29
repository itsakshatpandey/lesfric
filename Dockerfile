FROM docker.io/library/node:22-bookworm-slim AS base
RUN npm i -g pnpm@10.34.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/

FROM base AS build
RUN pnpm install --frozen-lockfile
COPY apps/api apps/api
COPY apps/web apps/web
COPY packages packages
RUN pnpm build

FROM base
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN pnpm install --prod --frozen-lockfile --filter @lesfric/api...
# Chromium prints Record's PDFs.
RUN apps/api/node_modules/.bin/playwright-core install --with-deps --no-shell chromium
# Reach asks Claude through the CLI, when REACH_AI_ENABLED is on.
RUN npm i -g @anthropic-ai/claude-code@2.1.358 && claude --version
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/web/dist apps/web/dist
ENV NODE_ENV=production RECORD_BROWSER_CHANNEL=chromium WEB_DIR=/app/apps/web/dist
WORKDIR /app/apps/api
CMD ["node", "dist/server.js"]
