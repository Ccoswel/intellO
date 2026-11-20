#!/usr/bin/env bash
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo '请以 root 运行'; exit 1; }
cd /opt/intello
[[ -f server/node-server.mjs ]] || { echo '请先解压部署包到 /opt/intello'; exit 1; }
apt-get update
apt-get install -y nginx certbot curl ca-certificates xz-utils
bash deploy/install-node24.sh
if ! id intello >/dev/null 2>&1; then useradd --system --user-group --home-dir /var/lib/intello --shell /usr/sbin/nologin intello; fi
install -d -o intello -g intello -m 700 /var/lib/intello /var/backups/intello
install -d -o root -g intello -m 750 /etc/intello
install -d -m 755 /var/www/intello-acme
if [[ ! -f /etc/intello/intello.env ]]; then
    install -o root -g intello -m 640 deploy/intello.env.example /etc/intello/intello.env
    generated_secret=$(/usr/local/bin/intello-node -e 'process.stdout.write(require("node:crypto").randomBytes(48).toString("hex"))')
    sed -i "s/^IDENTITY_HASH_SECRET=$/IDENTITY_HASH_SECRET=$generated_secret/" /etc/intello/intello.env
fi
install -m 644 deploy/intello.service /etc/systemd/system/intello.service
install -m 644 deploy/intello-backup.service /etc/systemd/system/intello-backup.service
install -m 644 deploy/intello-backup.timer /etc/systemd/system/intello-backup.timer
if [[ ! -f /etc/nginx/sites-available/intello ]]; then install -m 644 deploy/nginx-http.conf /etc/nginx/sites-available/intello; fi
if [[ ! -e /etc/nginx/sites-enabled/intello ]]; then ln -s /etc/nginx/sites-available/intello /etc/nginx/sites-enabled/intello; fi
nginx -t
install -d -m 755 /etc/letsencrypt/renewal-hooks/deploy
printf '%s\n' '#!/bin/sh' 'systemctl reload nginx' > /etc/letsencrypt/renewal-hooks/deploy/intello-nginx
chmod 755 /etc/letsencrypt/renewal-hooks/deploy/intello-nginx
systemctl daemon-reload
systemctl enable intello.service
systemctl enable --now nginx
systemctl reload nginx
echo '基础环境已准备。请填写 /etc/intello/intello.env，再创建管理员并申请 HTTPS 证书。'
