# 北深朗润官网

北深朗润中文官方网站源码。纯静态多页面站点（HTML + CSS + 原生 JS），零构建依赖，适合国内云服务器 + ICP 备案静态托管。

## 技术栈

- 纯 HTML5 + CSS3 + 原生 JavaScript
- **零依赖**：不引入任何前端框架、i18n 库、SSG/SSR 框架、构建器
- 单一简体中文版本（`lang="zh-CN"`），无多语言设施

## 目录结构

```
beishenlangrun/
├── index.html          # 首页
├── about.html          # 关于我们
├── products.html       # 业务产品
├── news.html           # 新闻动态
├── contact.html        # 联系我们
├── 404.html            # 自定义 404 页
├── assets/
│   ├── css/style.css   # 全站共享样式（响应式 + 可访问性）
│   ├── js/main.js      # 移动端导航等原生交互
│   └── img/            # Logo 及派生资源（favicon-16/32、apple-touch-icon、og-image 分享图）
├── robots.txt
├── sitemap.xml
├── screenshots/        # 375 / 768 / 1440 三档宽度预览截图
├── README.md
├── .gitignore
└── package.json        # 仅声明预览脚本，无运行时依赖
```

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

- **域名**：`langrunai.cn`（网站主地址 `https://www.langrunai.cn/`，canonical、sitemap、robots 均已使用）。DNS 需同时解析 `langrunai.cn` 与 `www.langrunai.cn`，并把裸域 301 跳转到 `www`。
- **目标服务器**：国内云服务器（广州或深圳，配置另行讨论）。
- **托管方式**：
  - nginx 直接 serve 静态文件；或
  - 对象存储（如腾讯云 COS / 阿里云 OSS）+ CDN。
- **ICP 备案**：部署前/后办理 ICP 备案，取得备案号后替换页脚 `【待填写】ICP备XXXXXXXX号` 占位。
- **公安备案**：取得公安备案号后替换页脚 `【待填写】公网安备XXXXXXXXXXXXX号` 占位。
- **HTTPS**：建议部署时配置（云厂商免费证书），为备案与 SEO 推荐。
- **自定义 404**：托管层需配置将 404 指向 `404.html`。

## 旧路径说明

本站从零搭建，从未存在 `/en`、`/vi` 多语言路径。若部署阶段需显式处理不存在的 `/en/*`、`/vi/*` 请求，由托管层（nginx / 对象存储）默认返回 `404.html` 即可。

## 内容占位

页面中所有 `【待填写】` 标记的内容均为占位，待业务方提供真实信息后替换。占位清单见交付文档 `delivery.md`。

## 工作分支与 PR

- 工作分支：`feature/requirement-3-20261130-0915`（从 `main` 新建）
- PR 目标分支：`main`（不直接推 main）
