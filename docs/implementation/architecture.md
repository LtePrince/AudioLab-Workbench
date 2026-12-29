# AudioLab-Workbench 代码架构

## 1. 运行边界

工作台是独立的 Next.js 项目，负责选择录音和模型、提交任务、试听、比较结果、管理发布以及查看训练记录。业务规则见[功能需求](../design/features.md)，布局、配色、交互和主题素材见[视觉设计](../design/visual.md)。

浏览器只连接 **`127.0.0.1:18764`**。Next.js 服务端将同源的 `/api/v1/` 请求固定转发至 **`http://127.0.0.1:18765`**。前端启动时不启动 AudioLab，也不会在后端离线时尝试其他端口。

```mermaid
flowchart LR
    User["浏览器 · 18764"] --> Pages["App Router 页面与客户端组件"]
    Pages --> Client["lib/api/client.ts"]
    Client <-->|"表单与 JSON"| Proxy["同源 /api/v1 代理"]
    Pages -->|"音频、曲绘、下载"| Proxy
    Proxy <--> Backend["AudioLab · 18765"]
    Client -->|"预览 JSON"| Player["Player 与 usePlayback"]
    Player --> Canvas["四轨 Canvas"]
```

前端只通过 HTTP 读取后端资源。音频校验、模型推理、实验数据、发布状态和曲包生成均由 AudioLab 管理。页面在本地保留筛选条件、选中的版本、播放位置和轮询结果。关闭浏览器不会取消已经提交的任务。

## 2. 源码布局

以工作台仓库根目录为起点。项目使用 TypeScript 严格模式，[tsconfig.json](../../tsconfig.json) 将 `@/*` 映射到 `src/*`。

```text
AudioLab-Workbench/
├── public/
│   ├── art/                         本地主题插画和头像
│   └── sakura-dusk.svg              谱面背景
├── src/
│   ├── app/                         Next.js App Router
│   │   ├── layout.tsx               根布局、字体、导航和页脚
│   │   ├── page.tsx                 首页参数和工作台入口
│   │   ├── library/                 曲目库与 [kind]/[id] 详情
│   │   ├── models/                  模型版本页
│   │   ├── training/                训练记录页
│   │   └── api/v1/[...path]/        同源 HTTP 代理入口
│   ├── components/
│   │   ├── layout/                  顶栏、横幅、错误与加载状态
│   │   ├── studio/                  生成表单、近期任务和当前预览
│   │   ├── library/                 筛选器、曲目卡片、任务列表和详情
│   │   ├── playback/                音频、画布、版本切换和原谱对照
│   │   ├── models/                  架构详情、训练批次、权重与发布记录
│   │   └── training/                批次进度、曲线与对比表
│   ├── hooks/
│   │   ├── useFeed.ts               拉取、重试、取消请求与轮询
│   │   ├── usePlayback.ts           音频时钟、播放、静音与定位
│   │   └── usePreviewSettings.tsx   预览偏好共享与本地保存
│   ├── lib/
│   │   ├── api/client.ts            请求封装、表单、媒体与下载 URL
│   │   ├── server/upstream.ts       上游地址、请求检查与流式转发
│   │   ├── studio.ts                可用模型、文件和谱面校验、同音频匹配
│   │   ├── library.ts               检索、过滤、排序与查询参数
│   │   ├── preview.ts               下落速度与延时的默认值、范围和校验
│   │   ├── models/                  路线、架构、批次与权重分组
│   │   ├── evaluation.ts            阶段识别和指标显示
│   │   └── visualization/           谱面坐标、音符绘制、曲线刻度和估时
│   └── types/                       工作台数据与发布记录的接口类型
├── tests/                           Node 单元测试与模拟 HTTP 测试
├── next.config.ts                   构建及 Next.js 配置
└── package.json                     开发、测试、构建与启动命令
```

[根布局](../../src/app/layout.tsx) 载入全局样式、工作区样式、管理页样式、响应式规则和播放器对照样式。各业务组件用 CSS Modules 维护局部样式。组件使用 React 状态和自定义 Hook，跨页定位通过 URL 传递。

## 3. 页面入口与状态

| 浏览器路由 | 主要组件 | 参数与状态归属 |
| --- | --- | --- |
| `/` | [Workbench](../../src/components/studio/Workbench.tsx)、[Generator](../../src/components/studio/Generator.tsx) | `job` 指定预览记录，`song` 请求预填曲库音频，`model` 预选下次生成使用的模型 |
| `/library` | [Library](../../src/components/library/Library.tsx) | 默认展示原曲。`tab=jobs` 切到推理记录。搜索、标签、定数、BPM、排序和页码写回 URL |
| `/library/songs/{id}`、`/library/jobs/{id}` | [Detail](../../src/components/library/Detail.tsx) | 按资源类型读取原曲或任务，返回链接恢复列表条件。其他资源类型返回 404 |
| `/models` | [Registry](../../src/components/models/Registry.tsx) | `model`、`route`、`q` 和 `status` 定位快照与筛选结果。选择和搜索通过 `replaceState` 更新地址 |
| `/training` | [Training](../../src/components/training/Training.tsx) | `run` 指定初始批次。组件记住已选批次，定时刷新时保持选择 |

