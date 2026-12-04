#!/usr/bin/env bash
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo '请用 root 运行'; exit 1; }
cd /opt/intello
[[ -s /etc/letsencrypt/live/community.example.com/fullchain.pem && -s /etc/letsencrypt/live/community.example.com/privkey.pem ]] || { echo '请先申请 community.example.com 的 HTTPS 证书'; exit 1; }
systemctl restart intello
ready=false
for attempt in $(seq 1 20); do
    if curl --fail --silent --max-time 2 http://127.0.0.1:3000/healthz >/dev/null; then ready=true; break; fi
    sleep 1
done
[[ $ready == true ]] || { echo '网站未正常启动，请查看 journalctl -u intello -n 50'; exit 1; }
previous_config=$(mktemp)
cp /etc/nginx/sites-available/intello "$previous_config"
trap 'rm -f "$previous_config"' EXIT
install -m 644 deploy/nginx-https.conf /etc/nginx/sites-available/intello
if ! nginx -t; then cp "$previous_config" /etc/nginx/sites-available/intello; exit 1; fi
systemctl reload nginx
systemctl enable --now intello-backup.timer
echo 'intellO 已启动：https://community.example.com，管理后台：https://community.example.com/admin'
