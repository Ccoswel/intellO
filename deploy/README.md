# 独立服务器部署

本说明适用于 Debian 12、Nginx、systemd 和 Node.js 24。部署包运行同一套论坛、短信注册和管理后台，数据使用 SQLite。部署前请落实实际运营主体所适用的备案、内容安全与数据管理要求。

1. 在项目目录运行 `npm run package:server`，将生成的归档传到服务器并解压到 `/opt/intello`。使用新服务器和独立数据库。
2. 将部署文件中的示例域名 `community.example.com` 和 `www.community.example.com` 替换为你的实际域名。如果只使用一个域名，从 Nginx 模板和证书申请命令中去掉 www 对应的地址及跳转。将选择的域名解析到服务器。
3. 在服务器运行 `sudo bash /opt/intello/deploy/install-debian.sh`，安装运行环境、HTTP 验证入口和服务单元。
4. 编辑 `/etc/intello/intello.env`，确认 `PUBLIC_ORIGIN` 为你的 HTTPS 主域名，填入专用阿里云 PNVS 密钥、签名和模板。生产环境使用 `IDENTITY_MODE=sms`。将配置文件留在服务器的受限目录。
5. 按实际域名申请证书，例如 `sudo certbot certonly --webroot -w /var/www/intello-acme -d community.example.com -d www.community.example.com`。保持证书名称和 Nginx 模板的证书路径一致。
6. 运行 `sudo bash /opt/intello/deploy/enable-https.sh`，再验证 HTTPS、主页、管理后台与短信注册。若系统使用 Certbot 定时任务，检查它已启用。

首次创建管理账号时，从 `/opt/intello` 运行以下命令。请在登录后修改脚本生成的初始密码。

```sh
sudo -u intello env DATABASE_PATH=/var/lib/intello/intello.sqlite /usr/local/bin/intello-node scripts/server-admin.mjs --create
```

数据文件位于 `/var/lib/intello/intello.sqlite`，备份目录为 `/var/backups/intello`。部署脚本启用 `intello-backup.timer`，运行 `systemctl list-timers intello-backup.timer` 可查看计划。更新代码前请执行一次备份，并验证备份可恢复。公开站点应按自身备案信息配置页脚。