首页的预览记录与生成表单分别管理。`Workbench` 优先使用历史中选中的任务，再用刚提交的任务，最后查找最近的非失败记录或首条记录。`JobList` 在首页只展示最近四条，版本对照仍使用完整任务列表。

原曲 ID 来自曲库目录名。`songDetailPath` 把 ID 编码为单个路径段，详情页用 `readSongSegment` 解码一次。「在工作台推理」通过 Next.js 的 `query` 传入 `song`，首页用 `readSongId` 校验已解码的原值。`Generator` 调用 `songFile` 读取曲目元数据和音频，按响应的媒体类型保留音频格式，预填有效 BPM 和原谱定数。此时不读取原谱音符，也不提交任务。

[lib/library.ts](../../src/lib/library.ts) 提供 `readFilters` 和 `libraryQuery`，在查询参数和筛选对象之间转换。列表在浏览器端关联原曲、任务和模型，再筛选、排序，按每页 24 条截取结果。`matchOriginal` 按音频 SHA-256 关联首个匹配原曲，同一录音对应多谱时还需人工核对。

## 4. 请求与代理

### 4.1 同源代理

[route.ts](../../src/app/api/v1/[...path]/route.ts) 将 `GET`、`HEAD`、`POST` 和 `DELETE` 交给 [forward](../../src/lib/server/upstream.ts)。上游地址仅在该服务端模块定义。

1. 校验本机 Host、同源 Origin 和请求来源。跨站访问返回 403。只接受 `health`、`songs`、`jobs`、`models`、`training` 路径组，其他路径返回 404。
2. 保留路径、查询参数和必要请求头。上传时透传 multipart 请求体及边界，播放时保留 `Range` 和 `If-Range`。不转发 Cookie 或 Authorization。
3. 原样流式返回响应体和上游状态，保留分段播放、媒体类型及下载文件名等响应头。代理响应使用 `private, no-store`，重定向由调用方处理。
4. 上游无法连接时返回 502 及可展示的错误信息。浏览器主动取消请求时，代理捕获中止异常后返回 499。

### 4.2 客户端调用

[client.ts](../../src/lib/api/client.ts) 统一处理 JSON、204 空响应和后端错误信息。音频、图片与文件下载使用同源资源 URL。下表路径省略 `/api/v1` 前缀。

| 请求 | 数据和调用场景 |
| --- | --- |
| `GET /health` | 顶栏连接状态和剩余磁盘空间 |
| `GET /songs`、`GET /songs/{id}` | 原曲列表与详情。子资源 `audio`、`cover`、`illustration`、`result` 分别提供录音、缩略图、曲绘和原谱预览 |
| `POST /jobs` | 上传 `file`、`model_id`、固定的 `density` 和可选 `bpm`。只有 AdaLN 定数模型提交 `difficulty`。收到 202 后按任务 ID 跟踪 |
| `GET /jobs`、`GET /jobs/{id}` | 任务列表与状态。子资源 `audio`、`result`、`chart`、`package` 分别用于播放、绘图、PGR 下载和曲包下载 |
| `DELETE /jobs/{id}` | 用户确认后删除已结束的任务，成功时返回 204 |
| `GET /models`、`GET /models/releases` | 快照列表、架构配置与发布记录 |
| `POST /models/{id}/{action}` | `publish`、`default`、`archive` 分别用于发布、设为默认和撤下 |
| `GET /training` | 读取训练进度和已保存的指标。工作台当前只读训练记录 |

### 4.3 轮询与异常恢复

[useFeed](../../src/hooks/useFeed.ts) 为每个读取实例创建 `AbortController`，上次请求完成后才安排下一次请求。手动刷新、依赖变化和组件卸载都会取消旧请求并清理计时器。失败时保留上次成功的数据，默认 5 秒后重试。页面恢复在线后清除错误提示。

