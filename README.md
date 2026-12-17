# 抗美援朝 · 战史沙盘

朝鲜战争的桌面沙盘框架，从中国方面的叙述看抗美援朝。左边是地图，右边是背景和阶段说明，下面是 1950年6月25日到1953年7月27日的时间轴。

**现在装的是示例数据，没有经过史料审核。** 坐标、箭头和文字只为把界面跑起来。正式内容以后改 `backend/data/campaign.json`。

## 文档导航

- [需求说明](docs/requirements.md)：目标、功能、建制缩放、数据边界
- [设计说明](docs/specs/v1-sandtable.md)：版面与视觉
- [技术说明](docs/architecture.md)：前后端、底图流水线、本地测试，以及怎样加一场战役
- [数据格式](docs/data-schema.md)：JSON 字段和启动时的校验

## 环境

- macOS
- Node.js 20 或更高
- Python 3.11 或更高

地图不在运行时访问 Google、Mapbox 或其他国外瓦片。岸线和国界来自 Natural Earth，地形来自 Mapzen Terrarium（AWS 开放地形），都由准备脚本落到本机。

## 准备地图（只需一次）

需要能访问 GitHub 和 AWS S3。准备完成之后，打开网页不再请求这两处。

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r scripts/requirements.txt
python scripts/prepare_map_data.py
```

用 uv 时：

```bash
uv venv
source .venv/bin/activate
uv pip install -r scripts/requirements.txt
python scripts/prepare_map_data.py
```

脚本会：

- 下载 Natural Earth 1:1000 万的陆地、国界、湖泊、河流，裁到朝鲜半岛及周边，写到 `frontend/public/geo/`
- 下载缩放 4 到 9 级的 Terrarium 地形，写到 `frontend/public/tiles/terrarium/`

地形瓦片不提交到 git。矢量文件会提交，所以没有地形时平面岸线仍然能看。脚本结束时会打印地形体积。按上面的范围，缩放 4–9 共 640 张瓦片，约 53.3 MiB。

## 启动

```bash
bash scripts/dev.sh
```

然后打开 <http://127.0.0.1:5173>。

脚本会在没有虚拟环境时自己创建 `backend/.venv` 并安装依赖，也会在缺少 `node_modules` 时执行 `npm install`。后端在 `127.0.0.1:8000`，Vite 把 `/api` 代理过去。

分开启动：

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --app-dir . --host 127.0.0.1 --port 8000
```

```bash
cd frontend
npm install
npm run dev
```

用 uv 安装后端时，把 `pip install -r requirements.txt` 换成 `uv pip install -r requirements.txt`。

## 构建与检查

```bash
cd frontend && npm test && npm run build
cd backend && .venv/bin/python -m unittest tests.test_loader
```

## 用法

- 「平面态势 / 三维沙盘」切换。三维里拖拽旋转，右键改俯仰。
- 拖动时间轴，或点轴上的战役名。空格播放，左右方向键逐日。
- 点地图上的淡色范围，镜头飞到该处，侧栏打开说明。
- 地图左侧楼层条可一键切到阵营、军、师/旅、团、营、连。最远只见中朝和联合国军；放大后各军、人民军、英联邦旅和韩军分开标注。没有更细记载的单位停在上一级。点圆点可看力量、隶属、阵地和任务。

## 目录

```
frontend/     React + TypeScript + Vite，MapLibre 与 deck.gl
backend/      FastAPI，读 JSON
docs/specs/   设计说明
docs/data-schema.md
scripts/      地图准备与 dev.sh
```

## 资料

- Natural Earth（公共领域）海岸、国界、河湖
- Mapzen Terrarium / AWS Terrain Tiles（开放 DEM，含 SRTM）晕渲与三维地形

## 限制

- 示例几何不能当作战史地图。军事分界线没有开城凹部，部队番号的位置是摆出来的。
- 1950年11月到1952年10月之间只有一个几何锚点，叙述写明从略。
- 地形只覆盖半岛周围、缩放 4–9，再放大是拉伸。
- 只考虑桌面宽度。侧栏固定约 420 像素。
