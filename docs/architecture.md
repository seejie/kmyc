# 技术说明

实现对应 `docs/requirements.md`。数据字段以 `docs/data-schema.md` 为准。本文只描述仓库里已经有的代码。

## 总体架构

浏览器只向本机后端要一份战役 JSON。地图的岸线、国界和地形都从站点自己的静态文件读取，运行时不访问 Google、Mapbox 或其他瓦片服务。

```
浏览器
  │  GET /api/campaign
  ▼
FastAPI（backend/app）
  │  读并校验
  ▼
backend/data/campaign.json
  │
  │  关键帧 + orders 在前端按当前日期合成一帧
  ▼
MapLibre 底图  +  deck.gl 态势

底图文件由 scripts/prepare_map_data.py 事先写到 frontend/public/
```

Vite 开发服务器把 `/api` 代理到 `http://127.0.0.1:8000`。页面实际只调用 `/api/campaign`。`/api/timeline` 和 `/api/battles` 同样由后端提供，当前界面没有用它们。

## 目录

```
frontend/                 React + TypeScript + Vite
  src/App.tsx             日期、播放、模式、选中战役和单位
  src/api.ts              只请求 /api/campaign
  src/components/         地图、侧栏、时间轴
  src/lib/dates.ts        日期与播放速度
  src/lib/interpolate.ts  关键帧插值、箭头窗口、orders 合成
  src/lib/echelon.ts      建制等级和可见性
  src/map/style.ts        MapLibre 样式
  src/map/layers.ts       deck.gl 图层
  public/geo/             裁好的 Natural Earth，以及地形清单
  public/tiles/terrarium/ 准备脚本生成的 DEM，不提交
backend/
  app/main.py             路由
  app/loader.py           读 JSON、校验、缓存
  app/models.py           Pydantic 模型
  data/campaign.json      唯一的内容文件
  tests/test_loader.py    示例战役能加载且覆盖整段战争
scripts/
  prepare_map_data.py     底图与地形
  dev.sh                  同时启动后端和 Vite
docs/                     需求、设计、技术、数据格式
```

## 前端

栈是 React、TypeScript 和 Vite。地图是 MapLibre GL JS，态势叠在 `@deck.gl/mapbox` 的 `MapboxOverlay` 上，`interleaved: false`。中文标题用打包进来的思源宋体和思源黑体，不请求外部字体。

### 页面状态

`App` 在数据到达后把日期放在 1950-10-19。它保存当前日期、是否播放、平面或三维、选中的战役 id、选中的单位 id，以及最近一次地图缩放。播放用 `requestAnimationFrame`，速度由 `playDaysPerSecond` 决定：

- 当前日期落在带 `marker` 的阶段里：阶段长于 20 天时每天约 7 天，否则约 2.5 天
- 离这种阶段的端点不到 18 天：约 9 天
- 其余日子：约 42 天

每秒的步数有上限，避免标签页恢复时一次跳太远。播到 `meta.end` 停止。

### 底图样式

`createBaseStyle` 定义 MapLibre 样式，不使用字形服务，地名和部队名都由 deck.gl 的 `TextLayer` 绘制。

源：

- `dem`：Terrarium，`encoding: terrarium`，缩放 4–9，只给三维地形用
- `dem-shade`：同一套瓦片，只给晕渲用，避免和地形共用一个源
- `land`、`countries`、`lakes`、`rivers`：`/geo/` 下的 GeoJSON
- `graticule`：代码里生成的整度经纬网，范围大约经度 123–131、纬度 33–43

图层自下而上：海、陆地、按 `iso_a3` 区分的国家填色（朝鲜 `PRK`、韩国 `KOR` 略亮）、湖泊、晕渲、经纬网、国界、河流、海岸线。

地图限制：最小缩放 5.15，最大 11，最大俯仰 72 度。可拖范围是西南 `[122.8, 32.6]` 到东北 `[131.4, 43.6]`。样式加载后用 `meta.bbox` 做一次 `fitBounds`。缺少地形瓦片时平面岸线仍在，界面提示先跑准备脚本。

### 平面与三维

