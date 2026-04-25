# syntax=docker/dockerfile:1.7

# ---------- Stage 1: Build ----------
FROM node:20-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci || npm install

COPY . .
RUN npm run build

# Dev-Dependencies entfernen
RUN npm prune --omit=dev


# ---------- Stage 2: Runtime ----------
FROM node:20-alpine AS runtime

WORKDIR /app

ENV NODE_ENV=production
# Cloud Run setzt PORT zur Laufzeit (Default 8080).
ENV PORT=8080

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/tsconfig.json ./tsconfig.json

USER node

EXPOSE 8080

# GEMINI_API_KEY MUSS zur Laufzeit gesetzt sein (Cloud Run Secret).
# Der Schlüssel bleibt serverseitig; Clients bekommen nur kurzlebige Tokens.
CMD ["node", "--import", "tsx/esm", "server.ts"]
