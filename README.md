# 北深朗润官网

北深朗润中文官方网站源码：静态多页面站点（HTML + CSS + 原生 JS）+ **管理后台与数据库**（Node + Express + SQLite）。前台零构建，可变内容（讲师、新闻、视频、图片素材、AI 课程、应用案例）全部通过后台管理。

## 技术栈

- 前台：纯 HTML5 + CSS3 + 原生 JavaScript（零依赖、零构建），数据来自 `/api/public/site-data.js`（只含已上架内容）
- 后台服务：Node 22 + Express 5（CommonJS，单进程，监听 `127.0.0.1:3000`）
- 数据库：SQLite（`better-sqlite3`，单文件 `data/bslr.sqlite`，WAL + 外键约束，手写参数化 SQL）
- 上传：multer（diskStorage + UUID 文件名 + magic bytes 校验）
- 密码：Node 内置 `crypto.scrypt` 哈希存储
- 后台界面：`server/admin-ui/` 原生 HTML/JS/CSS 单页（hash 路由）
- 测试：`node --test` + supertest

## 目录结构

```
beishenlangrun/
├── index.html              # 首页（公司介绍、最新动态、产品服务、业务场景、合作模式、常见问题）
├── products.html           # 产品服务总览
├── training.html           # AI 人才培训
├── agents.html             # Agent 平台与部署
├── implementation.html     # AI 项目实施（FDE 七步法）
├── courses.html            # AI 课程列表      ── course.html?id=课程id      课程详情
├── team.html               # 专家及讲师团队    ── teacher.html?id=讲师id     讲师详情
├── cases.html              # 应用案例列表      ── case.html?id=案例id        案例详情
├── news.html               # 新闻动态（分类筛选 + 自动分页） ── news-detail.html?id=新闻id
├── about.html / contact.html / privacy.html / terms.html / 404.html
├── assets/
│   ├── css/style.css       # 全站共享样式（响应式 + 可访问性）
│   ├── js/main.js          # 导航、咨询表单、滚动渐显
│   ├── js/render.js        # 讲师 / 新闻 / 案例 / 课程的列表与详情渲染（读 BSLR_DATA）
│   ├── data/*.js           # 仅作为数据库种子来源（网站不再引用）
│   └── img/                # Logo、favicon、分享图及各栏目图片
├── server/
│   ├── index.js            # 启动入口：读配置 → migrate → listen
│   ├── app.js              # createApp({db, config}) 组装 express（测试也用它）
│   ├── config.js           # 环境变量配置（见 .env.example）
│   ├── db/                 # connection / migrate / seed
│   ├── migrations/         # SQL 迁移（001_init.sql，禁止修改已发布迁移）
│   ├── lib/                # errors / validate / blocks / password / session / audit / upload-check / media-usage
│   ├── modules/            # auth / crud / public / media / users / audit-logs / static
│   ├── admin-ui/           # 后台界面（登录页 + 单页应用）
│   ├── scripts/create-admin.js
│   └── test/               # node --test 测试
├── deploy/                 # nginx.conf.example、bslr.service.example
├── .env.example            # 环境变量示例（不含真实密码）
├── data/                   # 运行期生成（数据库 + 上传文件），已 .gitignore
└── package.json
```

## 后台与数据库

可变内容模块（都支持新增 / 编辑 / 上架 / 下架 / 排序 / 软删除，下架后网站立即不显示、数据保留可再上架）：

- **讲师团队**：姓名、头像、头衔、一句话介绍、亮点、简介段落、经历、首页推荐标记、排序
- **新闻**：标题、分类、封面、摘要、**图文穿插正文**（文字块 / 图片块可任意调序，图片可带说明；结构化块存储 + 前台 `esc()` 转义，天然防 XSS）、现场照片、发布日期、置顶
- **视频**：标题、封面、**mp4 上传**（≤50MB、H.264、前后端双重校验，不做外链）、简介、时长、排序；网站上用 HTML5 `<video>` 直接播放
- **图片素材库**：上传（≤5MB，jpg/png/webp，magic bytes 校验）、说明（alt）、查看引用；被引用的素材禁止删除
- **AI 课程**：名称、分类、封面、目标、介绍、适合人群、课程信息、大纲、学习成果、关联讲师/视频（有序）
- **应用案例**：编号、行业、标题、概览、配图、业务问题、应用方式、人员分工、交付成果、亮点、评估重点
- **后台账号**：admin / editor 两种角色、scrypt 哈希存储、会话 Cookie（HttpOnly + SameSite=Strict）、登录限流、操作日志、修改密码

后台入口：`/admin/`（未登录自动跳登录页）。所有后台接口要求登录，非 GET 请求必须带 `X-BSLR-Admin: 1` 头（防 CSRF）。

固定内容（公司介绍、产品、服务流程、联系方式、条款等）仍写在页面里，不经后台。

## 本地开发