`MapStage` 在模式变化时调用 `easeTo`。平面俯仰 0、方位 0，并在动画结束后关闭旋转。三维俯仰 62 度、方位 -20 度，打开旋转，并设置深色天空。过渡大约 1.5 秒；系统要求减少动效时时长为 0。

地形夸张度从平面的 0.4 过渡到三维的 1.7。晕渲强度平面为 0.62，三维降到 0.28，避免和真实起伏叠成两层阴影。

### 一帧数据

`frameAt` 按日期在排序后的关键帧里找到左右两帧，用 smoothstep 得到插值系数。

- 战线按 id 配对。两边都有时，先重采样到 48 个点再对坐标线性插值。只有一边有的战线随系数淡出或淡入。
- 关键帧里的部队同样按 id 配对。两边都有时位置线性插值，名称和建制字段取系数过半之后的那一侧。只有一边有的部队淡入或淡出。
- `orders` 不进入关键帧插值。`unitsFromOrders` 只在 `presentFrom` 到 `presentTo`（含端点）内加入该单位；位置在它自己的 `positions` 日期之间线性移动，日期之外则停在最近的那个点上。
- 箭头从所有关键帧收集。写了 `activeFrom` / `activeTo` 就用这段（含端点）；没写则从该关键帧的日期显示到下一关键帧的前一天。生长进度是这段前 40% 上的 smoothstep。

`buildFlowLayers` 每帧用当前时间在已长出的路径上截一段高光，周期约 2.8 秒，并在尖端放一个随缩放变小的三角箭头。

### 建制可见性

`echelon.ts` 的等级是：阵营 0、军 1、师 2、旅 2、团 3、营 4、连 5。旅和师共用一个楼层。没写 `echelon` 的单位按军。当前缩放允许的最细等级：

| 缩放 zoom | 楼层 |
| --- | --- |
| `< 6.7` | 阵营 |
| `< 7.35` | 军 |
| `< 8.05` | 师/旅 |
| `< 8.65` | 团 |
| `< 9.25` | 营 |
| 其余 | 连 |

地图左侧的楼层条读 `FLOORS`。当前缩放落入上表时，对应按钮高亮。点某一层会 `easeTo` 到该层预设缩放；点「阵营」时同时把中心拉回半岛中部，方便同时看见两个阵营。

`force` 不改变红蓝阵营色。志愿军、人民军、美军、英联邦、韩军、联合国军各有一个字的徽标和一圈细色环，定义在 `FORCE_META`。阵营符号本身不画这个徽标。侧栏详情用同一张表显示「力量」。

`visibleUnitIds` 的规则与需求一致：

1. 比允许等级更细的单位去掉。
2. `schematic` 为真、且自己的等级比允许等级更粗的单位去掉。
3. 若某个子孙已经落在允许等级里，则这个上级去掉，除非它的 `remainder` 为真。

`isUpwardFallback` 在单位等级仍粗于当前允许等级时为真。侧栏据此显示「向上兼容」。

`layers.ts` 先滤出可见部队，再按等级给圆点半径和字号。靠得太近的名称在屏幕上纵向错开，圆点仍留在坐标上。点选优先查 `unit-marks`，拾取半径 16 像素；没有点中部队时才把点击交给战役范围。

打开「第一次战役」时，`App` 把日期设为阶段起点 1950-10-25，并选中 `id` 为 `first` 的战役。`MapStage` 随后 `flyTo` 到该战役的 `center` 与 `zoom`（现为 `[125.88, 40.30]`、缩放 7.7，落在师/旅这一档）。平面时俯仰为 0，三维时保持 62 度。飞行动画约 1.6 秒。

地名也随缩放取舍：`rank` 为 0 的区域名在缩放小于 7.1 时显示，`rank` 为 1 的城市一直显示，其余地名在缩放达到 6.9 后显示。

## 后端

FastAPI 应用标题为「抗美援朝沙盘数据」，版本 0.1.0。只允许 GET。CORS 放行 `localhost` 和 `127.0.0.1` 的任意端口。

| 方法与路径 | 作用 |
| --- | --- |
| `GET /` | 返回服务名，以及 `/api/campaign` 和 `/docs` 的路径 |
| `GET /api/health` | `ok`、`sample`、标题、起止日期 |
| `GET /api/campaign` | `load_campaign().model_dump()`，整份战役 |
| `GET /api/timeline` | 起止日期、免责声明、阶段全文，以及关键帧的 id、日期、阶段和备注（不含几何） |
| `GET /api/battles` | 免责声明和战役全文 |
| `GET /docs` | FastAPI 自带的接口页 |

