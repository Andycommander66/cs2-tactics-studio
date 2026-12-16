# Material for MkDocs 9.6.8 集成指南

本工具编译后的 `dist/` 为**纯静态资源（HTML/JS/CSS/地图 PNG/WASM）**，使用相对路径 `./`，可直接部署到 MkDocs 文档站点的任意子路径下，无需额外后端服务。

---

## 一、部署静态产物到 MkDocs 仓库

1. 在项目根目录执行打包：
   ```bash
   npm run build
   ```
2. 将 `dist/` 全部内容复制到 MkDocs 仓库的：
   ```text
   docs/apps/cs2-tactics/
   ```
3. 将集成脚本与样式复制到 MkDocs 仓库：
   - `mkdocs-integration/js/cs2-tactics-embed.js` → `docs/javascripts/cs2-tactics-embed.js`
   - `mkdocs-integration/css/cs2-tactics-embed.css` → `docs/stylesheets/cs2-tactics-embed.css`
   - `mkdocs-integration/overrides/tactics.html` → `overrides/tactics.html`（若 `mkdocs.yml` 配置了 `custom_dir: overrides`）

4. 在 `mkdocs.yml` 中注册：
   ```yaml
   theme:
     name: material
     custom_dir: overrides
     features:
       - navigation.instant

   extra_css:
     - stylesheets/cs2-tactics-embed.css

   extra_javascript:
     - javascripts/cs2-tactics-embed.js
   ```

---

## 二、两种嵌入用法

### 1. 独立全视口战术工作台（隐藏侧边栏与页脚，无双滚动条）

新建 `docs/tactics.md`：

```markdown
---
template: tactics.html
tactics_app_url: /apps/cs2-tactics/index.html
tactics_mode: replay
---
```

### 2. 在任意攻略文章中内嵌指定战术或 Demo 回合

脚本已监听 Material 9.6.8 的 `document$.subscribe(...)`，完全兼容无刷新路由（`navigation.instant`），并会自动通过 `MutationObserver` + `postMessage` 实时同步 `default` / `slate` 明暗主题。

在任意 Markdown 文章内直接写入：

```html
<!-- 嵌入内置或自定义战术动画，并定位到 7.5 秒 -->
<div class="cs2-tactics-embed"
     data-mode="strat"
     data-src="/assets/strats/mirage-a-exec.strat.json"
     data-style="vector"
     data-t="7.5"
     data-height="640px"></div>
```

或嵌入一场比赛复盘的特定回合：

```html
<!-- 嵌入离线压缩的 .cstec.json.gz 复盘，并直接跳转到第 3 回合 -->
<div class="cs2-tactics-embed"
     data-mode="replay"
     data-src="/assets/demos/dust2-match.cstec.json.gz"
     data-round="3"
     data-height="640px"></div>
```

---

## 三、将真实 `.dem` 转为适合静态站点的轻量复盘

使用仓库内置 CLI 脚本，可将 100MB+ 的原生 `.dem` 压成几百 KB 的 `.cstec.json.gz`：

```bash
node tools/convert-demo.mjs match.dem --rounds=1,3,5,8 --out=docs/assets/demos/match.cstec.json --gzip
```

用户也可以直接在网页工作台拖拽 `.dem` 文件，通过浏览器端 `cs2parser` WASM 在本地直接解析后点击“导出轻量复盘 (.cstec.json.gz)”。
