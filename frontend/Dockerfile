FROM node:22-alpine AS base
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY . .

# Desarrollo (docker-compose.yml): Vite con recarga en caliente
FROM base AS dev
EXPOSE 5173
# Al arrancar: instala dependencias nuevas y levanta Vite en modo dev
CMD ["sh", "-c", "npm install --ignore-scripts && npm run dev"]

# Vite mete las VITE_* en el JS al compilar: por eso son argumentos de build y no variables de runtime
FROM base AS build
ARG VITE_API_URL
ARG VITE_GOOGLE_MAPS_API_KEY
RUN npm run build

# Producción (docker-compose.prod.yml): archivos estáticos servidos por nginx
FROM nginx:1.27-alpine AS prod
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