`loader.load_campaign` 读取 `backend/data/campaign.json`，用 Pydantic 做模型校验，再跑 `validate_campaign`。结果用 `lru_cache` 留在进程里。`scripts/dev.sh` 启动的 uvicorn 没有 `--reload`，改完 JSON 要重启后端才会生效。

校验失败时进程在第一次请求时抛错，接口起不来。规则的逐条列表在数据格式文档的「校验」一节，与 `loader.py` 一致。模型允许额外字段，未知的建制枚举值会被 Pydantic 拒绝。

## 底图流水线

`scripts/prepare_map_data.py` 需要 Python 3.11+ 和 shapely。它只在准备时联网。已有的缓存和非空瓦片会跳过。

矢量来自 Natural Earth 1:10m（经 martynafford 的 GeoJSON）：陆地、国家、湖泊、河流中心线。裁剪框是西 121.5、南 31.2、东 133.2、北 45.0，比镜头范围更宽，避免边缘缺瓦片。几何用约 0.004 度（大约 400 米）简化，坐标保留 4 位小数。国家属性收成 `iso_a3` 和 `name`。河流先丢掉 `scalerank` 大于 9 的，再并入手绘的清川江和大同江；若裁完仍少于 4 条，就只保留手绘河流。

地形是 Mapzen Terrarium，地址为 `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png`。下载缩放 4 到 9、上述裁剪框内的全部瓦片，写到 `frontend/public/tiles/terrarium/{z}/{x}/{y}.png`。当前范围是 640 张，约 53.3 MiB。脚本同时写下 `frontend/public/geo/terrain-manifest.json`，其中的 `probe` 供前端判断瓦片是否已准备。瓦片目录被 git 忽略，矢量 GeoJSON 和清单会提交。

## 本地开发与测试

环境是 macOS、Node.js 20+、Python 3.11+。命令与根目录 README 相同。

准备地图：

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r scripts/requirements.txt
python scripts/prepare_map_data.py
```

启动：

```bash
bash scripts/dev.sh
```

检查：

```bash
cd frontend && npm test && npm run build
cd backend && .venv/bin/python -m unittest tests.test_loader
```

`npm test` 跑 Vitest，覆盖日期跨度、路径重采样、战线中点插值，以及建制可见性（含 1950-10-25 上侦察连、第119师和第354团的显隐）。后端测试确认示例数据能通过校验、四个叙事节点都在、每个关键帧都有 id 为 `front` 的战线。

## 增加一场战役或一批建制

不需要改地图组件，只改 `backend/data/campaign.json`，然后重启后端。

1. 若新战役占一段新的日期，先把 `phases` 重新铺满 `meta.start` 到 `meta.end`，相邻阶段差一天，不能重叠。时间轴上要出现名字，就把该阶段的 `marker` 设为 true。
2. 在 `battles` 增加一条：`phaseId`、`center`、`zoom`、至少三个点的 `area`，以及侧栏用的 `summary` 和 `narration`。点时间轴节点时，会飞到同一 `phaseId` 的这条战役。营一级大约是缩放 8.1 到 8.7，连要到 8.75 以上。
3. 整场战争都在的部队放进相关 `keyframes` 的 `units`，各帧使用同一个 `id`，位置才会移动。
4. 只在一段日期里出现的师、团、营、连放进 `orders`。必填 `echelon`、`role`、`sector`、`presentFrom`、`presentTo` 和至少一个 `positions`。`parentId` 必须是某个关键帧部队或另一条 order 的 `id`。没有更细记载就不要编造下级；需要把没拆开的部分留在上级旁边时，给上级设 `remainder: true`。笼统占位设 `schematic: true`。
5. 战线继续使用同一个 `front` id，保证前后关键帧能插值。箭头要出现在哪几天，就写 `activeFrom` 和 `activeTo`。

改完后执行后端的 `unittest`。校验不通过时，错误信息会指出是哪一条阶段、关键帧、战役或部署。
