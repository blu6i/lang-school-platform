FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json* ./
COPY crm/package.json ./crm/
COPY client/package.json ./client/
COPY shared/package.json ./shared/

RUN npm ci --workspace=@lang-school/client --include-workspace-root

COPY shared ./shared
COPY client ./client

RUN npm run build --workspace=@lang-school/client

FROM nginx:1.27-alpine AS runner

COPY --from=builder /app/client/dist /usr/share/nginx/html
RUN printf 'server {\n\
    listen 80;\n\
    root /usr/share/nginx/html;\n\
    index index.html;\n\
    location /assets/ {\n\
        add_header Cache-Control "public, max-age=31536000, immutable";\n\
        try_files $uri =404;\n\
    }\n\
    location = /index.html {\n\
        add_header Cache-Control "no-store, no-cache, must-revalidate";\n\
    }\n\
    location / {\n\
        add_header Cache-Control "no-store, no-cache, must-revalidate";\n\
        try_files $uri $uri/ /index.html;\n\
    }\n\
}\n' > /etc/nginx/conf.d/default.conf

EXPOSE 80
