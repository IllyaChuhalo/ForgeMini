FROM node:22-alpine

WORKDIR /app

RUN npm install -g pnpm

COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/

RUN pnpm install --filter @forgemini/shared --filter @forgemini/api --frozen-lockfile

COPY packages/shared ./packages/shared
COPY apps/api ./apps/api

RUN pnpm --filter @forgemini/shared build && pnpm --filter @forgemini/api build

EXPOSE 4000

CMD ["node", "apps/api/dist/index.js"]
