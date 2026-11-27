FROM node:22-alpine

WORKDIR /app

COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/

RUN npm install --workspace=@forgemini/shared --workspace=@forgemini/api --include-workspace-root=false || npm install

COPY packages/shared ./packages/shared
COPY apps/api ./apps/api

RUN npm run build --workspace=@forgemini/shared && npm run build --workspace=@forgemini/api

EXPOSE 4000

CMD ["node", "apps/api/dist/index.js"]
