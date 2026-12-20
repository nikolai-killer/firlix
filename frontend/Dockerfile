FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.29-alpine
COPY --from=build /app/dist /usr/share/nginx/html
RUN printf '%s\n' \
    'server {' \
    '    listen 80;' \
    '    server_name _;' \
    '    root /usr/share/nginx/html;' \
    '    index index.html;' \
    '    location = /config.js {' \
    '        add_header Cache-Control "no-store";' \
    '        try_files $uri =404;' \
    '    }' \
    '    location / {' \
    '        try_files $uri $uri/ /index.html;' \
    '    }' \
    '}' > /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["sh", "-c", "api_url_b64=$(printf '%s' \"${PUBLIC_API_URL:-}\" | base64 | tr -d '\\n'); printf 'window.__FIRLIX_CONFIG__ = { apiUrl: atob(\"%s\") };\\n' \"$api_url_b64\" > /usr/share/nginx/html/config.js; exec nginx -g 'daemon off;'"]
