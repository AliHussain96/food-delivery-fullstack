# ======================================
# STAGE 1: BUILD APPLICATION
# ======================================

FROM node:24-bookworm-slim AS builder

WORKDIR /app

ENV MONGOMS_DISABLE_POSTINSTALL=1

COPY package.json package-lock.json ./

RUN npm ci

COPY . .

RUN npm run build

# ======================================
# STAGE 2: PRODUCTION APPLICATION
# ======================================

FROM node:24-bookworm-slim AS production

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5000

COPY package.json package-lock.json ./

RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder --chown=node:node /app/dist ./dist

USER node

EXPOSE 5000

CMD ["node", "dist/server.js"]