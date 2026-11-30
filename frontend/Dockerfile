# syntax=docker/dockerfile:1
# FRONTEND de la carta digital: nginx sin privilegios (usuario 101, puerto 8080) sirviendo solo archivos estaticos.
# Dos variantes (mismo contenido, distinta red):
#   aws   -> solo estaticos; el balanceador (ALB) envia /api/* y /uploads/* directo al Auto Scaling Group del backend.
#   local -> ademas reenvia /api y /uploads al servicio "backend" de docker compose (dev, QA, CI y EC2 unica).

# Etapa de compilacion: la interfaz React se construye con Vite (npm ci usa package-lock.json: versiones fijas).
FROM node:24-alpine AS compilar
WORKDIR /web
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.js ./
COPY src ./src
COPY public ./public
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.30-alpine AS aws
USER root
# Parches del sistema al construir (Trivy en el pipeline bloquea CVE HIGH/CRITICAL con arreglo disponible): la imagen
# queda al dia aunque la base en cache sea antigua. Procedimiento de parcheo: reconstruir y redesplegar (actualizar.sh).
# Los modulos nginx-module-* (no usados) quedan fijados a la version vieja de nginx y bloquean su actualizacion: se quitan
# y luego se sube nginx a la version corregida que publica Alpine. Debe ir ANTES de copiar la interfaz: actualizar el paquete
# nginx reemplaza /usr/share/nginx/html/index.html.
RUN apk del nginx-module-geoip nginx-module-image-filter nginx-module-njs nginx-module-xslt \
 && apk upgrade --no-cache \
 && apk add --no-cache --upgrade nginx
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY nginx/cabeceras.inc /etc/nginx/cabeceras.inc
COPY --from=compilar /web/dist /usr/share/nginx/html
RUN mkdir -p /etc/nginx/extra && chmod -R a+rX,go-w /usr/share/nginx/html /etc/nginx
USER 101
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/salud || exit 1

FROM aws AS local
COPY nginx/api-local.conf /etc/nginx/extra/api-local.conf
