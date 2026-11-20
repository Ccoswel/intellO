# intello.cc 域名准备记录

2026-11-20（北京时间）：intello.cc 和 www.intello.cc 的 A 记录均指向 114.215.179.33。

- 已在现有阿里云服务器绑定两个新域名，HTTP 反向代理至同一 intellO 应用；用户、帖子和数据库沿用现有数据。
- intello.cc 尚未备案，公网由阿里云返回 Non-compliance ICP Filing（HTTP 403）。这也导致 HTTP 验证方式的 HTTPS 证书申请失败，尚未签发新证书。
- 当前可用站点仍为 https://ccoswel.top，生产 PUBLIC_ORIGIN 保持此地址。尚未把旧域名重定向至新域名，以免影响现有访问。
- 已按要求移除网站页脚备案号展示。
- 新域名 HTTP 配置：/etc/nginx/sites-available/intello-domain-transition。
- 本次服务器配置及首页备份目录由 /root/intello-domain-last-backup 记录；环境配置备份仅在服务器 root 私有目录内，未纳入 Git。
- 仓库中的 nginx-http.conf、nginx-https.conf、intello.env.example、enable-https.sh 已使用目标域名 intello.cc；它们是正式切换准备配置，尚未覆盖当前可用站点。

备案通过后，申请 intello.cc 与 www.intello.cc 的 HTTPS 证书，将生产 PUBLIC_ORIGIN 改为 https://intello.cc，再启用新域名 HTTPS 代理和旧域名跳转。按新备案信息更新展示。证书自动续期仍使用现有 certbot.timer。

2026-11-20 补充检查：公网 DNS 查询中 intello.cc 的 A 记录为空，www.intello.cc 返回 NXDOMAIN；域名解析待恢复。服务器 IP 的 HTTP 默认站点已改为代理现有 intellO 应用，不再显示 Nginx 欢迎页。IP 入口仅用于查看已部署内容，正式账号操作仍使用 https://ccoswel.top。对应模板为 nginx-review-ip.conf，安装在 /etc/nginx/sites-available/default。
