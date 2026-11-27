<div align="center">

# 3dmap — Full-Spectrum 3D Map Builder

**An AI agent skill and 16-template interactive library for building production-grade 3D maps with zero API keys.**

English | [简体中文](./README.zh-CN.md) · [Repository Home](../README.md) · [Agent Spec (`SKILL.md`)](./SKILL.md)

[Overview](#overview) · [Quick Start](#quick-start) · [Templates & Gallery](#templates-and-gallery-16) · [Themes & Snippets](#themes-and-reusable-snippets) · [GeoJSON CLI](#geojson-cli) · [Architecture](#references-and-structure)

</div>

---

<table>
  <tr>
    <td width="50%"><a href="./templates/threejs-city-twin.html"><img src="./gallery/threejs-city-twin.png" alt="Smart City CBD Digital Twin" /></a></td>
    <td width="50%"><a href="./templates/transit-network-3d.html"><img src="./gallery/transit-network-3d.png" alt="3D Underground Transit & Interchange Network" /></a></td>
  </tr>
  <tr>
    <td width="50%"><a href="./templates/lidar-pointcloud-map.html"><img src="./gallery/lidar-pointcloud-map.png" alt="Airborne LiDAR 280k GPU Point Cloud" /></a></td>
    <td width="50%"><a href="./templates/diorama-craft-map.html"><img src="./gallery/diorama-craft-map.png" alt="Craft Diorama Map (Papercut / Clay / Crystal)" /></a></td>
  </tr>
</table>

## Overview

`3dmap` equips AI coding agents with everything needed to design, generate, and verify rich 3D maps across **Three.js**, **MapLibre GL**, **deck.gl**, and **CesiumJS**:

- **Zero API keys by default** — ships with open data sources (Aliyun DataV GeoAtlas, `world-atlas`, AWS/Mapzen Terrarium DEM, OpenFreeMap, Esri World Imagery) plus deterministic offline fallbacks and local GeoJSON drag-and-drop.
- **Self-contained single-file deliverables** — every template runs standalone via pinned CDN `<script type="importmap">` with zero build step (React / Vue 3 / Vite porting patterns live in [`references/framework-ports.md`](./references/framework-ports.md)).
- **Apple Metal / WebGL2 verified** — all 16 templates and 7 reusable effect snippets are tested on real macOS Metal GPU hardware with zero console errors, zero bloom black-block artifacts, DPR capped at `2`, and `document.hidden` pause support.
- **Interactive export & theming** — 16 curated visual themes (`themes/themes.json`) plus built-in PNG screenshot and WebM video recording across Three.js showcase templates.

> [!IMPORTANT]
> **macOS Metal Bloom Safety**: Every Three.js template uses the default `new EffectComposer(renderer)` (never `HalfFloatType` with `samples: 4`), bypasses the composer when bloom is disabled on light themes, and guards GLSL `pow()` / `fwidth()` / `atan()` calls against `NaN` propagation.

## Quick Start

### 1. Launch the Local Interactive Gallery

Run a local HTTP server from the repository root:

```bash
python3 -m http.server 8080 -d 3dmap
```

Open [http://localhost:8080/](http://localhost:8080/) to browse [`index.html`](./index.html) with category tabs, engine filters, live search (`/`), dark/light mode toggle, and 1-click launch for all 16 templates.

> [!NOTE]
> Always open templates over `http://` rather than `file://` so browser CORS rules allow fetching GeoJSON boundaries and Terrarium DEM tiles. For MapLibre, deck.gl, and CesiumJS maps, supply coordinates in **WGS84** (coordinates copied from GCJ-02 / BD-09 services are offset by ~500 m).

### 2. Install & Trigger via an AI Coding Agent

Install just `3dmap` via the Skills CLI:

```bash
npx skills add kerno-labs/skills --skill 3dmap
```

Once installed, describe the map you want—`SKILL.md` routes your request to the right family, stack, theme, and starting template:

```text
Build a 3D China sales dashboard with extruded provinces, glowing light wall, OD fly lines, and province drill-down.
Create a 3D underground metro network map with multi-depth tunnels, glowing transfer hubs, and live animated trains.
Generate a tactile papercut / clay / frosted-crystal craft diorama map of China with miniature 3D landmarks.
```

## Templates and Gallery (16)

All 16 templates live flat in [`templates/`](./templates/) with matching real-Metal-GPU-verified screenshots in [`gallery/`](./gallery/).

### Data Visualization Dashboards (3)

| Template | Stack | Highlights | Preview |
|---|---|---|---|
| [china-dashboard-extrude-flylines.html](./templates/china-dashboard-extrude-flylines.html) | Three.js | DataV GeoJSON 3D extrusion, glowing borders, OD fly lines, **light wall (光墙)**, **drill-down explode/assemble & theme dissolve**, PNG/WebM export | ![China Dashboard](./gallery/china-dashboard-extrude-flylines.png) |
| [bars-heatmap-province.html](./templates/bars-heatmap-province.html) | Three.js | **2016–2026 timeline playback**, 3D bars, canvas heatmap, ripple scatter, 4-mode switcher, province drill-down, PNG/WebM export | ![Bars & Heatmap](./gallery/bars-heatmap-province.png) |
| [world-globe-flylines.html](./templates/world-globe-flylines.html) | Three.js | Dotted/textured 3D Earth, **rotating clouds**, **day/night terminator + UTC slider**, **satellite orbits + scan cones**, **radial 3D city bars**, great-circle fly lines | ![World Globe](./gallery/world-globe-flylines.png) |

### Smart City and Underground Transit (2)

| Template | Stack | Highlights | Preview |
|---|---|---|---|
| [threejs-city-twin.html](./templates/threejs-city-twin.html) | Three.js | 330+ building procedural CBD, **building growth**, **vertical/radial scan**, **procedural night windows**, **road light flow**, **electronic fence**, **radar sweep**, **dynamic weather** | ![Three.js City Twin](./gallery/threejs-city-twin.png) |
| [transit-network-3d.html](./templates/transit-network-3d.html) | Three.js | Translucent surface street grid + **6 multi-depth underground metro lines (`-12m` to `-28m`)**, 42 stations, 8 glowing interchange columns, **28 animated trains**, cross-depth route planner | ![3D Transit Network](./gallery/transit-network-3d.png) |

### Real-World Geography and GIS Analysis (3)

| Template | Stack | Highlights | Preview |
|---|---|---|---|
| [maplibre-3d-city.html](./templates/maplibre-3d-city.html) | MapLibre GL | OpenFreeMap 3D buildings by height, Terrarium DEM terrain, landmark tour (Shanghai / Shenzhen), live basemap restyling | ![MapLibre 3D City](./gallery/maplibre-3d-city.png) |
| [deckgl-trips-hexagon.html](./templates/deckgl-trips-hexagon.html) | MapLibre + deck.gl | High-volume GPU `TripsLayer` trajectories, 3D `HexagonLayer` aggregation, `ArcLayer` OD flows, time scrubber | ![deck.gl Trips & Hex](./gallery/deckgl-trips-hexagon.png) |
| [cesium-terrain.html](./templates/cesium-terrain.html) | CesiumJS (no token) | Real Everest Terrarium elevation, Esri satellite imagery, animated flight path, **sun shadows**, **elevation contours / hypsometric ramp**, **3D viewshed / line-of-sight analysis** | ![Cesium Terrain](./gallery/cesium-terrain.png) |

### Scientific and Survey Maps (3)

| Template | Stack | Highlights | Preview |
|---|---|---|---|
| [wind-flow-map.html](./templates/wind-flow-map.html) | Three.js | **Global 3D Earth + China coastal dual-view wind field**, 3,600+ speed-colored flow trails, animated typhoons/cyclones, live hover wind probe | ![Wind Flow Map](./gallery/wind-flow-map.png) |
| [lidar-pointcloud-map.html](./templates/lidar-pointcloud-map.html) | Three.js | **280,000-point single-draw-call GPU LiDAR cloud**, waterfront city + Zhangjiajie DEM scenes, **elevation / ASPRS classification / intensity** coloring, **UAV laser swath & elevation slicing** | ![LiDAR Point Cloud](./gallery/lidar-pointcloud-map.png) |
| [ocean-bathymetry-map.html](./templates/ocean-bathymetry-map.html) | Three.js | **Indo-Pacific 3D bathymetry** (Mariana / Ryukyu / Java Trenches & ridges) + `world-atlas` coastlines, **peelable translucent ocean shader**, isobaths, **20 animated vessels**, live sonar depth probe | ![Ocean Bathymetry](./gallery/ocean-bathymetry-map.png) |

### Stylized & Craft Diorama Maps (5)

| Template | Stack | Highlights | Preview |
|---|---|---|---|
| [diorama-craft-map.html](./templates/diorama-craft-map.html) | Three.js | Real DataV China provinces with **3 live craft materials**: **Layered Papercut (剪纸)**, **Clay Diorama (黏土)**, **Frosted Crystal (磨砂晶体)**, plus **10 miniature 3D landmarks** | ![Diorama Craft Map](./gallery/diorama-craft-map.png) |
| [lowpoly-isometric-island.html](./templates/lowpoly-isometric-island.html) | Three.js | Orthographic isometric procedural island, low-poly water/trees/lighthouse/clouds, **dynamic weather (clear/rain/snow/storm + lightning)**, interactive pins | ![Low-poly Island](./gallery/lowpoly-isometric-island.png) |
| [hex-game-map.html](./templates/hex-game-map.html) | Three.js | Axial hex strategy board, instanced biomes & settlements, A* pathfinding, fog-of-war, territory borders | ![Hex Game Map](./gallery/hex-game-map.png) |
| [voxel-map.html](./templates/voxel-map.html) | Three.js | Instanced 96×96 voxel world, day-night cycle, village & trees, plus real China DataV voxelization mode | ![Voxel Map](./gallery/voxel-map.png) |
| [vintage-paper-map.html](./templates/vintage-paper-map.html) | Three.js | Embossed parchment Silk Road map, torn edges, illustrated city markers, compass rose, **ink-wash (水墨)** & **blueprint** themes | ![Vintage Paper Map](./gallery/vintage-paper-map.png) |

## Themes and Reusable Snippets

### 16 Theme Token Presets (`themes/themes.json`)

| Audience / Mood | Theme Keys |
|---|---|
| Government / enterprise dashboards & operations | `tech-blue`, `aurora`, `dark-elegant`, `hologram` |
| Gaming, sci-fi & developer showcases | `cyberpunk`, `hologram`, `hex-game`, `voxel` |
| Editorial, reports, PPT & light UI | `minimal-light`, `forest-nature`, `blueprint` |
| Casual, tourism & stylized scenes | `low-poly`, `toon`, `voxel`, `sunset-warm` |
| Culture, history & realistic GIS | `vintage-paper`, `ink-wash`, `satellite` |

### 7 Reusable Metal-Safe Effect Modules (`snippets/`)

Designed to be copied inline into standalone HTML files or imported in bundled apps:

| Module | Exports | Purpose |
|---|---|---|
| [`lightwall.js`](./snippets/lightwall.js) | `createLightWall` | Vertical glowing perimeter curtain with animated upward wave bands |
| [`city-effects.js`](./snippets/city-effects.js) | `patchBuildingShader`, `createRoadFlow`, `createRadarSector`, `animateBuildingGrowth` | Procedural night windows, vertical/radial scan, animated road light flow, radar sweep, building growth |
| [`timeline.js`](./snippets/timeline.js) | `createTimeline`, `lerpValues` | Keyframe playback, scrubbing, loop/end-hold, and smoothstep interpolation |
| [`weather.js`](./snippets/weather.js) | `createWeatherSystem` | Dynamic clear / rain / snow / storm particles, lightning flashes, and fog coupling |
| [`windfield.js`](./snippets/windfield.js) | `createGridSampler`, `createWindTrails` | Advected speed-colored flow trails on a 3D globe or planar map |
| [`transitions.js`](./snippets/transitions.js) | `createDissolvePass`, `explodeRegions`, `initAssembleOffsets` | Noise-dissolve theme switch and drill-down region explode/assemble motion |
| [`recorder.js`](./snippets/recorder.js) | `createMapRecorder` | One-click PNG screenshot capture and WebM video recording via `MediaRecorder` |

## GeoJSON CLI

[`scripts/geojson_tools.py`](./scripts/geojson_tools.py) is a zero-dependency Python 3.8+ standard-library helper for preparing administrative boundaries and joining business metrics:

```bash
# Download China provinces or Guangdong cities from Aliyun DataV GeoAtlas
python3 3dmap/scripts/geojson_tools.py fetch 100000 --full -o china.json
python3 3dmap/scripts/geojson_tools.py fetch 440000 --full -o guangdong.json

# Simplify polygon rings with Douglas-Peucker (degrees) and inspect bounds/features
python3 3dmap/scripts/geojson_tools.py simplify china.json china.min.json --tolerance 0.01
python3 3dmap/scripts/geojson_tools.py bbox guangdong.json
python3 3dmap/scripts/geojson_tools.py list china.json

# Convert CSV coordinates to GeoJSON points, or fuzzy-join a CSV metric onto regions
python3 3dmap/scripts/geojson_tools.py csv2geojson pois.csv pois.geojson --lng lon --lat lat
python3 3dmap/scripts/geojson_tools.py join china.json gdp.csv --key name --field gdp -o china_gdp.json
```

> [!TIP]
> Pass `-` as an input or output path to pipe GeoJSON through `stdin` / `stdout`.

## References and Structure

| Reference Guide | Covers |
|---|---|
| [`references/data-sources.md`](./references/data-sources.md) | DataV adcodes, `world-atlas`, Terrarium DEM decoding, free basemaps, CORS fallback |
| [`references/dataviz-threejs.md`](./references/dataviz-threejs.md) | Mercator projection, extrusion, borders, fly lines, 3D bars, ripples, heatmaps, trails |
| [`references/effects-recipes.md`](./references/effects-recipes.md) | Metal-safe bloom, scan lights, light walls, city effects, wind fields, weather, export |
| [`references/interaction.md`](./references/interaction.md) | Raycast hover, CSS2D labels, tooltips, drill-down, timeline playback, camera fly & tours |
| [`references/geo-maplibre-deckgl.md`](./references/geo-maplibre-deckgl.md) | Token-free MapLibre styles, 3D buildings, terrain, deck.gl layers, MapLibre 6 compatibility |
| [`references/globe-cesium.md`](./references/globe-cesium.md) | Token-free CesiumJS setup, imagery, Terrarium terrain, shadows, contours, 3D viewshed |
| [`references/stylized-threejs.md`](./references/stylized-threejs.md) | Isometric camera, low-poly terrain, hex grids, voxels, toon shaders, parchment & ink-wash |
| [`references/framework-ports.md`](./references/framework-ports.md) | Porting standalone templates to React (R3F / `react-map-gl` / Resium) and Vue 3 (TresJS) |

```text
3dmap/
├── README.md                 # Skill documentation (English)
├── README.zh-CN.md           # Skill documentation (Simplified Chinese)
├── SKILL.md                  # Decision table, pinned CDN versions, Metal safety rules
├── index.html                # Interactive local gallery launcher (16 templates)
├── templates/                # 16 standalone single-file HTML templates
├── gallery/                  # 16 real-Metal-GPU-verified screenshots (1440×900 @2x)
├── themes/themes.json        # 16 theme token presets
├── snippets/                 # 7 reusable Metal-safe Three.js effect modules
├── references/               # 8 engineering reference guides
└── scripts/geojson_tools.py  # Stdlib GeoJSON CLI
```
