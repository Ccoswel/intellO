# intellO

为下一个十年跳动。

## 当前阶段：手机号验证码注册、账号密码登录

使用本地用户名和密码注册、登录，不依赖第三方身份提供方。注册必须完成手机号验证码核验；现已接入阿里云「短信认证服务 PNVS」。本地运行可配置真实短信，未配置时可显式使用本机测试模式。当前生产站点已部署到阿里云 https://ccoswel.top；本地数据库与线上数据库独立。

- 注册：填写唯一用户名、昵称、手机号，获取并填写 6 位短信验证码，设置并确认密码，同意手机号处理说明后注册。服务端核验通过才会创建账号、绑定手机号、发放 280 m 币并登录；不支持绕过验证码注册。
- 登录：用户名不区分大小写，密码需要 8–128 个字符，支持选择 30 天内保持登录。
- 密码：PBKDF2-HMAC-SHA256，600,000 次迭代，每条记录独立随机盐；数据库不保存明文密码。
- 登录凭证：随机令牌使用 HttpOnly、SameSite=Lax Cookie，数据库只保存令牌摘要。HTTPS 下附带 Secure 属性。普通登录有效期 7 天，选择保持登录后为 30 天。
- 退出：服务端注销当前登录，旧 Cookie 随即失效。
- 修改密码：验证当前密码，修改后注销其他登录并为当前浏览器更换凭证。
- 登录管理：查看有效登录、退出指定登录、验证密码后退出所有登录。
- 账号设置：修改昵称和简介、上传或恢复头像、导出个人数据、验证用户名和密码后注销账号。

登录尝试带有次数限制。昵称、头像、帖子、评论、收藏、关注和 m 币按账号隔离。账号注销会删除相关社区数据。

## 社区与界面

- 固定顶部导航、纯白单栏界面、黑蓝文字标识、绿光眼睛机器人标签图标。
- Builder：Description（描述）、Chat、Result；Seller：Task、Construct 文本分享，并可选择最多 10 篇引用帖子，详情页在「03 · 引用的帖子」显示来源链接。
- 评论支持回复及继续回复，以同一评论串展示；被回复的用户与原评论对应关系保存在数据库中。
- 注册 +280 m 币，帖子首次审核通过 +20，每日签到 +10，支持给其他创作者打赏。服务端事务与数据库约束防止余额变负数。
- 六位测试用户提供示例内容和彩色头像。示例用户名不用于注册或登录，用户上传的头像优先显示。
- 评论、m 币、转发在悬停时分别使用蓝色、金色、绿色高亮；发布按钮为胶囊形。

## 源码位置

- `public/`：HTML、CSS、浏览器交互和头像素材。
- `server/auth.mjs`：密码哈希、登录凭证、过期检查和尝试次数限制。
- `server/api.mjs`：本地账号与社区接口，不读取第三方身份请求头。
- `server/seed.mjs`：示例用户和帖子。
- `app/`：页面及接口入口。
- `db/schema.ts`、`drizzle/`：数据库结构和追加式迁移。
- `tests/accounts.mjs`：账号、密码、登录隔离、收支和注销测试。
- `dist/`：构建产物，不能使用静态 HTTP 服务启动。

## 本地运行

Node.js >= 22.13：

```sh
npm ci
npm run build
```

首次使用空数据库时，按顺序执行以下迁移；已经执行过的迁移不要重复执行：

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_salty_kate_bishop.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_fluffy_wendell_rand.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_wandering_scorpion.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0003_preserve_comment_replies.sql
```

从已有版本升级，只执行尚未应用的迁移。本次工作环境中的迁移均已执行。

```sh
npm run dev -- --port 4173 --hostname 127.0.0.1
```

打开 `http://localhost:4173`，点击注册创建自己的本地账号。旧版 Seedy 自动登录已关闭。账号、密码哈希、登录记录与社区数据保存在当前项目 `.wrangler/state/` 下的本地数据库中，重启预览不会清除。

```sh
npm test
```

## 数据和后续接入

本地数据库与托管数据库独立，不会自动同步。旧版 `intello-community-v1` 浏览器数据原样保留，不会被新账号自动认领。旧第三方账号记录也不会根据用户名自动转换成本地密码账号。

