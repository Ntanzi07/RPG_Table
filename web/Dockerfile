# Build multi-stage: Node só para compilar; a imagem final é nginx + arquivos estáticos.

# ---- estágio 1: build do React ----
FROM node:24-alpine AS build
WORKDIR /app
# Dependências primeiro (cache do Docker enquanto package*.json não mudar).
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# ---- estágio 2: servir ----
FROM nginx:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