| 数据 | 请求成功后的刷新策略 |
| --- | --- |
| 顶栏健康状态 | 每 20 秒 |
| 工作台和曲库任务列表 | 有排队或运行中任务时每 1.25 秒，否则每 9 秒 |
| 单个任务详情 | 排队或运行中每 1.2 秒，结束后停止 |
| 训练记录页、模型页的训练进度 | 共用 `useRuns`，有运行中的批次时每 5 秒拉取一次，否则每 10 秒 |
| 模型页的快照和发布日志 | 每 10 秒，发布操作成功后主动刷新快照和发布日志 |
| 原曲列表、原谱或生成谱的预览数据 | 成功后停止定时请求，切换资源或手动刷新时重新读取 |

## 5. 生成与播放

### 5.1 上传和任务选择

`Generator` 通过 [readyModels](../../src/lib/studio.ts) 筛选已发布且权重可用的模型，默认版本排在前面。模型提供 `fixed_density` 时沿用指定值。拖入本地文件先验证数量、后缀、非空和 128 MiB 上限，再通过 `submit` 提交。后端负责音频解码和时长等校验。

工作台和 [submit](../../src/lib/api/client.ts) 共同通过 `supportsDifficulty` 检查所选权重的 `config.model.difficulty_fusion`。值为 `adaln` 时启用目标定数滑块，范围为 0 至 20，步长为 0.1。滑块支持拖动和方向键调节，实时显示一位小数。未选择与数值 0 分开处理。没有原谱定数时，须由用户主动选择后再提交。旧权重缺少该配置或配置为 `none` 时禁用滑块，提交时省略 `difficulty`。推理记录和同曲对比使用任务保存的 `Job.difficulty`，原谱信息使用 `Song.difficulty`。模型版本页从权重配置或训练配方读取定数调制方式。

`onCreated` 把新任务交给 `Workbench`，触发任务列表刷新并定位到预览区域。[Preview](../../src/components/playback/Preview.tsx) 根据任务状态选择等待、进度、失败或播放器视图。预览使用 `result` 返回的完整音符，下载使用 `chart` 或 `package`。浏览器不参与投影、模型事件编码或曲包生成。

### 5.2 音频时钟与四轨预览

[types/studio.ts](../../src/types/studio.ts) 描述 `Song`、`Job`、`Chart`、`Model` 和 `Run`。[normalizeChart](../../src/lib/studio.ts) 校验时长、BPM、时刻、轨道和键型，然后按起始秒数排序。每个音符带 `time`、`end`、`lane` 和 `type`，轨道索引为 0 至 3。

- [Player](../../src/components/playback/Player.tsx) 持有音频元素和视图状态。`useChart` 按资源 ID 读取预览，仅在返回 ID 与当前曲目一致时展示。
- [usePlayback](../../src/hooks/usePlayback.ts) 以音频元素的 `currentTime` 为时钟。播放时用 `requestAnimationFrame` 同步画面，暂停、结束和定位后按媒体事件校正。用户拖动的位置限制在录音时长之内。
- [PreviewSettingsProvider](../../src/hooks/usePreviewSettings.tsx) 在根布局里共享预览参数。[PreviewSettings](../../src/components/playback/PreviewSettings.tsx) 在生成表单和播放区域复用同一组控件。浏览器挂载后才从 `localStorage` 读取 `audiolab.preview.v1`。[preview.ts](../../src/lib/preview.ts) 逐项校验，损坏或越界的值回退到默认值。存储不可用时仍能在页面内调节。
- `viewport` 将音频时钟和谱面时钟分开。下落窗口为 `2.7 / fallSpeed` 秒。谱面时刻为 `chartAt = audioTime - delayMs / 1000`，谱面可见区间起点同样减去延时。开头允许负谱面时刻。判定、按键反馈、拍线及长按裁剪用谱面时钟，刻度和拖动定位用音频时钟，因此无需重复补偿延时。
- [ScoreCanvas](../../src/components/playback/ScoreCanvas.tsx) 监听容器大小变化。在按下指针时记录可见区间，拖动期间沿用该区间换算坐标。[score.ts](../../src/lib/visualization/score.ts) 负责视口、时间换算和绘制，[sakura.ts](../../src/lib/visualization/sakura.ts) 负责键型图形和缓存。
- `ScoreComparison` 仅在用户展开对照时加载原谱。两块画布共用一个 `Timeline` 和一个音频元素，拖动任一画布都会更新同一个播放位置。
- `playbackKey` 和 `sameAudioVersions` 只允许已完成且摘要有效、相同的任务复用音频。切换版本时保留播放器，按新任务读取谱面并切换下载链接。缺失摘要时按任务 ID 隔离。

## 6. 模型与训练记录

[routes.ts](../../src/lib/models/routes.ts) 按后端的 `route` 和 `stage` 共同判定管理范围。Two-Stage Generation 对应 `two-stage` 的 `planner`、`arranger`、`joint`，E2E AR 对应 `e2e-AR` 的 `ar`。Diffusion 在前端暂以 `diffusion` 同时作为路线和阶段标识，后端尚未接入该训练路线。旧架构名不会自动映射到新路线。

