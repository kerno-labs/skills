---
name: 3dmap
description: Build rich, beautiful 3D maps of every kind — data-visualization dashboards (China/world GeoJSON extrusion, fly lines, 3D bars, heatmaps, ripples), real-geography maps (MapLibre 3D buildings, deck.gl trips/hexagons, Cesium globe & terrain), and stylized/game maps (low-poly isometric, hex strategy, voxel, vintage paper, ink-wash). Ships 16 theme presets and runnable single-file HTML templates. Use whenever the user asks for a 3D map, 3D globe, map dashboard/大屏, geo visualization, fly-line/migration map, terrain or city 3D view, or a stylized/game map. Triggers - 3D地图, 三维地图, 立体地图, 地图大屏, 数据大屏地图, 飞线图, 迁徙图, 3D地球, 数字孪生地图, 城市白模, 热力地图, 六边形地图, 体素地图, 等距地图, 低多边形地图, 复古地图, 水墨地图, 3D map, 3D globe, map dashboard, choropleth 3D, flyline, isometric map, hex map, voxel map, terrain map.
---

# 3dmap — 3D Map Builder

Produce a polished, runnable 3D map that matches the user's intent. Default deliverable: **one self-contained HTML file** (ES modules via `<script type="importmap">` + CDN). Only produce React/Vue/Vite code when the user asks — then follow `references/framework-ports.md`.

## Workflow

1. **Classify the request** with the decision table below → pick a *family*, *stack* and *template*.
2. **Pick a theme** from `themes/themes.json` (match the audience; ask only if truly ambiguous). Copy the theme object inline into the HTML — templates expose a `THEME` constant and a theme switcher.
3. **Start from the closest template** in `templates/` — copy it to the user's workspace and adapt data, labels, camera, layers. Never start from scratch when a template is close.
4. **Add layers/effects** using recipes in `references/` (fly lines, bars, ripples, scan light, etc.).
5. **Data**: load boundaries per `references/data-sources.md`. Accept the user's CSV/JSON/GeoJSON; if none, generate plausible demo data and say so.
6. **Verify**: serve over http (`python3 -m http.server`) — `file://` breaks `fetch`. Open in a browser, check console is clean, take a screenshot if a browser tool is available.

## Decision table

| User intent | Family | Stack | Start template |
|---|---|---|---|
| 省/市/全国 数据大屏, region values, 立体挤出, 飞线 | dataviz | Three.js | `china-dashboard-extrude-flylines.html` |
| Region bars / heatmap / ripples per province or city | dataviz | Three.js | `bars-heatmap-province.html` |
| World / global routes, 3D earth, 航线, 贸易流向 | dataviz/globe | Three.js | `world-globe-flylines.html` |
| Real streets, 3D buildings, city digital twin, POIs, zoomable basemap | geo | MapLibre GL | `maplibre-3d-city.html` |
| Large point/trip datasets, GPS trajectories, hexbin aggregation, arcs at scale | geo | MapLibre + deck.gl | `deckgl-trips-hexagon.html` |
| Real terrain, mountains, whole-earth navigation, satellite imagery, flights over terrain | globe | CesiumJS | `cesium-terrain.html` |
| Cute / casual / game / tourism illustrative map, isometric island | stylized | Three.js | `lowpoly-isometric-island.html` |
| Strategy game board, hex tiles, biome map | stylized | Three.js | `hex-game-map.html` |
| Minecraft-like, pixel, blocky terrain | stylized | Three.js | `voxel-map.html` |
| Old-world, treasure, fantasy, 复古, 手绘, 水墨 | stylized/dataviz | Three.js | `vintage-paper-map.html` |

Picking rules:
- Need **real-world basemap tiles / street-level zoom** → MapLibre (not Three.js).
- Need **> ~50k points or trips** → deck.gl layers.
- Need **true elevation / whole-globe streaming** → Cesium.
- Need **full art control / bespoke shaders / dashboard look** → Three.js.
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

## Layer & effect catalog → where the recipe lives

| Layer / effect | Three.js recipe | MapLibre/deck.gl | Cesium |
|---|---|---|---|
| Choropleth / value extrusion | `dataviz-threejs.md#extrude` | `fill-extrusion` / `GeoJsonLayer` | `polygon.extrudedHeight` |
| Fly lines / OD arcs | `dataviz-threejs.md#flylines` | `ArcLayer` | polyline + `PolylineGlowMaterial` |
| 3D bars | `dataviz-threejs.md#bars` | `ColumnLayer` | `cylinder` entity |
| Ripple points, labels, popups | `dataviz-threejs.md#ripples`, `interaction.md#labels` | `ScatterplotLayer`, `TextLayer` | `billboard`/`label` |
| Heatmap / hexbin | `dataviz-threejs.md#heatmap` | `HeatmapLayer`, `HexagonLayer` | imagery heat canvas |
| Trips animation | `dataviz-threejs.md#trails` | `TripsLayer` | `SampledPositionProperty` |
| Scan light, border flow, particles, stars, water, bloom | `effects-recipes.md` | — | `globe-cesium.md#effects` |
| Hover/click/drill-down/camera fly/auto tour | `interaction.md` | `geo-maplibre-deckgl.md#interaction` | `globe-cesium.md#camera` |
| 3D buildings, roads, water | `stylized-threejs.md#city` | `geo-maplibre-deckgl.md#buildings` | `globe-cesium.md#tiles` |
| Weather, day-night, wind | `effects-recipes.md#weather` | `geo-maplibre-deckgl.md#sky` | `globe-cesium.md#lighting` |

## Non-negotiable quality bar

- Opens and renders with **zero console errors** and **no API keys** by default (if the user provides a Mapbox/Cesium ion token, use it as an upgrade, never a requirement).
- `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`, resize handler, `requestAnimationFrame` loop paused on `document.hidden`.
- Correct projection: for China use a Mercator centered on the region (`d3-geo` `geoMercator().center([104,36])`) — never plot raw lon/lat as x/y at large scale without projection. For real-geography maps (MapLibre/deck.gl/Cesium), all coordinates must be **WGS84** (values copied from Chinese GCJ-02/BD-09 map services land ~500 m off).
- Dashboard templates must include: title bar, legend (matching `ramp`), tooltip on hover, and a loading state while GeoJSON fetches; fallback message if fetch fails.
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

- `templates/` — 10 runnable references (see table). `gallery/` has screenshots of each.
- `themes/themes.json` — 16 theme token sets.
- `references/data-sources.md` — GeoJSON URLs (DataV adcode, world-atlas), user data shapes, CORS fallback.
- `references/dataviz-threejs.md` — projection, extrusion, fly lines, bars, ripples, heatmap, trails.
- `references/effects-recipes.md` — bloom, scan light, border flow, particles, stars, water, weather, day-night.
- `references/interaction.md` — raycast hover, tooltip/labels, drill-down, camera fly, auto tour.
- `references/geo-maplibre-deckgl.md` — free styles, 3D buildings, terrain, deck.gl layers, interleaving.
- `references/globe-cesium.md` — token-free Cesium setup, terrain, entities, camera, lighting.
- `references/stylized-threejs.md` — isometric, low-poly, hex grid, voxel, toon/outline, paper & ink styles, procedural terrain.
- `references/framework-ports.md` — porting templates to React (R3F / react-map-gl) and Vue 3.
- `scripts/` — data helpers (`geojson_tools.py`: simplify, bbox, adcode lookup, CSV→GeoJSON).