头像在浏览器居中裁切、压缩后保存到账号；原图最大 10 MB，支持 JPG、PNG、WebP、GIF、AVIF。导出的账号数据不包含密码哈希或登录令牌。

上线时按下文配置真实短信服务，继续复用现有账号 ID、资料和社区数据。

## 手机核验与内容管理（本地已实现）

- 账号设置 → 手机核验：输入手机号、当前密码并同意核验说明，再获取 6 位验证码；5 分钟有效、最多尝试 5 次、60 秒内不能重发。另有账号、手机号及来源 IP 的发送限额。
- 未配置 `.dev.vars` 时，本地 `npm run dev` 使用测试模式，仅在 localhost / 127.0.0.1 / ::1 地址可用。配置真实短信后优先使用 `.dev.vars` 的 sms 模式。测试验证码只在本机响应中返回，页面明确显示「本地测试核验」。其他域名与正式构建不默认开启测试模式，生产环境不会承认测试核验记录。
- 数据库只保存号码的 HMAC 指纹、掩码、核验方式和时间；不保存完整号码。验证码只保存摘要，不写入日志。正式短信发送时完整号码会传给短信服务商。
- 完成核验后才能发布帖子和评论。新内容先进入审核，作者能看到自己的待审核 / 下架内容，其他用户只能看到公开内容。历史内容保持原样。
- 帖子可声明是否包含 AI 生成内容，评论也可勾选声明，审核员可以设置「疑似 / 确认 AI 生成」提示。当前内容以文本为主，这不等于已完成图片、音视频文件的元数据核验与标识处理。
- 每篇新帖子首次审核通过奖励 20 m 币，重复审核或下架后恢复不会重复奖励；旧帖子不会因恢复再次奖励。
- 帖子详情、评论和真实用户空间有举报入口。账号设置 → 内容与申诉，可查看审核原因、举报回复、申诉结果。
- 管理中心：待审核、已公开、已下架、举报、申诉、用户和操作记录。支持审核 / 下架 / 恢复、AI 标识、限制 / 恢复账号发布，以及回复举报和申诉。举报保存当时内容作为核查依据。回复结案与下架 / 恢复是两个明确操作。
- 账号受限后仍能登录、查看处理结果、申诉、管理密码和登录、导出与注销。举报 / 申诉记录在注销后解除账号关联，审核日志与内容证据仍保留；公开运营前应确定合法的保存期限和删除流程并写入隐私政策。

新增迁移（升级时只执行尚未执行的文件；本工作环境已应用）：

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0004_brainy_mauler.sql
```

本地管理员不通过注册接口授予。先注册自己的账号，再在项目目录运行：

```sh
npm run admin:local -- --grant 你的用户名
```

或 `npm run admin:local -- --create` 创建独立的本地 `intello_admin`，首次密码只显示一次。重新登录后，账号设置中显示「管理中心」。此脚本只操作当前项目的本地数据库，不能修改托管数据库。

## 其他可选短信通道：阿里云 SMS

同时保留阿里云 SMS 的 `SendSms` 适配器；若你购买的是短信认证套餐，请使用下文 PNVS 配置，不要选择此通道。

1. 在阿里云中国站开通「短信服务 SMS」，完成账户认证、短信资质审核，并申请审核通过的短信签名和验证码模板。注意这里使用 SMS 的 `SendSms`，不是 PNVS「短信认证服务」的 `SendSmsVerifyCode`，两者套餐与接口不同。
2. 模板变量使用 `code`，例如「验证码为 ${code}，5 分钟内有效。您正在进行账号手机号核验，请勿泄露。」实际以服务商审核通过内容为准。
3. 创建专用 RAM 身份，仅授予 `dysms:SendSms` 所需权限。凭证只配置到服务器密钥管理中，不填入网页、不提交 Git，也不要发送到聊天中。
4. 在正式服务器 / Worker 的运行时变量与密钥中配置下列项目。正式构建默认关闭本地验证码，缺少配置会返回服务未配置，而不会降级到假验证码。

```text
IDENTITY_MODE=sms
SMS_PROVIDER=aliyun
ALIYUN_ACCESS_KEY_ID=<RAM AccessKey ID>
ALIYUN_ACCESS_KEY_SECRET=<RAM AccessKey Secret，密钥>
ALIYUN_SMS_SIGN_NAME=<审核通过的签名>
ALIYUN_SMS_TEMPLATE_CODE=<审核通过的 SMS_模板编号>
IDENTITY_HASH_SECRET=<至少 32 字符的随机密钥，长期保管，不能随意轮换>
```

签名、模板和密钥均通过服务端绑定读取。将本地测试模式切换为 sms 后，用户必须重新完成真实短信核验；不会沿用测试结果。当前只支持中国大陆手机号。接口发码成功仅代表服务商受理，仍需关注控制台实际送达回执。尚未增加图形验证码，公开开放注册前应结合流量增加人机验证及服务商预算告警。

可选自有短信网关：`IDENTITY_MODE=sms`、`SMS_PROVIDER=gateway`、`SMS_GATEWAY_URL=https://...`、`SMS_GATEWAY_TOKEN` 和 `IDENTITY_HASH_SECRET`。服务端以 Bearer 认证 POST `{phone,code,requestId}`，网关成功时返回 `{accepted:true}`。网关必须由你控制，并负责对接实际短信服务。服务端不自动重试，以免计费请求重复发送。

