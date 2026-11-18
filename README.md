# intellO

为下一个十年跳动。

## 功能

- 固定顶部导航、纯白单栏界面、黑蓝文字标识及机器人标签图标。
- 登录和退出：使用托管平台提供的 ChatGPT 身份验证，首次验证后注册社区用户名、昵称和简介。社区不会收集或保存登录密码。
- 账号设置：编辑昵称与简介、上传和恢复头像、导出个人数据、输入用户名确认注销社区账号。
- Builder：Description、Chat、Result；Seller：Task、Construct 文本分享。
- 发帖、评论、关注、收藏、转发和 m 币收支均保存在服务端，关联当前账号。注册 +280 m 币，发帖 +20，每日签到 +10，支持给其他创作者打赏。
- 测试用户使用彩色本地头像，示例帖子和历史互动数明确用于展示。用户上传的头像优先显示。

## 源码位置

- `public/`：原来的 HTML、CSS、浏览器交互和头像素材。
- `server/api.mjs`：账号及社区接口，服务端鉴权、输入验证和收支事务。
- `server/seed.mjs`：示例内容，示例用户不能作为登录账号使用。
- `app/`：页面和接口入口，保留 Sites 登录集成。
- `db/schema.ts`、`drizzle/`：数据库结构和有版本的迁移。
- `tests/accounts.mjs`：真实 D1 本地运行环境中的账号隔离、交易和注销测试。
- `dist/`：构建产物，不能作为静态网站直接启动。

## 本地运行

使用 Node.js >= 22.13，先安装依赖：

```sh
npm ci
npm run build
```

首次运行、空数据库时应用初始迁移；后续只应用尚未执行的迁移文件，不要重放已执行迁移：

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_salty_kate_bishop.sql
```

启动：

```sh
npm run dev -- --port 4173 --hostname 127.0.0.1
```

打开 `http://localhost:4173`。本地登录使用 Sites 开发环境的测试身份 Seedy（`seedy@sites.test`）；线上由托管平台验证真实 ChatGPT 账号。测试身份和本地数据库不会自动上传到线上。

```sh
npm test
```

## 数据与访问

线上结构化数据使用 Sites 提供的 D1 数据库。已登录身份与社区账号分离，注册用户名具有唯一性，账号之间的收藏、关注、收支等数据由服务端隔离。余额由事务更新，数据库约束防止负数；签到按上海时间每日一次。

头像在浏览器中居中裁切、压缩后保存到账号资料；支持 JPG、PNG、WebP、GIF、AVIF，原图最大 10 MB。导出的资料不包含身份凭证。注销删除社区资料和关联内容，不删除 ChatGPT 账号。

旧版 `intello-community-v1` 本地体验数据保留在原浏览器键中，不会自动被新账号认领；密码、余额和身份也不会由旧浏览器数据导入。模型不会自动执行，m 币为社区虚拟积分。

保留现有托管访问权限；账号功能本身不会把站点改为公开。
