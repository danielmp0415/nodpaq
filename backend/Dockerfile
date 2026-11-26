FROM node:22-alpine
# openssl es requerido por Prisma en Alpine
RUN apk add --no-cache openssl
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npx prisma generate
EXPOSE 3000
# Al arrancar: instala dependencias nuevas, regenera Prisma y levanta en modo dev
CMD ["sh", "-c", "npm install --ignore-scripts && npx prisma generate && npm run dev"]
