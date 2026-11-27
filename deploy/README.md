# intellO 阿里云部署说明

适用当前服务器：杭州地域、Debian 12、2 核 2 GB，公网 IP `114.215.179.33`；正式域名 `intello.cc`，2026-11-27 已完成备案及 HTTPS 切换，备案号为浙ICP备2026105249号-1。

此部署包使用独立 Node.js 服务和 SQLite 数据库。论坛、短信注册、评论及 `/admin` 与现有版本复用同一套业务逻辑。无需 npm install、前端编译、Cloudflare 账号或 D1 云数据库。正式切换后的主站为 `intello.cc`，`www.intello.cc` 自动跳转至主站。当前已启用 HTTPS，生产 `PUBLIC_ORIGIN` 为 `https://intello.cc`。旧域名及服务器 IP 跳转配置见 `nginx-legacy-redirect.conf` 和 `nginx-default-redirect.conf`。

## 1. 域名解析与端口

在域名 DNS 控制台添加 A 记录：主机记录 `@`，记录值 `114.215.179.33`。如果已有 @ 记录，修改现有记录，避免同时指向旧服务器。

在阿里云轻量服务器防火墙允许 TCP 80、443。SFTP / SSH 使用 22 端口。应用的 3000 端口只绑定 127.0.0.1，无需对公网开放。

## 2. 上传并安装

将 `intello-aliyun.tar.gz` 用 SFTP（例如 Windows 的 WinSCP）上传到服务器 `/root/`。在阿里云远程连接终端，以 root 执行：

```bash
mkdir -p /opt
tar -xzf /root/intello-aliyun.tar.gz -C /opt
cd /opt/intello
bash deploy/install-debian.sh
```

安装脚本会安装 Nginx、证书工具和专用 Node.js 24，建立独立的 intello 系统用户、网站服务和备份定时任务。专用 Node 不覆盖系统其他项目的 Node。下载的 Node 官方安装包会进行 SHA256 核对。首次 HTTP 页面暂时返回配置中状态，直到启用 HTTPS。

若服务器已存在 `/opt/intello` 并已上线，请使用下文“更新”，不要重复按首次安装解压覆盖正在运行的程序。

## 3. 填写短信配置

```bash
nano /etc/intello/intello.env
```

填入你的阿里云 AccessKey ID、AccessKey Secret：

```text
ALIYUN_ACCESS_KEY_ID=你的AccessKeyID
ALIYUN_ACCESS_KEY_SECRET=你的AccessKeySecret
```

其他默认配置已设置：

```text
PUBLIC_ORIGIN=https://intello.cc
IDENTITY_MODE=sms
SMS_PROVIDER=aliyun-pnvs
ALIYUN_PNVS_SIGN_NAME=恒创联众
ALIYUN_PNVS_TEMPLATE_CODE=100001
```

`IDENTITY_HASH_SECRET` 由安装脚本随机生成，请保留并随环境文件安全备份，后续更新不要修改。密钥文件归 root/intello 所有，只有 root 和网站系统用户能读取，不会被 Nginx 或应用作为网页文件提供。部署包不包含任何真实短信密钥。

Nano 编辑后按 Ctrl+O，回车保存，Ctrl+X 退出。正式服务器不使用本地测试验证码。RAM 账号需要 `dypns:SendSmsVerifyCode` 和 `dypns:CheckSmsVerifyCode` 权限。

## 4. 创建正式管理员

在同一个终端执行：

```bash
cd /opt/intello
runuser -u intello -- /usr/local/bin/intello-node --env-file=/etc/intello/intello.env scripts/server-admin.mjs --create
```

该命令初始化数据库及迁移，创建 `intello_admin`，并在终端显示新生成的首次密码。请保存，正式服务器不会使用聊天中曾出现的本地管理员密码。重复执行会拒绝覆盖既有账号。

如果需要把已注册的正式账号设为管理员：

```bash
runuser -u intello -- /usr/local/bin/intello-node --env-file=/etc/intello/intello.env scripts/server-admin.mjs --grant 你的用户名
```

## 5. 申请证书并启动

确认新域名备案及阿里云接入已通过、域名已解析到该服务器、80 端口已开放，再执行：

```bash
certbot certonly --webroot -w /var/www/intello-acme -d intello.cc -d www.intello.cc
```

根据提示填写证书客户端要求的信息、同意证书服务条款。Let’s Encrypt 已停止发送到期提醒邮件，本部署依靠服务器定时任务自动续期。申请成功后，将 `/etc/intello/intello.env` 中 `PUBLIC_ORIGIN` 改为 `https://intello.cc`。如仍启用临时的 `intello-domain-transition` 配置，应先禁用该站点链接以避免新域名重复匹配。然后执行：

```bash
cd /opt/intello
bash deploy/enable-https.sh
```

正常后访问：

- 网站：https://intello.cc
- 管理后台：https://intello.cc/admin

用你自己的手机号完成短信注册，再使用正式管理员账号审核一篇帖子，以验证短信服务、登录和内容管理。服务商返回受理不等于实际送达，需要完成这次真实联调。

## 6. 维护与备份

查看服务和日志：

```bash
systemctl status intello --no-pager
journalctl -u intello -n 50 --no-pager
```

修改密钥配置后重启：

```bash
systemctl restart intello
```

数据位置：`/var/lib/intello/intello.sqlite`。网站代码在 `/opt/intello`，环境配置在 `/etc/intello/intello.env`，更换代码不会自动删除数据库。

每天北京时间 03:30 左右执行一致性备份，位置 `/var/backups/intello`，保留最近 14 天。手动备份和检查定时任务：

```bash
systemctl start intello-backup
systemctl list-timers intello-backup.timer
```

这些备份在同一台机器，建议定期将数据库备份和环境配置另存至你控制的其他位置。不要复制运行中的单个 sqlite 文件作为备份，因为 WAL 数据可能尚未合并。

Certbot 自动续期后需让 Nginx 重新加载证书。安装脚本已提供续期钩子，可用 `certbot renew --dry-run` 验证续期流程。

## 本地数据与正式数据

本部署包默认创建全新的正式数据库，不包含本地数据库、真实密钥或测试账号。本地测试账号不会自动出现在正式网站。正式管理员密码在第 4 步重新生成。

如果必须保留现有本地用户和帖子，应先单独做数据库导出与迁移验证，再替换正式数据库；不要直接把 `.wrangler/state` 的文件当新数据库上传，也不要直接把整个源码目录连同密钥一起打包。

## 更新与恢复

更新前先 `systemctl start intello-backup` 并保存 `/etc/intello/intello.env`。将新版部署包上传到 `/root/`，停止服务后更换代码：

```bash
systemctl stop intello
tar -xzf /root/intello-aliyun.tar.gz -C /opt
systemctl start intello
systemctl status intello --no-pager
```

追加式迁移会在启动时应用，已执行的迁移不会重复执行。更新中若迁移报错，保留日志及备份；不要删除数据库重试。迁移后回退旧代码可能不兼容，应先在测试环境验证代码与数据配套恢复。

恢复备份必须停止服务，将旧数据库与其 `-wal`、`-shm` 配套文件一起移到单独留存目录，再放入选定的备份，恢复文件属主 intello:intello、权限 600，并使用匹配的数据迁移版本启动。不要在服务运行时覆盖数据库。
