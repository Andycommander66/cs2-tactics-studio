# 部署指南（Docker / Linux / Windows / 纯静态托管）

本指南涵盖 **CS2 战术复盘与沙盘工作台 + Material for MkDocs 9.6.8 站点 + 内置 Markdown 战术笔记实时同步服务** 的完整生产部署方式。

---

## 一、Docker 一键部署（Linux & Windows 通用，推荐）

项目根目录已提供完整的多阶段 [Dockerfile](Dockerfile)、[docker-compose.yml](docker-compose.yml) 与 Nginx 配置（[deploy/nginx.conf](deploy/nginx.conf)），容器内集成：
- **Nginx 静态站点服务**（端口 `80`，自动托管编译后的 MkDocs 站点与 CS2 2D 工作台）；
- **内置笔记实时同步服务**（Node.js 零外部依赖，反代路径 `/api/notes`，保存笔记时自动写入 `docs/cs2/`、更新 `mkdocs.yml` 导航并触发 `mkdocs build` 刷新全站）。

### 1. 启动步骤（Linux / macOS / Windows PowerShell 通用）

```bash
# 1. 进入项目根目录
cd /path/to/cs-tec

# 2. （公网部署强烈建议）设置笔记保存口令与暴露端口
# Linux / macOS:
export PORT=8080
export NOTES_SYNC_TOKEN="请换成你的高强度编辑口令"

# Windows PowerShell:
# $env:PORT = "8080"
# $env:NOTES_SYNC_TOKEN = "请换成你的高强度编辑口令"

# 3. 构建镜像并后台启动
docker compose up -d --build
```

启动后访问 `http://localhost:8080`（或服务器 IP:8080）。
健康检查与日志查看：

```bash
docker compose ps
docker compose logs -f cs2-tactics
```

### 2. 数据持久化与备份

[docker-compose.yml](docker-compose.yml) 默认将以下路径挂载到宿主机，重启或升级镜像后所有笔记、内置图床图片与战术均会保留：
- `./mkdocs-material/data/docs/cs2`：全部 CS2 战术笔记 Markdown 文件（支持中文及 `/en/` 双语）
- `./mkdocs-material/data/docs/assets/strats`：写入笔记的自定义战术板 JSON
- `./mkdocs-material/data/docs/assets/uploads`：内置图床上传与剪贴板粘贴的图片资产
- `./mkdocs-material/data/mkdocs.yml`：自动维护的侧边栏导航清单

> **权限说明**：如果宿主机以非 root 用户运行且容器写入挂载目录提示 `EACCES`，请确保挂载目录具备可写权限（例如在 Linux 执行 `chown -R $USER:$USER mkdocs-material/data`）。

### 3. 公网 HTTPS 反向代理示例（Nginx / Caddy）

如果服务器已有宿主机 Nginx 或 Caddy 负责 80/443 HTTPS 终止，建议将站点暴露到 `127.0.0.1:8080` 并配置反代：

```nginx
# 宿主机 Nginx 示例（/etc/nginx/sites-available/cs2-tactics.example.com.conf）
server {
    listen 443 ssl http2;
    server_name docs.example.com;

    # ssl_certificate /etc/letsencrypt/live/docs.example.com/fullchain.pem;
    # ssl_certificate_key /etc/letsencrypt/live/docs.example.com/privkey.pem;

    client_max_body_size 10m;

    location / {
        # 必须显式使用 127.0.0.1（切勿写 http://localhost:8080，避免 /etc/hosts 解析 ::1 IPv6 导致容器 IPv4 端口报 502）
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

---

## 二、Linux 原生部署（Ubuntu / Debian）

### 1. 环境准备

- **Node.js >= 20 LTS** 与 **npm**
- **Python >= 3.10** 与 `python3-venv`
- **Nginx**（用于线上托管与反代 `/api/notes`）

```bash
# 安装系统依赖（Ubuntu / Debian）
sudo apt update && sudo apt install -y python3 python3-venv nginx curl

# 建议使用 nvm 或 NodeSource 安装 Node.js 20+
node -v   # 确认 v20.x 或更高
```

### 2. 安装依赖与全量构建

```bash
cd /opt/cs-tec

# 1. 构建前端并同步到 MkDocs docs/apps/cs2-tactics
npm ci
npm run build
npm run sync:mkdocs

# 2. 创建 Python 虚拟环境并安装 MkDocs Material 9.6.8
python3 -m venv .venv-mkdocs
.venv-mkdocs/bin/pip install --upgrade pip
.venv-mkdocs/bin/pip install mkdocs==1.6.1 mkdocs-material==9.6.8 pymdown-extensions==10.21.3 jieba==0.42.1

# 3. 构建静态文档站点（产物位于 mkdocs-material/data/site/）
cd mkdocs-material/data
/opt/cs-tec/.venv-mkdocs/bin/mkdocs build
```

### 3. 配置 systemd 后台常驻实时笔记同步服务

创建 `/etc/systemd/system/cs2-notes-sync.service`：

```ini
[Unit]
Description=CS2 Tactical Markdown Notes Sync Server
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/cs-tec
Environment=HOST=127.0.0.1
Environment=PORT=3001
Environment=MKDOCS_ROOT=/opt/cs-tec/mkdocs-material/data
Environment=MKDOCS_BIN=/opt/cs-tec/.venv-mkdocs/bin/mkdocs
Environment=NOTES_SYNC_TOKEN=你的编辑口令
ExecStart=/usr/bin/node /opt/cs-tec/server/notes-sync-server.mjs
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
```

启用并启动服务：

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now cs2-notes-sync
curl -fsS http://127.0.0.1:3001/api/notes/health
```