```bash
npm install                # 安装依赖（express / better-sqlite3 / multer）
npm run migrate            # 建库（data/bslr.sqlite）
npm run seed               # 导入 assets/data/*.js 种子数据（讲师 13、课程 2、案例 6、新闻 2）
ADMIN_INIT_PASSWORD='<强密码>' npm run create-admin -- --username admin --role admin
npm start                  # http://127.0.0.1:3000/（前台 + /api + /admin 同时提供）
```

常用环境变量见 `.env.example`（`PORT`、`HOST`、`DB_PATH`、`UPLOAD_DIR`、`SESSION_TTL_HOURS`、`COOKIE_SECURE`、`TRUST_PROXY`、`SERVE_STATIC`）。

### 测试

```bash
npm test                   # node --test server/test/
npm ci && npm test         # 全量验证（应输出 # fail 0）
```

测试覆盖：迁移、鉴权（登录/限流/会话/CSRF）、五模块 CRUD、上下架可见性、种子数据、上传校验（类型/大小/magic bytes/路径穿越）、素材引用、图文正文渲染与 XSS 转义。

## 部署

部署形态（参考同类站点）：**Nginx 托管静态 + 反代 Node（`/api`、`/admin`）+ 上传文件独立目录**。示例文件：`deploy/nginx.conf.example`、`deploy/bslr.service.example`。

1. 服务器安装 Node 22 与 nginx；`git clone` 到 `/srv/bslr/app`，`npm ci --omit=dev`。
2. 创建数据目录 `/srv/bslr/data/uploads`，属主设为运行用户 `bslr`；写 `/srv/bslr/bslr.env`（`DB_PATH=/srv/bslr/data/bslr.sqlite`、`UPLOAD_DIR=/srv/bslr/data/uploads`、`COOKIE_SECURE=1`、`TRUST_PROXY=1`、`SERVE_STATIC=0`，权限 600）。
3. `npm run migrate && npm run seed`；`ADMIN_INIT_PASSWORD='<强密码>' npm run create-admin -- --username admin --role admin`（密码不写入任何文件）。
4. 复制 `deploy/bslr.service.example` → `/etc/systemd/system/bslr.service`，`systemctl enable --now bslr`。
5. 复制 `deploy/nginx.conf.example` 到站点配置，修改 `server_name` / 证书 / 路径；`client_max_body_size 55m`（视频 50MB + 表单余量）；`nginx -t && systemctl reload nginx`。
6. 验证：`curl -sI https://域名/` 为 200；`/api/health` 返回 `{"ok":true}`；`/server/app.js`、`/data/bslr.sqlite`、`/.git/config` 均 404；后台可登录。
7. 备份：每日 `sqlite3 bslr.sqlite ".backup bslr-$(date +%F).sqlite"` 并打包 uploads 目录。
8. 更新：`git pull && npm ci --omit=dev && npm run migrate && systemctl restart bslr`。

缓存策略：HTML `no-cache`；`/assets/` 一周；`/uploads/`（UUID 文件名）`immutable` 一年；`/api/public/site-data.js` 由 Node 设置 `no-store`，保证内容下架后立即生效。

## 视觉规范（品牌设计变量）

视觉取自公司 Logo（电光蓝 `#2F5BFF` → 紫罗兰 `#8B3DFF` → 粉紫 `#E3A8FF`）。颜色、字号、间距、圆角、阴影、玻璃拟态、动效时长全部定义在 `assets/css/style.css` 顶部 `:root`。

- 白字承载的按钮只用「蓝→紫」段渐变（对比度 ≥ 4.99:1）；粉紫仅用于线条和装饰。
- 动效只有轻微悬停和滚动渐显，开启「减少动画」时全部关闭；JS 不可用时内容直接可见。
- 不引入 Web Font、字体 CDN 或图标库，图标为内联 SVG。

## 构建说明

**零构建**：HTML/CSS/JS 直接作为静态产物托管。`npm run build` 为 no-op，仅作占位语义。

## 部署要求（域名 / 备案）

- **域名**：`langrunai.cn`（主地址 `https://www.langrunai.cn/`）。DNS 同时解析裸域与 www，裸域 301 跳转到 www。
- **ICP / 公安备案**：备案通过后替换页脚 `【待填写】` 占位。
- **HTTPS**：建议配置（云厂商免费证书）。
- **自定义 404**：托管层配置将 404 指向 `404.html`。

## 旧路径说明

本站从零搭建，从未存在 `/en`、`/vi` 多语言路径。不存在的 `/en/*`、`/vi/*` 请求由托管层返回 `404.html` 即可。

## 内容占位

目前仅页脚的 ICP 备案号、公安备案号为 `【待填写】` 占位，备案通过后替换。

## 工作分支与 PR

- 工作分支：`feature/requirement-5-20261202-0731`（从 `main` 新建）
- PR 目标分支：`main`（不直接推 main）