短信验证码验证的是号码持有情况，不是姓名与身份证的一致性认证；如业务需要运营商三要素等核验，应另接对应服务。完整运营合规仍需要运营主体、公开隐私规则、审核人员与处置流程，不能仅凭上述功能视为完成。

参考：
- https://help.aliyun.com/zh/sms/getting-started/use-sms-api
- https://help.aliyun.com/zh/sms/developer-reference/api-dysmsapi-2017-05-25-sendsms
- https://help.aliyun.com/zh/sdk/product-overview/v3-request-structure-and-signature


## 当前选用：阿里云短信认证服务 PNVS

注册使用 `SendSmsVerifyCode` 让阿里云生成验证码，使用 `CheckSmsVerifyCode` 核验，仅 `Code=OK`、`Success=true` 且 `Model.VerifyResult=PASS` 才能创建账号。真实验证码不在页面、API 响应或日志中显示，也不会保存在本地数据库。

- 已选平台提供的签名「恒创联众」及登录 / 注册模板 `100001`，变量为 `code`、`min`。
- 自动生成 6 位数字验证码，5 分钟有效，发送间隔 60 秒，重复发送覆盖旧码。本地额外实施错误次数和发送次数限制。
- 注册前手机号只保存 HMAC 指纹与掩码。匿名注册凭证使用随机令牌，数据库只保存摘要，并绑定手机号、通道及有效期。账号创建、手机号绑定、凭证使用和欢迎奖励在同一事务中完成，不能重复注册或重复领取奖励。
- 登录只输入用户名和密码。历史账号可继续登录；历史测试核验不会被真实短信模式认可，旧用户可在账号设置完成手机核验。
- 注册与旧账号绑定手机号使用不同方案名称；默认分别为 `intello-register`、`intello-bind`。如配置自定义 `ALIYUN_PNVS_SCHEME_NAME`，发送和核验必须使用一致值。
- RAM 权限需要 `dypns:SendSmsVerifyCode`、`dypns:CheckSmsVerifyCode`，不是 SMS 的 `dysms:SendSms`。

本地真实短信配置放在项目根目录 `.dev.vars`，该文件已被 Git 忽略，不进入源码。配置结构如下，密钥应在本机填写，不在聊天中发送：

```text
IDENTITY_MODE="sms"
SMS_PROVIDER="aliyun-pnvs"
ALIYUN_ACCESS_KEY_ID="你的 AccessKey ID"
ALIYUN_ACCESS_KEY_SECRET="你的 AccessKey Secret"
ALIYUN_PNVS_SIGN_NAME="恒创联众"
ALIYUN_PNVS_TEMPLATE_CODE="100001"
IDENTITY_HASH_SECRET="至少32字符的长期随机密钥"
```

