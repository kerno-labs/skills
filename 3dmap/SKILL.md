---
name: 3dmap
description: Build rich, beautiful 3D maps of every kind — data-visualization dashboards (China/world GeoJSON extrusion, fly lines, light walls, 3D bars, heatmaps, ripples, timeline playback, drill-down transitions), smart-city digital twins, 3D underground transit/metro networks, real-geography maps (MapLibre 3D buildings, deck.gl trips/hexagons, Cesium globe, terrain, shadows, elevation contours & 3D viewshed analysis), scientific & survey maps (wind/flow fields, airborne LiDAR 280k point clouds, ocean bathymetry & maritime shipping), and stylized/craft maps (papercut/clay/crystal craft dioramas, low-poly isometric, hex strategy, voxel, vintage paper, ink-wash). Ships 16 theme presets, 7 reusable Metal-safe effect snippets, 16 runnable single-file HTML templates with PNG/WebM export, and an interactive local gallery launcher (index.html). Use whenever the user asks for a 3D map, 3D globe, map dashboard/大屏, city digital twin, 3D metro/transit map, LiDAR point cloud, ocean bathymetry, craft diorama, wind/flow map, fly-line/migration map, terrain or GIS analysis view, or a stylized/game map. Triggers - 3D地图, 三维地图, 立体地图, 地图大屏, 数据大屏地图, 飞线图, 迁徙图, 光墙, 电子围栏, 3D地球, 卫星轨道, 城市数字孪生, 智慧城市, 建筑扫光, 道路流光, 3D地铁, 地下管网, 轨道交通, 等高线, 激光点云, LiDAR, 点云测绘, 海洋水深, 海底地形, 远洋航运, 剪纸地图, 黏土地图, 水晶地图, 微缩沙盘, 时间轴地图, 风场地图, 流场粒子, 气象地图, 城市白模, 热力地图, 六边形地图, 体素地图, 等距地图, 低多边形地图, 复古地图, 水墨地图, 视域分析, 3D map, 3D globe, map dashboard, choropleth 3D, flyline, light wall, city digital twin, 3D transit, LiDAR point cloud, ocean bathymetry, craft diorama, wind flow map, timeline map, isometric map, hex map, voxel map, terrain map, viewshed.
---

# 3dmap — 3D Map Builder

Produce a polished, runnable 3D map that matches the user's intent. Default deliverable: **one self-contained HTML file** (ES modules via `<script type="importmap">` + CDN, with any snippet code inlined so the file works standalone when copied anywhere). Only produce React/Vue/Vite code when the user asks — then follow `references/framework-ports.md`.

## Workflow

1. **Classify the request** with the decision table below → pick a *family*, *stack* and *template*.
2. **Pick a theme** from `themes/themes.json` (match the audience; ask only if truly ambiguous). Copy the theme object inline into the HTML — templates expose a `THEME` constant and a theme switcher.
3. **Start from the closest template** in `templates/` — copy it to the user's workspace and adapt data, labels, camera, layers. Never start from scratch when a template is close.
4. **Add layers/effects** by inlining the reusable Metal-safe modules from `snippets/` and following recipes in `references/`.
5. **Data**: load boundaries per `references/data-sources.md`. Accept the user's CSV/JSON/GeoJSON; if none, generate plausible demo data and label it "示例数据".
6. **Verify**: serve over http (`python3 -m http.server`) — `file://` breaks `fetch`. Open in a real GPU browser, check console is clean, confirm zero Bloom black blocks on macOS Metal, take a screenshot if a browser tool is available.

## Decision table

