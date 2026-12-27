# AudioLab-Workbench

AudioLab Studio 的 Next.js 工作台，用于提交音频推理、预览四轨谱面、比较同曲版本、管理模型发布和查看训练曲线。前端独立安装、构建和测试。模型、曲目数据和训练进程由独立的 AudioLab 项目管理。

[功能需求与验收](docs/design/features.md) · [视觉设计与本地素材](docs/design/visual.md) · [代码架构](docs/implementation/architecture.md)

## 本机开发

使用 Node.js 22 和 npm 10。以下命令都在本仓库根目录执行。

```bash
cd ~/Alvin2/AudioLab-Workbench
npm ci
npm run dev
```

打开 [工作台](http://127.0.0.1:18764/)。开发和生产进程共用端口 18764，切换前先停掉占用该端口的前端进程。在这台机器上可以用 `systemctl --user status audiolab-workbench.service` 查看当前前端服务。

新克隆的仓库不含个人主题插画。按[素材清单](docs/design/visual.md)将有权使用的图片放入 `public/art/`，使用清单中的文件名。

## 联调和远程访问

浏览器只访问工作台端口 `18764`。Next.js 将同源 `/api/v1` 请求固定转发到 [AudioLab 后端](http://127.0.0.1:18765/docs) 的 `127.0.0.1:18765`。前端独立启动，后端关闭时页面显示「服务离线」，[健康检查](http://127.0.0.1:18764/api/v1/health)返回 502。后端恢复后工作台会自动重试。

[模型版本](http://127.0.0.1:18764/models) 提供 Two-Stage Generation、E2E AR 和 [Diffusion](http://127.0.0.1:18764/models?route=diffusion) 三个可展开的栏目。展开路线查看已登记的架构迭代，选择架构查看配置和各轮权重。点击「查看训练批次」可按训练类型和数据集筛选，切换批次或打开对应曲线。Diffusion 目前只提供管理入口，尚无登记版本。

点击当前训练卡片可进入[训练记录](http://127.0.0.1:18764/training)，查看每轮损失与完整的自由生成评测。训练期间页面每 5 秒检查一次进度，训练器在每轮结束后写入数据。

独立训练进程和 FastAPI 需要使用同一个 `var` 目录。若后端尚未运行，可在另一终端启动本机服务，已在进行的训练会自动显示。

```bash
cd ~/Alvin2/AudioLab
.venv/bin/python -m audiolab --home var --device cpu serve
```

在自己的电脑上运行以下命令，将 `user@server` 替换为实际 SSH 登录目标。隧道只需转发 18764，连接后打开上面的工作台链接。

```bash
ssh -N -L 18764:127.0.0.1:18764 user@server
```

## 验证与生产运行

单元测试使用模拟 HTTP 响应。停止本目录的前端服务后再重建，避免覆盖正在使用的静态文件。

```bash
npm test
npm run typecheck
npm run build
npm start
```