也可使用 `scripts/configure-pnvs.mjs`，通过不回显的标准输入传入一行 JSON：字段为 `accessKeyId`、`accessKeySecret`，可选 `signName`、`templateCode`。该脚本只写入本地密钥配置，不发送短信；已有手机号指纹密钥会保留，避免号码唯一性记录失效。禁止把密钥放进命令参数。更换凭证后重启本地服务。

正式部署时，在部署平台的服务端密钥管理中分别设置上述配置；本地文件不会自动同步或发布。首次真实收发须使用自己的手机号，控制台快速测试如要求授权号码，应先绑定测试号码；控制台开通状态、RAM 权限、套餐可用性和实际送达仍需联调确认。注册页面不会将验证码发送误报为已完成核验。

本次新增迁移 `drizzle/0005_supreme_oracle.sql`，包含匿名注册验证码凭证和核验通道字段。本工作环境已经应用；其他数据库升级时，在之前迁移之后执行一次。

参考：
- https://help.aliyun.com/zh/pnvs/developer-reference/api-dypnsapi-2017-05-25-sendsmsverifycode
- https://help.aliyun.com/zh/pnvs/developer-reference/api-dypnsapi-2017-05-25-checksmsverifycode


## 独立管理后台 `/admin`

访问 `http://localhost:4173/admin`。管理员也可从社区「账号设置 → 管理中心」进入。该页面使用独立的 HTML / CSS / JavaScript，不再以社区弹窗作为管理入口，仍与社区共享账号和登录凭证。

- 未登录显示管理员登录表单，登录使用用户名与密码；普通账号显示无权限。所有管理数据和操作继续由服务端校验管理员权限，隐藏入口不作为权限控制。
- 概览：真实账号数、帖子数、评论数、受限账号数、待审核数、待处理举报与申诉数，统计不包含静态示例帖子和示例用户。
- 内容：查看 Builder / Seller 完整内容、评论及其上下文；支持作者 / 内容搜索、帖子 / 评论筛选、分页、审核通过、下架、恢复及 AI 内容标识。
- 举报与申诉：状态筛选、查看举报时的内容记录、跳转相关内容或账号、回复处理结果并结案。处理回复不代替内容或账号状态操作。
- 用户：搜索用户名、昵称、用户编号和手机号掩码，显示注册时间、m 币余额、创作 / 评论数量、核验状态与账号状态。
- 用户详情：个人资料、手机号掩码、近期审核记录、有效登录和近期 m 币记录；可填写原因后限制或恢复发布。接口不返回密码摘要、登录令牌、完整手机号或短信密钥。
- 操作记录：展示管理员的审核、账号限制和举报申诉处理记录。
- 后台页面禁止搜索引擎索引，设置防嵌入及内容安全策略；页面刷新与浏览器前进 / 后退可保留当前列表位置和筛选。

独立后台已部署到 **https://ccoswel.top/admin**。阿里云 Debian 独立运行适配已提供，使用下文的独立服务器部署包；当前 Worker 构建不应当作普通 Linux Node.js 生产服务直接上传启动。


## 阿里云 Debian 独立运行版本

已增加 `server/node-server.mjs` 与原生 SQLite 数据适配，复用现有业务接口。`npm run test:server` 在 SQLite 上执行账号、短信注册、内容管理及 HTTP 部署测试。`npm run package:server` 输出 `outputs/intello-aliyun.tar.gz`，使用白名单打包，不包含本地真实密钥或数据库。部署说明见 `deploy/README.md`。

服务器包无需安装前端依赖或执行 Worker 构建，使用 Node.js 24、Nginx、systemd 和每日备份。当前已在阿里云服务器部署，维护和后续更新请参照 `deploy/DEPLOYED-ccoswel.top.md`。


## 已部署到阿里云

2026-11-19 已部署并完成真实短信、公网网站与后台验收。站点为 https://ccoswel.top，后台为 https://ccoswel.top/admin。交接记录见 `deploy/DEPLOYED-ccoswel.top.md`，包含服务、数据库、备份与证书维护位置，不含任何真实密钥或密码。本地预览与正式站点分别使用各自的数据库和管理员凭证。


2026-11-20：目标域名 `intello.cc` 已绑定服务器，尚待备案与 HTTPS 配置。当前访问仍使用 https://ccoswel.top；切换准备状态见 `deploy/DEPLOYED-intello.cc.md`。