| User intent | Family | Stack | Start template |
|---|---|---|---|
| 省/市/全国 数据大屏, region values, 立体挤出, 飞线, 光墙, 下钻转场 | dataviz | Three.js | `china-dashboard-extrude-flylines.html` |
| Region bars / heatmap / ripples, 时间轴年度动态演进 | dataviz | Three.js | `bars-heatmap-province.html` |
| World / global routes, 3D earth, 航线, 云层, 昼夜, 卫星轨道, 3D 柱状地球 | dataviz/globe | Three.js | `world-globe-flylines.html` |
| 智慧城市, 园区数字孪生, 建筑生长/扫光, 夜景灯光, 道路流光, 电子围栏, 雷达, 天气 | city | Three.js | `threejs-city-twin.html` |
| 3D 地铁/轨交网络, 多层地下隧道, 换乘光柱, 实时列车动画, 跨深度路径规划 | city/transit | Three.js | `transit-network-3d.html` |
| Real streets, OSM 3D buildings, zoomable city basemap, POIs | geo | MapLibre GL | `maplibre-3d-city.html` |
| Large point/trip datasets, GPS trajectories, hexbin aggregation, arcs at scale | geo | MapLibre + deck.gl | `deckgl-trips-hexagon.html` |
| Real terrain, mountains, whole-earth navigation, 日照阴影, 等高线, 3D 视域分析 | geo/globe | CesiumJS | `cesium-terrain.html` |
| 气象风场, 洋流流场, 台风/气旋粒子拖尾, 全球/中国近海风速探测 | science | Three.js | `wind-flow-map.html` |
| 机载 LiDAR 激光点云测绘, 28 万 GPU 点云, 高程/分类/强度设色, 无人机扫描与剖切 | science | Three.js | `lidar-pointcloud-map.html` |
| 3D 海洋水深地形, 海沟/海岭剖面, 海面透明剥离, 远洋货轮航线与实时声呐测深 | science | Three.js | `ocean-bathymetry-map.html` |
| 创意手工材质沙盘, 剪纸层叠 (papercut), 黏土微缩 (clay), 磨砂晶体 (crystal) | stylized/craft | Three.js | `diorama-craft-map.html` |
| Cute / casual / game / tourism illustrative map, isometric island + dynamic weather | stylized | Three.js | `lowpoly-isometric-island.html` |
| Strategy game board, hex tiles, biome map, A* pathfinding | stylized | Three.js | `hex-game-map.html` |
| Minecraft-like, pixel, blocky terrain, real-map voxelization | stylized | Three.js | `voxel-map.html` |
| Old-world, treasure, fantasy, 复古, 手绘, 水墨, 蓝图 | stylized/dataviz | Three.js | `vintage-paper-map.html` |

Picking rules:
- Need **real-world basemap tiles / street-level zoom** → MapLibre (not Three.js).
- Need **Three.js bespoke city shaders (growth, vertical scan, night windows, road glow, light wall, weather)** → `threejs-city-twin.html`.
- Need **subsurface metro / underground transit layers** → `transit-network-3d.html`.
- Need **> ~50k points or trips on a real street basemap** → deck.gl layers (`deckgl-trips-hexagon.html`); **dense 3D survey point cloud with elevation/classification/intensity & slicing** → `lidar-pointcloud-map.html`.
- Need **true elevation / whole-globe streaming / GIS terrain analysis (contours, shadows, viewshed)** → Cesium (`cesium-terrain.html`).
- Need **undersea bathymetry trenches & maritime shipping lanes** → `ocean-bathymetry-map.html`.
- Need **tactile papercut / clay / frosted-crystal craft aesthetic** → `diorama-craft-map.html`.
- Need **full art control / bespoke shaders / dashboard look / wind flow** → Three.js.
- Mixed requests: combine (e.g. MapLibre + deck.gl), or use Three.js and fake the rest.

## Themes (themes/themes.json)

| Audience / mood | Theme keys |
|---|---|
| Government / enterprise 大屏, monitoring, ops | `tech-blue`, `aurora`, `dark-elegant`, `hologram` |
| Young / gaming / tech marketing | `cyberpunk`, `hologram`, `hex-game`, `voxel` |
| Business report, PPT, print, light UI | `minimal-light`, `forest-nature`, `blueprint` |
| Kids / tourism / casual | `low-poly`, `toon`, `voxel` |
| Culture / history / storytelling | `vintage-paper`, `ink-wash`, `dark-elegant` |
| Realistic / scientific | `satellite`, `forest-nature` |
| Warm / emotional | `sunset-warm` |

Token meaning: `land.top/side` = extrusion cap/wall colors, `border` = outline (+`glow` for bloom), `ramp` = 5-step sequential color scale for values, `accent` = categorical/series colors, `effects` = suggested decorative layers, `postfx` = suggested post-processing.

## Reusable effect snippets (`snippets/`)

All snippets are Metal-safe (no `pow(<=0, y)` or unguarded `fwidth`), theme-token driven, and designed to be copied inline into single-file HTML templates:

