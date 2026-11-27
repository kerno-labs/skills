<div align="center">

# 3dmap — 全谱系 3D 地图构建技能

**零 API Key、16 套可独立运行的单文件 3D 地图模板库与 AI Agent 技能。**

[English](./README.md) | 简体中文 · [返回仓库首页](../README.zh-CN.md) · [技能规范 (`SKILL.md`)](./SKILL.md)

[核心特性](#核心特性) · [快速开始](#快速开始) · [16 套模板与画廊](#16-套模板与画廊) · [主题与特效模块](#主题与可复用特效模块) · [GeoJSON CLI](#geojson-cli) · [目录与文档](#技术参考与目录结构)

</div>

---

<table>
  <tr>
    <td width="50%"><a href="./templates/threejs-city-twin.html"><img src="./gallery/threejs-city-twin.png" alt="智慧城市 CBD 数字孪生" /></a></td>
    <td width="50%"><a href="./templates/transit-network-3d.html"><img src="./gallery/transit-network-3d.png" alt="3D 地下轨道交通与立体换乘" /></a></td>
  </tr>
  <tr>
    <td width="50%"><a href="./templates/lidar-pointcloud-map.html"><img src="./gallery/lidar-pointcloud-map.png" alt="机载 LiDAR 28 万激光点云测绘" /></a></td>
    <td width="50%"><a href="./templates/diorama-craft-map.html"><img src="./gallery/diorama-craft-map.png" alt="创意材质微缩地图（剪纸/黏土/晶体）" /></a></td>
  </tr>
</table>

## 核心特性

`3dmap` 为 AI 编码助手提供横跨 **Three.js**、**MapLibre GL**、**deck.gl** 与 **CesiumJS** 四大引擎栈的完整 3D 地图工程能力：

- **默认零 API Key** — 全部使用公开数据源（阿里云 DataV GeoAtlas、`world-atlas`、AWS/Mapzen Terrarium DEM、OpenFreeMap、Esri 卫星影像），并内置离线程序化回退与本地 GeoJSON 拖拽导入。
- **单文件自包含交付** — 每套模板均通过版本锁定的 CDN `<script type="importmap">` 独立运行，无需构建步骤；若需集成到 React / Vue 3 / Vite 工程，可直接参考 [`references/framework-ports.md`](./references/framework-ports.md)。
- **Apple Metal / WebGL2 实机验证** — 全部 16 套模板与 7 个特效模块均在真实 Apple Metal GPU 下通过零报错渲染与截图验收，无 Bloom 黑块、DPR 上限为 `2` 且切后台自动暂停渲染循环。
- **开箱即用的主题与导出** — 内置 16 套设计 Token 主题（`themes/themes.json`），主流 Three.js 模板自带一键 PNG 高清截图与 WebM 录屏导出。

> [!IMPORTANT]
> **macOS Metal Bloom 安全规范**：所有 Three.js 模板统一使用默认 `new EffectComposer(renderer)`（绝不向 `EffectComposer` 传入 `HalfFloatType` + `samples: 4`），浅色主题关闭泛光时直接旁路 `renderer.render()`，且所有着色器中的 `pow()` / `fwidth()` / `atan()` 均做防 `NaN` 保护，避免在 Apple Metal 下引发黑块扩散。

## 快速开始

### 1. 启动本地 16 套模板交互画廊

在仓库根目录启动本地 HTTP 静态服务：

```bash
python3 -m http.server 8080 -d 3dmap
```

浏览器打开 [http://localhost:8080/](http://localhost:8080/) 即可进入 [`index.html`](./index.html)，支持按 6 大分类、引擎栈、关键词（快捷键 `/`）与 `仅看 v2.0 新增` 实时筛选，并一键打开任意模板。

> [!NOTE]
> 请务必通过 `http://` 打开而非直接双击 `file://`，否则浏览器 CORS 策略会拦截 GeoJSON 边界与 Terrarium DEM 瓦片请求。使用 MapLibre、deck.gl、CesiumJS 时，业务坐标须使用 **WGS84** 坐标系（直接复制 GCJ-02 / BD-09 坐标会产生约 500 米偏移）。

### 2. 安装并通过 AI Agent 触发使用

通过 Skills CLI 仅安装 `3dmap` 技能：

```bash
npx skills add kerno-labs/skills --skill 3dmap
```

安装完成后，直接描述需求即可自动路由到最合适的引擎栈、主题与起始模板：

```text
帮我做一个中国各省数据大屏 3D 地图，带发光边界光墙、OD 飞线和省市下钻爆裂转场。
创建一个 3D 地下轨道交通网络地图，呈现多层深度地铁隧道、换乘光柱与实时运行列车。
生成一个支持剪纸层叠、黏土微缩与磨砂晶体切换的中国创意手工 3D 地图，并内置立体微缩地标。
```

## 16 套模板与画廊

全部 16 套模板平铺在 [`templates/`](./templates/) 目录中，对应的实机 Metal 渲染预览图位于 [`gallery/`](./gallery/)。

### 数据大屏（3 套）

| 模板 | 引擎栈 | 核心亮点 | 预览 |
|---|---|---|---|
| [china-dashboard-extrude-flylines.html](./templates/china-dashboard-extrude-flylines.html) | Three.js | DataV 中国省界立体挤出、发光轮廓、OD 飞线、**光墙（电子围栏）**、**省市下钻爆裂重组与主题溶解转场**、PNG/WebM 导出 | ![中国省份立体挤出与飞线大屏](./gallery/china-dashboard-extrude-flylines.png) |
| [bars-heatmap-province.html](./templates/bars-heatmap-province.html) | Three.js | **2016–2026 年度时间轴动态播放**、3D 柱状、热力图、涟漪散点 4 模式切换、省域下钻、PNG/WebM 导出 | ![省域 3D 柱状热力时间轴地图](./gallery/bars-heatmap-province.png) |
| [world-globe-flylines.html](./templates/world-globe-flylines.html) | Three.js | 点阵/实景双模式 3D 地球、**自转云层**、**UTC 昼夜晨昏线滑块**、**卫星轨道与扫描锥**、**径向 3D 城市柱**、大圆航线 | ![全球 3D 地球航线与卫星轨道](./gallery/world-globe-flylines.png) |

### 智慧城市与地下轨交（2 套）

| 模板 | 引擎栈 | 核心亮点 | 预览 |
|---|---|---|---|
| [threejs-city-twin.html](./templates/threejs-city-twin.html) | Three.js | 330+ 建筑程序化 CBD、**建筑生长**、**垂直/径向扫光**、**程序化夜景窗灯**、**道路流光**、**电子围栏**、**雷达扫描**与**动态天气** | ![智慧城市 CBD 数字孪生](./gallery/threejs-city-twin.png) |
| [transit-network-3d.html](./templates/transit-network-3d.html) | Three.js | 半透明地表路网 + **6 条多层深度地下轨网（`-12m` 至 `-28m`）**、42 站、8 座垂直换乘光柱、**28 辆实时运行列车**、跨深度路径规划 | ![3D 地下轨道交通与立体换乘](./gallery/transit-network-3d.png) |

### 真实地理与 GIS 分析（3 套）

| 模板 | 引擎栈 | 核心亮点 | 预览 |
|---|---|---|---|
| [maplibre-3d-city.html](./templates/maplibre-3d-city.html) | MapLibre GL | OpenFreeMap 按建筑高度挤出的真实 3D 城市、Terrarium 地形、上海/深圳地标自动巡航、实时切换底图样式 | ![实景 3D 城市建筑与地形底图](./gallery/maplibre-3d-city.png) |
| [deckgl-trips-hexagon.html](./templates/deckgl-trips-hexagon.html) | MapLibre + deck.gl | 高性能 GPU `TripsLayer` 流动轨迹、3D `HexagonLayer` 蜂窝聚合、`ArcLayer` OD 弧线与时间轴控制 | ![海量轨迹动画与 3D 六边形聚合](./gallery/deckgl-trips-hexagon.png) |
| [cesium-terrain.html](./templates/cesium-terrain.html) | CesiumJS（免 Token） | 珠峰真实高程 Terrarium 地形、Esri 卫星影像、动态航迹飞行、**实时日照阴影**、**等高线/分层设色**、**3D 视域通视分析** | ![真实全球地形与 GIS 视域分析](./gallery/cesium-terrain.png) |

### 科学测绘与海洋（3 套）

| 模板 | 引擎栈 | 核心亮点 | 预览 |
|---|---|---|---|
| [wind-flow-map.html](./templates/wind-flow-map.html) | Three.js | **3D 全球地球 + 中国近海双视角气象风场**、3,600+ 速度着色粒子拖尾、台风气旋涡旋演化与鼠标实时风速探针 | ![3D 气象风场与台风粒子流场](./gallery/wind-flow-map.png) |
| [lidar-pointcloud-map.html](./templates/lidar-pointcloud-map.html) | Three.js | **单次 Draw Call 28 万 GPU 彩色激光点云**、滨江城市 / 张家界天门山双场景、**高程 / 地物分类 / 反射强度着色**、**无人机扫面与高程剖切** | ![机载 LiDAR 28 万激光点云测绘](./gallery/lidar-pointcloud-map.png) |
| [ocean-bathymetry-map.html](./templates/ocean-bathymetry-map.html) | Three.js | **印太海底水深剖面**（马里亚纳 / 琉球 / 爪哇海沟与海岭）+ `world-atlas` 真实海岸线、**海面透明剥离着色器**、**20 艘动态货轮**、实时声呐测深 | ![3D 海洋水深地形与远洋航运](./gallery/ocean-bathymetry-map.png) |

### 创意手工与风格化地图（5 套）

| 模板 | 引擎栈 | 核心亮点 | 预览 |
|---|---|---|---|
| [diorama-craft-map.html](./templates/diorama-craft-map.html) | Three.js | DataV 中国省界一键切换 **剪纸层叠（棉纸切边）**、**黏土微缩（圆润柔和）**、**磨砂晶体（物理折射）** 三种手工材质，内置 **10 处微缩 3D 地标** | ![创意材质微缩地图](./gallery/diorama-craft-map.png) |
| [lowpoly-isometric-island.html](./templates/lowpoly-isometric-island.html) | Three.js | 正交等距低多边形海岛、灯塔与森林、**晴/雨/雪/暴雷动态天气与闪电耦合**、交互兴趣点与卡通/日落主题 | ![低多边形等距岛屿与动态天气](./gallery/lowpoly-isometric-island.png) |
| [hex-game-map.html](./templates/hex-game-map.html) | Three.js | 轴向六边形策略战棋地图、多生物群落实例化渲染、点击起终点实时 A* 寻路、领土边界与战争迷雾 | ![六边形策略棋盘与 A* 寻路](./gallery/hex-game-map.png) |
| [voxel-map.html](./templates/voxel-map.html) | Three.js | `InstancedMesh` 96×96 体素地形、昼夜光照循环、村庄与树木，并支持一键切换真实中国省界体素化 | ![体素世界与真实中国体素化](./gallery/voxel-map.png) |
| [vintage-paper-map.html](./templates/vintage-paper-map.html) | Three.js | 浮雕做旧撕边羊皮纸丝绸之路地图、手绘地标与罗盘玫瑰，一键切换 **复古羊皮纸 / 水墨丹青 / 工程蓝图** | ![羊皮纸复古水墨与工程蓝图](./gallery/vintage-paper-map.png) |

## 主题与可复用特效模块

### 16 套视觉主题（`themes/themes.json`）

| 适用场景 / 氛围 | 主题键名 |
|---|---|
| 政务 / 企业指挥大屏、运维监控 | `tech-blue`、`aurora`、`dark-elegant`、`hologram` |
| 游戏、科幻、前沿技术展示 | `cyberpunk`、`hologram`、`hex-game`、`voxel` |
| 商业报告、数据新闻、PPT 与浅色 UI | `minimal-light`、`forest-nature`、`blueprint` |
| 文旅导览、轻量化展示与风格化场景 | `low-poly`、`toon`、`voxel`、`sunset-warm` |
| 历史叙事与真实地理测绘 | `vintage-paper`、`ink-wash`、`satellite` |

### 7 个 Metal 安全特效模块（`snippets/`）

可直接内联进单文件 HTML，或在现代前端构建项目中按需引入：

| 模块 | 导出接口 | 功能说明 |
|---|---|---|
| [`lightwall.js`](./snippets/lightwall.js) | `createLightWall` | 沿边界生成的垂直发光光墙与向上流动波纹 |
| [`city-effects.js`](./snippets/city-effects.js) | `patchBuildingShader`、`createRoadFlow`、`createRadarSector`、`animateBuildingGrowth` | 程序化夜景窗灯、建筑垂直/径向扫光、道路流光、雷达扇区与建筑生长动画 |
| [`timeline.js`](./snippets/timeline.js) | `createTimeline`、`lerpValues` | 关键帧播放、拖拽、循环停顿与平滑插值 |
| [`weather.js`](./snippets/weather.js) | `createWeatherSystem` | 晴/雨/雪/暴雷天气粒子、闪电瞬时光照与雾效联动 |
| [`windfield.js`](./snippets/windfield.js) | `createGridSampler`、`createWindTrails` | 适配 3D 地球与平面地图的速度着色风场粒子拖尾 |
| [`transitions.js`](./snippets/transitions.js) | `createDissolvePass`、`explodeRegions`、`initAssembleOffsets` | 主题切换噪声溶解与区域下钻爆裂/重组过渡 |
| [`recorder.js`](./snippets/recorder.js) | `createMapRecorder` | 一键导出 PNG 截图与基于 `MediaRecorder` 的 WebM 视频录屏 |

## GeoJSON CLI

[`scripts/geojson_tools.py`](./scripts/geojson_tools.py) 为零第三方依赖的 Python 3.8+ 数据工具，用于拉取行政边界、抽稀几何与关联业务 CSV 指标：

```bash
# 从阿里云 DataV GeoAtlas 拉取全国省界或广东省市界
python3 3dmap/scripts/geojson_tools.py fetch 100000 --full -o china.json
python3 3dmap/scripts/geojson_tools.py fetch 440000 --full -o guangdong.json

# Douglas-Peucker 抽稀边界并查看包围盒与行政区清单
python3 3dmap/scripts/geojson_tools.py simplify china.json china.min.json --tolerance 0.01
python3 3dmap/scripts/geojson_tools.py bbox guangdong.json
python3 3dmap/scripts/geojson_tools.py list china.json

# CSV 经纬度转 GeoJSON 点集，或按名称/adcode 模糊关联指标字段
python3 3dmap/scripts/geojson_tools.py csv2geojson pois.csv pois.geojson --lng lon --lat lat
python3 3dmap/scripts/geojson_tools.py join china.json gdp.csv --key name --field gdp -o china_gdp.json
```

> [!TIP]
> 输入或输出路径传入 `-` 即可通过 `stdin` / `stdout` 串联管道处理。

## 技术参考与目录结构

| 参考指南 | 涵盖内容 |
|---|---|
| [`references/data-sources.md`](./references/data-sources.md) | DataV 行政区划代码、`world-atlas`、Terrarium DEM 解码公式、免 Token 底图与 CORS 回退 |
| [`references/dataviz-threejs.md`](./references/dataviz-threejs.md) | 墨卡托投影、挤出、描边、飞线、3D 柱状、涟漪、热力图与轨迹 |
| [`references/effects-recipes.md`](./references/effects-recipes.md) | Metal 安全泛光、扫光、光墙、城市场景特效、风场、天气与视频导出 |
| [`references/interaction.md`](./references/interaction.md) | 射线悬停、CSS2D 标签、弹窗、省市下钻、时间轴、镜头飞镜与自动巡航 |
| [`references/geo-maplibre-deckgl.md`](./references/geo-maplibre-deckgl.md) | 免费 MapLibre 样式、3D 建筑、地形、deck.gl 图层与 MapLibre 6 兼容要点 |
| [`references/globe-cesium.md`](./references/globe-cesium.md) | 免 ion Token 的 CesiumJS 初始化、影像、高程、阴影、等高线与 3D 视域分析 |
| [`references/stylized-threejs.md`](./references/stylized-threejs.md) | 正交等距镜头、低多边形地形、六边形网格、体素、卡通描边与羊皮纸水墨 |
| [`references/framework-ports.md`](./references/framework-ports.md) | 将单文件模板移植至 React（R3F / `react-map-gl` / Resium）与 Vue 3（TresJS） |

```text
3dmap/
├── README.md                 # 技能独立说明文档（英文）
├── README.zh-CN.md           # 技能独立说明文档（简体中文）
├── SKILL.md                  # 决策路由表、CDN 版本锁定与 Metal 安全规范
├── index.html                # 本地 16 套模板交互式画廊入口
├── templates/                # 16 套独立单文件 HTML 模板
├── gallery/                  # 16 张 Apple Metal 实机验证预览图（1440×900 @2x）
├── themes/themes.json        # 16 套预设视觉主题 Token
├── snippets/                 # 7 个 Apple Metal 安全可复用 Three.js 特效模块
├── references/               # 8 篇模块化工程参考指南
└── scripts/geojson_tools.py  # 零依赖 Python GeoJSON CLI
```
