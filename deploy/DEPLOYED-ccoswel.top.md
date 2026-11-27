# intellO 上线交接记录

部署日期：2026-11-19（北京时间）。

2026-11-27 更新：正式网站已切换到 https://intello.cc，旧域名跳转新站；当前配置与备案信息以 `DEPLOYED-intello.cc.md` 为准。下方保留原始上线记录。

- 网站：https://ccoswel.top
- 后台：https://ccoswel.top/admin
- www.ccoswel.top 跳转主站。
- ICP：原展示浙ICP备2026010968号-1；2026-11-20 按要求移除页脚备案展示。
- 阿里云轻量服务器：杭州，Debian 12，114.215.179.33。
- 运行方式：Node.js 24 + SQLite + Nginx + systemd。应用只监听 127.0.0.1:3000。
- 程序：`/opt/intello`。
- 真实数据库：`/var/lib/intello/intello.sqlite`。
- 服务端私密配置：`/etc/intello/intello.env`，root:intello，权限 640。
- 管理员：intello_admin；首次密码在服务器 root 私有交接文件 `/root/intello-deploy-20261119/admin-bootstrap.txt`。本文件不记录密码。
- 短信使用独立 RAM 用户 `intello-sms-prod`，策略 `Intello-Sms-Verification-Only` 仅允许 `dypns:SendSmsVerifyCode`、`dypns:CheckSmsVerifyCode`，未启用控制台登录。生产 AccessKey 不在源码、部署包或本记录中。
- `intello.service` 已开机启用，异常退出自动重启。
- `intello-backup.timer` 每天北京时间 03:30 左右执行一致性备份，保留 14 天，目录 `/var/backups/intello`。首次手动备份已成功。
- 已签发包含主域名与 www 的新 HTTPS 证书；当前到期日 2027-02-17。`certbot.timer` 和 Nginx 续期重载钩子已启用，模拟续期与重载验证已通过。
- Let’s Encrypt 已停止到期提醒邮件，续期由服务器定时任务执行，不依赖邮件提醒。
- 原 Nginx 配置已留存 `/root/intello-deploy-20261119/nginx-before.tar.gz`；原指向 8080 的旧站点配置移至同目录 `myproject.conf.before`，没有删除旧站点数据。

已完成公网浏览器检查及真实短信验收：手机号注册、密码登录、普通账号后台拦截、待审核与公开可见性、审核、评论与回复、下架与恢复、奖励幂等。临时验收账号及其帖子、评论和手机号绑定已清理。正式数据库与本地测试数据库独立。

常用维护：

```sh
systemctl status intello --no-pager
journalctl -u intello -n 50 --no-pager
systemctl restart intello
systemctl start intello-backup
systemctl list-timers intello-backup.timer certbot.timer
```