| Snippet | Exports | Used in templates |
|---|---|---|
| `snippets/lightwall.js` | `createLightWall` (vertical glowing perimeter curtain + upward wave bands) | `china-dashboard-extrude-flylines.html`, `threejs-city-twin.html` |
| `snippets/city-effects.js` | `patchBuildingShader` (night windows + vertical/radial scan), `createRoadFlow`, `createRadarSector` | `threejs-city-twin.html` |
| `snippets/timeline.js` | `createTimeline`, `lerpValues` (keyframe playback/scrubbing + smoothstep easing) | `bars-heatmap-province.html` |
| `snippets/weather.js` | `createWeatherSystem` (clear/rain/snow/storm, lightning flashes, fog coupling) | `threejs-city-twin.html`, `lowpoly-isometric-island.html` |
| `snippets/windfield.js` | `createGridSampler`, `createWindTrails` (advected speed-colored flow trails on globe or flat map) | `wind-flow-map.html` |
| `snippets/transitions.js` | `createDissolvePass` (theme-switch noise dissolve), `explodeRegions`, `initAssembleOffsets` | `china-dashboard-extrude-flylines.html` |
| `snippets/recorder.js` | `createMapRecorder` (`capturePNG`, `startRecording`/`stopRecording` WebM via `MediaRecorder`) | `china-dashboard`, `bars-heatmap`, `world-globe`, `threejs-city-twin`, `wind-flow-map` |

## Layer & effect catalog → where the recipe lives

| Layer / effect | Three.js recipe / snippet | MapLibre/deck.gl | Cesium |
|---|---|---|---|
| Choropleth / value extrusion | `dataviz-threejs.md#extrude` | `fill-extrusion` / `GeoJsonLayer` | `polygon.extrudedHeight` |
| Fly lines / OD arcs | `dataviz-threejs.md#flylines` | `ArcLayer` | polyline + `PolylineGlowMaterial` |
| Light wall / electronic fence | `snippets/lightwall.js`, `effects-recipes.md#light-wall` | — | `wall` entity + gradient material |
| 3D bars (flat & radial globe) | `dataviz-threejs.md#bars`, `world-globe-flylines.html` | `ColumnLayer` | `cylinder` entity |
| Ripple points, labels, popups | `dataviz-threejs.md#ripples`, `interaction.md#labels` | `ScatterplotLayer`, `TextLayer` | `billboard`/`label` |
| Heatmap / hexbin | `dataviz-threejs.md#heatmap` | `HeatmapLayer`, `HexagonLayer` | imagery heat canvas |
| Timeline playback | `snippets/timeline.js`, `interaction.md#timeline` | `TripsLayer` / time filter | `viewer.clock` + `SampledProperty` |
| Trips animation | `dataviz-threejs.md#trails` | `TripsLayer` | `SampledPositionProperty` |
| Wind / ocean-current flow field | `snippets/windfield.js`, `effects-recipes.md#wind-field` | — | custom particle primitive |
| City twin (growth, scan, windows, road flow, radar) | `snippets/city-effects.js`, `effects-recipes.md#city-effects` | `geo-maplibre-deckgl.md#buildings` | `globe-cesium.md#tiles` |
| Scan light, border flow, particles, stars, water, bloom | `effects-recipes.md` | — | `globe-cesium.md#effects` |
| Weather (rain/snow/storm/lightning), day-night, clouds, satellites | `snippets/weather.js`, `effects-recipes.md#weather`, `world-globe-flylines.html` | `geo-maplibre-deckgl.md#sky` | `globe-cesium.md#lighting` |
| Hover/click/drill-down/camera fly/auto tour | `interaction.md` | `geo-maplibre-deckgl.md#interaction` | `globe-cesium.md#camera` |
| Drill-down explode/assemble & theme dissolve | `snippets/transitions.js`, `effects-recipes.md#transitions` | — | — |
| PNG screenshot & WebM video export | `snippets/recorder.js`, `effects-recipes.md#export` | `preserveDrawingBuffer` + `recorder.js` | `recorder.js` |
| GIS analysis (sun shadows, elevation contours, 3D viewshed) | — | hillshade | `globe-cesium.md#gis-analysis` |
| 3D underground transit & multi-depth tunnels | `transit-network-3d.html` | subway layers | 3D Tiles |
| GPU point clouds, bathymetry, craft diorama materials | `lidar-pointcloud-map.html`, `ocean-bathymetry-map.html`, `diorama-craft-map.html` | `PointCloudLayer` | `Cesium3DTileset` |

## Non-negotiable quality bar

