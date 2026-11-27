# kerno-labs-skills

Reusable AI agent skills built by Kerno Labs.

## Skills

### [`3dmap`](./3dmap/SKILL.md) — Rich 3D Map Builder

A full-spectrum 3D map skill covering **data-visualization dashboards**, **smart-city digital twins**, **atmospheric wind/flow fields**, **real-geography 3D cities & GIS terrain analysis**, and **stylized/game maps**, with **16 visual themes**, **7 reusable Metal-safe effect snippets**, **12 zero-API-key single-file HTML templates**, **8 technical reference guides**, and a **dependency-free GeoJSON CLI**.

#### Quick preview

Start a local server (required because browsers block `fetch()` over `file://`):

```bash
python3 -m http.server 8080 -d 3dmap
# Open http://localhost:8080/templates/<template>.html
```

#### Templates & Gallery

| Template | Family / Stack | Highlights | Preview |
|---|---|---|---|
| [china-dashboard-extrude-flylines.html](./3dmap/templates/china-dashboard-extrude-flylines.html) | Data-viz · Three.js | DataV GeoJSON 3D extrusion, glowing borders, OD fly lines, **light wall (光墙)**, **drill-down explode/assemble & theme dissolve transitions**, PNG/WebM export | ![China Dashboard](./3dmap/gallery/china-dashboard-extrude-flylines.png) |
| [threejs-city-twin.html](./3dmap/templates/threejs-city-twin.html) | City Twin · Three.js | Procedural 330+ building CBD, **building growth**, **vertical/radial scan**, **procedural night windows**, **road light flow**, **electronic fence light wall**, **radar sweep**, **dynamic weather**, PNG/WebM export | ![Three.js City Twin](./3dmap/gallery/threejs-city-twin.png) |
| [bars-heatmap-province.html](./3dmap/templates/bars-heatmap-province.html) | Data-viz · Three.js | **2016–2026 dynamic timeline playback**, 3D bar columns, canvas heatmap, ripple scatter, mode switcher (柱状/热力/散点/组合), drill-down, PNG/WebM export | ![Bars & Heatmap](./3dmap/gallery/bars-heatmap-province.png) |
| [wind-flow-map.html](./3dmap/templates/wind-flow-map.html) | Wind / Flow · Three.js | **Global 3D earth + China coastal dual-view wind field**, 3,600+ speed-colored flow trails, animated typhoons/cyclones, live hover wind speed/direction probe, PNG/WebM export | ![Wind Flow Map](./3dmap/gallery/wind-flow-map.png) |
| [world-globe-flylines.html](./3dmap/templates/world-globe-flylines.html) | Globe · Three.js | Dotted/textured 3D earth, **rotating clouds**, **day/night terminator + UTC slider**, **satellite orbits + scan cones**, **radial 3D city bars**, great-circle fly lines, PNG/WebM export | ![World Globe](./3dmap/gallery/world-globe-flylines.png) |
| [maplibre-3d-city.html](./3dmap/templates/maplibre-3d-city.html) | Real Geo · MapLibre GL | OpenFreeMap 3D buildings by height, terrarium DEM terrain, landmark tour (Shanghai/Shenzhen), live restyling | ![MapLibre 3D City](./3dmap/gallery/maplibre-3d-city.png) |
| [deckgl-trips-hexagon.html](./3dmap/templates/deckgl-trips-hexagon.html) | Real Geo · MapLibre + deck.gl | Animated `TripsLayer`, 3D `HexagonLayer` aggregation, `ArcLayer` OD flows, time scrubber | ![deck.gl Trips & Hex](./3dmap/gallery/deckgl-trips-hexagon.png) |
| [cesium-terrain.html](./3dmap/templates/cesium-terrain.html) | Globe & GIS · CesiumJS (no token) | Real Everest terrarium elevation, Esri imagery, animated flight path, **sun shadows**, **elevation contours / hypsometric ramp**, **3D viewshed / line-of-sight analysis** | ![Cesium Terrain](./3dmap/gallery/cesium-terrain.png) |
| [lowpoly-isometric-island.html](./3dmap/templates/lowpoly-isometric-island.html) | Stylized · Three.js | Orthographic isometric procedural island, low-poly water/trees/lighthouse/clouds, **dynamic weather (clear/rain/snow/storm + lightning)**, interactive pins, toon/sunset themes | ![Low-poly Island](./3dmap/gallery/lowpoly-isometric-island.png) |
| [hex-game-map.html](./3dmap/templates/hex-game-map.html) | Stylized · Three.js | Axial hex strategy board, instanced biomes & settlements, A* pathfinding, fog-of-war, territory borders | ![Hex Game Map](./3dmap/gallery/hex-game-map.png) |
| [voxel-map.html](./3dmap/templates/voxel-map.html) | Stylized · Three.js | Instanced 96×96 voxel world, day-night cycle, village & trees, plus real China DataV voxelization mode | ![Voxel Map](./3dmap/gallery/voxel-map.png) |
| [vintage-paper-map.html](./3dmap/templates/vintage-paper-map.html) | Stylized · Three.js | Embossed parchment Silk Road map, torn edges, illustrated city markers, compass rose, ink-wash (水墨) & blueprint themes | ![Vintage Paper Map](./3dmap/gallery/vintage-paper-map.png) |

#### Built-in Themes (`3dmap/themes/themes.json`)

16 preset design-token sets: `tech-blue`, `cyberpunk`, `minimal-light`, `dark-elegant`, `hologram`, `low-poly`, `toon`, `vintage-paper`, `ink-wash`, `satellite`, `hex-game`, `voxel`, `aurora`, `blueprint`, `forest-nature`, `sunset-warm`.

#### Structure

```text
3dmap/
├── SKILL.md                  # Decision router, CDN versions, Metal safety bar
├── themes/themes.json        # 16 theme token presets
├── snippets/                 # 7 reusable Metal-safe effect modules (lightwall, city-effects, timeline, weather, windfield, transitions, recorder)
├── templates/                # 12 runnable single-file HTML templates (no API keys)
├── references/               # 8 modular engineering guides (Three.js, MapLibre/deck.gl, Cesium, React/Vue)
├── scripts/geojson_tools.py  # Stdlib CLI: fetch, simplify, bbox, list, csv2geojson, join
└── gallery/                  # Real-Metal-GPU-verified preview screenshots
```
