#!/bin/bash
# Deploy script for Ubuntu VPS
# Run once as root (or sudo) to set up the server

set -euo pipefail

APP_DIR=/var/www/myapp
DB_NAME=myapp_db
DB_USER=myapp_user
DOMAIN=yourdomain.com

echo "=== 1. System update ==="
apt-get update && apt-get upgrade -y

echo "=== 2. Install Node.js 20 ==="
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt-get install -y nodejs

echo "=== 3. Install PostgreSQL ==="
apt-get install -y postgresql postgresql-contrib

echo "=== 4. Install Nginx & Certbot ==="
apt-get install -y nginx certbot python3-certbot-nginx

echo "=== 5. Install PM2 ==="
npm install -g pm2

echo "=== 6. Configure PostgreSQL ==="
sudo -u postgres psql <<SQL
  CREATE DATABASE ${DB_NAME};
  CREATE USER ${DB_USER} WITH ENCRYPTED PASSWORD '${DB_PASSWORD}';
  GRANT ALL PRIVILEGES ON DATABASE ${DB_NAME} TO ${DB_USER};
SQL

echo "=== 7. Deploy application ==="
mkdir -p ${APP_DIR}
cp -r backend ${APP_DIR}/
cp -r frontend ${APP_DIR}/

cd ${APP_DIR}/backend
cp .env.example .env
echo ">>> Edit ${APP_DIR}/backend/.env with your values, then press Enter"
read -r
npm install --omit=dev
npm run db:init

echo "=== 8. Configure Nginx ==="
cp nginx.conf /etc/nginx/sites-available/myapp
ln -sf /etc/nginx/sites-available/myapp /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx

echo "=== 9. SSL with Certbot ==="
certbot --nginx -d ${DOMAIN} -d www.${DOMAIN}

echo "=== 10. Start app with PM2 ==="
pm2 start src/server.js --name myapp --env production
pm2 startup systemd -u $(whoami) --hp $HOME
pm2 save

echo ""
echo "=== Deployment complete! ==="
echo "App: https://${DOMAIN}"