- Opens and renders with **zero console errors** and **no API keys** by default (if the user provides a Mapbox/Cesium ion token, use it as an upgrade, never a requirement). Include `<link rel="icon" href="data:,">`.
- `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`, resize handler, `requestAnimationFrame` loop paused on `document.hidden`, and non-negative clamped `dt = Math.max(0, Math.min(..., 0.1))`.
- **macOS Metal / WebGL2 Bloom safety**: NEVER pass `{ type: THREE.HalfFloatType, samples: 4 }` to `EffectComposer` (use default `new EffectComposer(renderer)` and bypass via `renderer.render()` when bloom is off). In GLSL shaders, NEVER call `pow(x, y)` where `x <= 0.0` (use `x * x` for squares or `pow(max(x, 1e-4), y) * step(1e-4, x)`), and NEVER divide by raw `fwidth(q)` (use `max(fwidth(q), vec2(1e-4))`) — a single `NaN` pixel turns `UnrealBloomPass` black on Apple Metal.
- Correct projection: for China use a Mercator centered on the region (`d3-geo` `geoMercator().center([104,36])`) — never plot raw lon/lat as x/y at large scale without projection. For real-geography maps (MapLibre/deck.gl/Cesium), all coordinates must be **WGS84** (values copied from Chinese GCJ-02/BD-09 map services land ~500 m off).
- Dashboard templates must include: title bar, legend (matching `ramp`), tooltip on hover, and a loading state while GeoJSON fetches; fallback message if fetch fails. Escape dynamic strings inserted into `innerHTML` (`esc()`), and guard `localStorage` with `try/catch`.
- Chinese UI text by default (match user language); numbers formatted with `toLocaleString('zh-CN')`.
- Dispose geometries/materials when rebuilding (drill-down) to avoid leaks.
- Keep the file self-contained: inline CSS/JS, CDN-pinned versions (see below).

## Pinned CDN versions (importmap)

```html
<script type="importmap">
{ "imports": {
  "three": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js",
  "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/",
  "d3-geo": "https://cdn.jsdelivr.net/npm/d3-geo@3.1.2/+esm",
  "topojson-client": "https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/+esm"
} }
</script>
```
- MapLibre: `https://cdn.jsdelivr.net/npm/maplibre-gl@6.19.0/dist/maplibre-gl.mjs` (+ `maplibre-gl.css`) — MapLibre 6 ships ES modules only (`import * as maplibregl from ...`, no default export and no UMD `.js` build).
- deck.gl: `https://cdn.jsdelivr.net/npm/deck.gl@9.4.2/dist.min.js` (UMD global `window.deck`). With MapLibre 6, use `new deck.MapboxOverlay({ interleaved: false, layers })` and avoid MapLibre terrain (deck.gl 9.4.2 reads removed MapLibre internals in `interleaved: true` / terrain mode). For true layer interleaving (`beforeId` / building occlusion), pin `maplibre-gl@5.24.1`.
- Cesium: `https://cdn.jsdelivr.net/npm/cesium@1.147.0/Build/Cesium/Cesium.js` (+ `Widgets/widgets.css`). Always pass an explicit non-ion `baseLayer` (and disable `baseLayerPicker`/`geocoder`) so `Viewer` never attempts to contact Cesium ion.

## Files

- `index.html` — interactive local gallery launcher (`http://localhost:8080/`) with category filters, search, stack filter, thumbnails, and 1-click launch for all 16 templates.
- `templates/` — 16 runnable single-file HTML references (see decision table). `gallery/` has real-Apple-Metal-GPU-verified screenshots of each.
- `snippets/` — 7 reusable Metal-safe effect modules (`lightwall.js`, `city-effects.js`, `timeline.js`, `weather.js`, `windfield.js`, `transitions.js`, `recorder.js`).
- `themes/themes.json` — 16 theme token sets.
- `references/data-sources.md` — GeoJSON URLs (DataV adcode, world-atlas), user data shapes, CORS fallback.
- `references/dataviz-threejs.md` — projection, extrusion, fly lines, bars, ripples, heatmap, trails.
- `references/effects-recipes.md` — bloom, scan light, border flow, light wall, city effects, wind field, particles, stars, water, weather, day-night, transitions, export.
- `references/interaction.md` — raycast hover, tooltip/labels, drill-down, timeline playback, camera fly, auto tour.
- `references/geo-maplibre-deckgl.md` — free styles, 3D buildings, terrain, deck.gl layers, interleaving.
- `references/globe-cesium.md` — token-free Cesium setup, imagery, terrain, entities, camera, lighting, GIS analysis (shadows, contours, 3D viewshed).
- `references/stylized-threejs.md` — isometric, low-poly, hex grid, voxel, toon/outline, paper & ink styles, procedural terrain.
- `references/framework-ports.md` — porting templates to React (R3F / react-map-gl) and Vue 3.
- `scripts/` — data helpers (`geojson_tools.py`: fetch, simplify, bbox, list, csv2geojson, join).