将站点交给 Nginx 托管（直接参考 [deploy/nginx.conf](deploy/nginx.conf)，将 `root` 改为 `/opt/cs-tec/mkdocs-material/data/site` 即可）。

---

## 三、Windows 原生部署与本地联调（PowerShell）

### 1. 环境准备

- **Node.js 20+（推荐 LTS）**
- **Python 3.10+（推荐 3.11 / 3.12）**
- 或直接安装 **Docker Desktop for Windows**（开启 WSL 2 后端后直接执行上方 Docker Compose 命令即可）。

### 2. 构建前端与 MkDocs 静态站点

在 **Windows PowerShell** 中依次执行：

```powershell
cd C:\path\to\cs2-tactics-studio

# 1. 安装前端依赖并打包同步
npm.cmd ci
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm.cmd run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm.cmd run sync:mkdocs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# 2. 创建虚拟环境并安装 MkDocs Material 9.6.8（若已存在 .venv-mkdocs 可跳过创建）
python -m venv .venv-mkdocs
.venv-mkdocs\Scripts\pip.exe install mkdocs==1.6.1 mkdocs-material==9.6.8 pymdown-extensions==10.21.3 jieba==0.42.1

# 3. 构建站点（输出到 mkdocs-material\data\site）
Set-Location C:\path\to\cs2-tactics-studio\mkdocs-material\data
..\..\.venv-mkdocs\Scripts\mkdocs.exe build
```

### 3. 本地启动实时笔记同步服务 + 站点预览

```powershell
# 终端 1：启动笔记同步服务（端口 3001）
cd C:\path\to\cs2-tactics-studio
$env:MKDOCS_BIN = "C:\path\to\cs2-tactics-studio\.venv-mkdocs\Scripts\mkdocs.exe"
$env:NOTES_SYNC_TOKEN = ""
node server/notes-sync-server.mjs

# 终端 2：启动 Vite 预览或 MkDocs 预览（如使用 Vite dev/Nginx 转发 /api/notes 到 127.0.0.1:3001）
cd C:\path\to\cs2-tactics-studio\mkdocs-material\data
..\..\.venv-mkdocs\Scripts\mkdocs.exe serve -a 127.0.0.1:8000
```

> **Windows 线上部署建议**：生产环境推荐使用 **Docker Desktop / WSL2 容器**，或使用 **Nginx for Windows / Caddy for Windows** 作为静态托管与 `/api/notes` 反向代理，再用 **NSSM** 或 **PM2** 将 `node server/notes-sync-server.mjs` 注册为系统服务。

---

## 四、纯静态托管模式（GitHub Pages / Cloudflare Pages / 对象存储）

如果你直接把 `mkdocs-material/data/site/` 部署到 GitHub Pages、Cloudflare Pages 或 OSS/COS：
1. `.dem` 录像解析、2D 复盘、动态战术板、暗亮主题与 9 张地图切换 **100% 浏览器运行**，无需任何服务器；
2. 内置 Markdown 战术笔记编辑器会自动降级为 **浏览器本地同步模式**：
   - 编辑保存后即时通过浏览器本地存储与跨标签通信同步至 **顶栏 `CS2` 悬停菜单** 与 **CS2 战术中心**；
   - 支持一键 **导出 `.md`** 或使用浏览器 **「直写目录」** 将笔记直接保存进本地仓库的 `docs/cs2/`，随后推送 Git 即可完成全站更新。

---

## 五、常见问题排查

| 现象 | 排查方式 |
| --- | --- |
| 编辑器显示「本地同步模式」而非「站点实时同步」 | 确认后端进程 `notes-sync-server.mjs` 已运行且 Nginx 已正确将 `/api/notes` 反代至 `127.0.0.1:3001`，访问 `/api/notes/health` 应返回 `{"ok":true}`。 |
| 保存笔记返回 401 口令无效 | 服务端启用了 `NOTES_SYNC_TOKEN`，在编辑器顶部栏点击钥匙图标输入一致口令即可。 |
| 拖入 `.dem` 或上传战术 JSON 报 413 | 检查反代层 `client_max_body_size`（建议至少 `5m`）；`.dem` 本身在浏览器本地解析，不会上传到服务端。 |
| 访问不存在路径或 `/robots.txt` 报 502 Bad Gateway | 检查外层 OpenResty / Nginx 反代地址：必须写 `http://127.0.0.1:<端口>` 而非 `http://localhost:<端口>`（否则会轮询 `[::1]` 触发 `Connection refused`）；并确认使用最新版 `deploy/nginx.conf`。 |
| 容器内 `mkdocs build` 报错或导航不生效 | 检查挂载的 `mkdocs.yml` 中 `- CS2:` 章节格式是否正确，使用 `docker compose logs -f cs2-tactics` 查看启动输出。 |
