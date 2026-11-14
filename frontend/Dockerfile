FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
EXPOSE 5173
# Al arrancar: instala dependencias nuevas y levanta Vite en modo dev
CMD ["sh", "-c", "npm install && npm run dev"]