[RouteList](../../src/components/models/RouteList.tsx) 展开当前路线的版本列表。[catalog.ts](../../src/lib/models/catalog.ts) 按路线、阶段、架构名和 `version` 归集训练。`version` 由模型、音频配置和词表共同决定。即使 `architecture_key` 相同，单动作和双动作词表也会生成独立的版本条目。列表按首次保存时间从新到旧排序，尚无权重时用训练开始时间。每个版本独立统计批次和权重，批次内按保存轮次排序。

模型直链用权重 ID 定位并展开所属路线。尚无权重的版本用 `route` 和 `run` 定位，从 `GET /training` 返回的 `plan.recipe.model` 读取配置。首份权重出现后保留当前选择，展示 `GET /models` 的 `config.model` 和该批次的权重操作。

同步事件自回归批次从 `GET /training` 的 `projection` 读取训练语料的四轨投影规则，说明每轨同一时刻的动作上限、长按松键是否计入上限，以及同轨长按重叠和动作超限时的取舍。缺少匹配配置时不填入默认值。

[TrainingList](../../src/components/models/TrainingList.tsx) 仅展示所选版本的批次。全局搜索包括尚未保存权重的训练，按发布状态筛选时只展示匹配的权重。面板内的训练类型和数据集筛选只影响批次列表。[trainingBatches.ts](../../src/lib/models/trainingBatches.ts) 按 `GET /training` 的 `plan.parent` 区分从零训练、整模初始化和编码器迁移，编排阶段单列。仅知道来源权重 ID 时标为「权重初始化」。数据集按完整指纹筛选，优先展示 `dataset_name`，缺失时显示前 12 位指纹。发布记录按可见权重过滤，工作台推理选择器仍读取全部已发布且可用的权重。

[LiveTraining](../../src/components/training/LiveTraining.tsx) 和 [RunProgress](../../src/components/training/RunProgress.tsx) 使用 `GET /api/v1/training`。后端读取独立训练进程每轮写入的状态，`epoch` 表示已完成轮数，`updates` 表示累计更新步数。训练中的当前轮次按已完成轮数加一显示，达到目标后等待最终状态。最新权重来自最近含 `model_id` 的历史行。[visualization/training.ts](../../src/lib/visualization/training.ts) 取最近 10 轮的训练加验证平均耗时估算剩余时间，缺少分轮耗时时使用 `epoch_seconds`。

[Curves](../../src/components/training/Curves.tsx) 对已接入的路线默认展示 `history[].loss` 和 `history[].validation.metrics.step_loss`，纵轴允许负数。切换到自由生成时展示已评测轮次的起点和联合 F1，规划器展示两档容差的起点 F1。未评测的轮次保留空值，分数轴限制在 0 至 1。最佳轮次依据后端完整自由生成报告确定。

训练记录仍保留历史架构的专用显示逻辑。原曲 ID 和音频约束的联调样例见[功能需求中的验收重点](../design/features.md#联调验收重点)。

## 7. 运行与验证

[package.json](../../package.json) 定义开发和生产命令。使用 Node.js 22 和 npm 10，在前端项目根目录执行。首次安装使用 `npm ci`。开发和生产均监听 `127.0.0.1:18764`，同一时间启动其中之一。

```bash
npm test
npm run typecheck
npm run build
npm start
```

开发时用 `npm run dev`。生产构建会改写 `.next/`，重建前应停止使用该目录的前端进程。启动命令和 SSH 转发见[项目说明](../../README.md)。

| 检查 | 覆盖范围 |
| --- | --- |
| [transport.test.ts](../../tests/transport.test.ts) | 固定上游、离线 502、同源限制、分段播放、表单上传和 ZIP 下载 |
| [studio.test.ts](../../tests/studio.test.ts)、[library.test.ts](../../tests/library.test.ts)、[comparison.test.ts](../../tests/comparison.test.ts) | 文件校验、曲库筛选、谱面时钟、同音频识别与对照 |
| [preview.test.ts](../../tests/preview.test.ts) | 速度倍率、正负延时、长按定位、横向窗口与本地设置校验 |
| [模型测试](../../tests/model-catalog.test.ts)、[训练曲线测试](../../tests/training.test.ts) | 模型分组、轮次定位、缺失指标与时间估计 |

单元测试使用模拟响应，可在后端关闭时运行。离线检查时四个主页面应可访问，顶栏显示「服务离线」，`GET /api/v1/health` 返回 502。真实生成和发布需要后端在线并具备相应权重。
