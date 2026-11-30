FROM node:22-alpine AS base
# openssl es requerido por Prisma en Alpine
RUN apk add --no-cache openssl
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npx prisma generate

# Desarrollo (docker-compose.yml): código montado y recarga en caliente
FROM base AS dev
EXPOSE 3000
# Al arrancar: instala dependencias nuevas, regenera Prisma y levanta en modo dev
CMD ["sh", "-c", "npm install --ignore-scripts && npx prisma generate && npm run dev"]

FROM base AS build
RUN npm run build && npm prune --omit=dev

# Producción (docker-compose.prod.yml): solo JS compilado y dependencias de runtime
FROM node:22-alpine AS prod
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
# el volumen de fotos hereda este dueño al crearse
RUN mkdir -p uploads && chown node:node uploads
USER node
EXPOSE 3000
CMD ["node", "dist/index.js"]
