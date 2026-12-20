#!/usr/bin/env bash
set -euo pipefail

EMAIL="${1:-admin@manqo.in}"

echo "Requesting Let's Encrypt certificate for manqo.in, www.manqo.in, admin.manqo.in, api.manqo.in..."
docker compose -f docker-compose.prod.yml --profile ssl run --rm certbot certonly \
  --webroot -w /var/www/certbot \
  --email "$EMAIL" \
  --agree-tos --no-eff-email \
  -d manqo.in -d www.manqo.in -d admin.manqo.in -d api.manqo.in

cp deploy/nginx/manqo.in.ssl.conf deploy/nginx/manqo.in.conf
docker compose -f docker-compose.prod.yml restart nginx
echo "HTTPS enabled for manqo.in, admin.manqo.in, and api.manqo.in."

