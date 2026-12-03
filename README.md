# 北深朗润官网

北深朗润中文官方网站源码。纯静态多页面站点（HTML + CSS + 原生 JS），零构建依赖，适合国内云服务器 + ICP 备案静态托管。

## 技术栈

- 纯 HTML5 + CSS3 + 原生 JavaScript
- **零依赖**：不引入任何前端框架、i18n 库、SSG/SSR 框架、构建器
- 单一简体中文版本（`lang="zh-CN"`），无多语言设施

## 目录结构

```
beishenlangrun/
├── index.html              # 首页（公司介绍、最新动态、产品服务、业务场景、合作模式、常见问题）
├── products.html           # 产品服务总览（三位一体体系、产业 AI 能力、解决方案、合作方向）
├── training.html           # AI 人才培训
├── agents.html             # Agent 平台与部署
├── implementation.html     # AI 项目实施（FDE 七步法）
├── courses.html            # AI 课程列表      ── course.html?id=课程id      课程详情
├── team.html               # 专家及讲师团队    ── teacher.html?id=讲师id     讲师详情
├── cases.html              # 应用案例列表      ── case.html?id=案例id        案例详情
├── news.html               # 新闻动态（分类筛选 + 超过 6 条自动分页） ── news-detail.html?id=新闻id
├── about.html              # 关于我们
├── contact.html            # 联系我们 + 咨询表单（mailto，无后端）
├── privacy.html / terms.html  # 隐私政策 / 使用条款
├── 404.html                # 自定义 404 页
├── assets/
│   ├── css/style.css       # 全站共享样式（响应式 + 可访问性）
│   ├── js/main.js          # 导航、咨询表单、滚动渐显
│   ├── js/render.js        # 讲师 / 新闻 / 案例 / 课程的列表与详情渲染
│   ├── data/*.js           # 内容数据：team / news / cases / courses
│   └── img/                # Logo、favicon、分享图及各栏目图片（team/news/cases/courses/about）
├── robots.txt
├── sitemap.xml
├── screenshots/            # 预览截图
├── README.md
└── package.json            # 仅声明预览脚本，无运行时依赖
```

### 怎么增删讲师、新闻、案例、课程

内容都在 `assets/data/` 下的 4 个文件里，每个文件开头有字段说明：复制一个 `{ ... }` 条目、改 `id` 和内容、把图片放进 `assets/img/` 对应目录即可，页面会自动更新。
- 讲师团队默认显示 3 位，其余点「展开全部」查看；新闻超过 6 条自动分页，2 个以上分类时出现筛选。
- 以后接入后台时，只需让 `window.BSLR_DATA` 改由接口数据填充（字段保持一致），`render.js` 不用改。
- 课程视频、新闻视频暂只展示封面，待后台上线后再接入。

## 本地预览

源码即产物，无需构建。任选一种零安装方式预览：

### 方式一：Node（npx，推荐）

```bash
npx --yes http-server . -p 8080
```

或使用 package.json 脚本：

```bash
npm run preview
```

### 方式二：Python

```bash
python3 -m http.server 8080
```

然后在浏览器访问 `http://localhost:8080/` 预览首页，各页面通过导航访问。

## 视觉规范（品牌设计变量）

视觉取自公司 Logo（电光蓝 `#2F5BFF` → 紫罗兰 `#8B3DFF` → 粉紫 `#E3A8FF`）。颜色、字号、间距、圆角、阴影、玻璃拟态、动效时长全部定义在 `assets/css/style.css` 顶部 `:root`，页面样式只引用变量，不硬编码品牌色。

- 白字承载的按钮只用「蓝→紫」段渐变（对比度 ≥ 4.99:1）；粉紫仅用于线条和装饰。
- 动效只有轻微悬停和滚动渐显，开启「减少动画」时全部关闭；JS 不可用时内容直接可见。
- 不引入 Web Font、字体 CDN 或图标库，图标为内联 SVG。

## 构建说明

**零构建**：HTML/CSS/JS 直接作为静态产物托管，无需 `build` 步骤。

- 产物目录：仓库根目录本身（即所有 HTML/CSS/JS/资源文件）。
- `npm run build` 为 no-op（无操作），仅作占位语义。

## 部署要求

- **域名**：`longrunai.com.cn`（网站主地址 `https://www.longrunai.com.cn/`，canonical、sitemap、robots 均已使用）。DNS 需同时解析 `longrunai.com.cn` 与 `www.longrunai.com.cn`，并把裸域 301 跳转到 `www`。
- **目标服务器**：国内云服务器（广州或深圳，配置另行讨论）。
- **托管方式**：
  - nginx 直接 serve 静态文件；或
  - 对象存储（如腾讯云 COS / 阿里云 OSS）+ CDN。
- **ICP 备案**：页脚已使用 `粤ICP备2026134478号`。
- **公安备案**：取得公安备案号后再写入页脚。
- **HTTPS**：建议部署时配置（云厂商免费证书），为备案与 SEO 推荐。
- **自定义 404**：托管层需配置将 404 指向 `404.html`。
- **排除内部资料**：`content/` 是内容稿（含待确认备注），不是网页，部署时不要上传，或在 nginx 中对 `/content/` 返回 404。

## 旧路径说明

本站从零搭建，从未存在 `/en`、`/vi` 多语言路径。若部署阶段需显式处理不存在的 `/en/*`、`/vi/*` 请求，由托管层（nginx / 对象存储）默认返回 `404.html` 即可。

## 内容占位

页脚 ICP 备案号为 `粤ICP备2026134478号`。公安备案号尚未填写。

## 工作分支与 PR

- 工作分支：`feature/requirement-3-20261130-0915`（从 `main` 新建）
- PR 目标分支：`main`（不直接推 main）
