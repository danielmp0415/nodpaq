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

# Vite mete las VITE_* en el JS al compilar: por eso son argumentos de build y no variables de runtime.
# Ninguna es secreta: terminan en el JS público. La clave de Maps es la de navegador, restringida por dominio.
FROM base AS build
ARG VITE_API_URL
ARG VITE_GOOGLE_MAPS_API_KEY
# Los source maps no se publican (darían el código fuente): quedan en /mapas, fuera de lo que sirve nginx.
RUN npm run build && mkdir -p /app/mapas && mv dist/assets/*.map /app/mapas/

# Producción (docker-compose.prod.yml): archivos estáticos servidos por nginx sin root (usuario nginx, puerto 8080)
# Imagen oficial y no nginx-unprivileged: esa tarda semanas en traer las versiones con arreglos de seguridad.
FROM nginx:1.31.11-alpine AS prod
RUN sed -i 's,/run/nginx.pid,/tmp/nginx.pid,' /etc/nginx/nginx.conf && chown -R nginx:nginx /var/cache/nginx
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
COPY --from=build /app/mapas /mapas
USER nginx
EXPOSE 8080
