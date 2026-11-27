# Data sources

## China administrative boundaries — Aliyun DataV GeoAtlas

Base: `https://geo.datav.aliyun.com/areas_v3/bound/`

| URL | Content |
|---|---|
| `100000_full.json` | All provinces of China (with `adcode`, `name`, `center`, `centroid`, `childrenNum`) |
| `100000.json` | China outline only (no children) |
| `{adcode}_full.json` | Children of a region, e.g. `440000_full.json` = cities of Guangdong, `440100_full.json` = districts of Guangzhou |
| `{adcode}.json` | Outline of a single region |

Feature properties: `adcode` (number), `name`, `center` `[lng,lat]`, `centroid` `[lng,lat]`, `childrenNum`, `level` (`province`/`city`/`district`), `parent.adcode`.

Notes:
- `100000_full.json` contains a feature with `adcode: "100000_JD"` (South China Sea nine-dash box) — render as border lines only, not extruded land; skip it in value joins.
- Drill-down: on click, if `childrenNum > 0` fetch `${adcode}_full.json`; otherwise stop.
- Common adcodes: Beijing 110000, Shanghai 310000, Guangdong 440000, Zhejiang 330000, Sichuan 510000, Hubei 420000, Shenzhen 440300, Hangzhou 330100, Chengdu 510100.
- CORS: DataV normally serves `Access-Control-Allow-Origin: *`. If it fails (corporate network/referer block), show a fallback message and let the user drop a local GeoJSON file (all dashboard templates implement `<input type=file>` / drag-drop fallback).
- Always fetch over http(s); `file://` pages can't fetch.

## World

| URL | Content |
|---|---|
| `https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json` | TopoJSON countries (small, good for globes) |
| `https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json` | More detail |
| `https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-110m.json` | Land only |

Convert: `topojson.feature(topo, topo.objects.countries)` → GeoJSON FeatureCollection. Country ids are ISO 3166-1 numeric strings (`"156"` China, `"840"` USA); names in `properties.name`.

## Basemap tiles (no token)

| Use | Source |
|---|---|
| MapLibre vector style (light/dark/voyager) | `https://basemaps.cartocdn.com/gl/positron-gl-style/style.json`, `dark-matter-gl-style`, `voyager-gl-style` |
| MapLibre vector with building heights | OpenFreeMap `https://tiles.openfreemap.org/styles/liberty` (has `building` layer with `render_height`) |
| Raster DEM terrain (terrarium) | `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png` (encoding `terrarium`, maxzoom 15; decode RGB in Three.js via `meters = (R * 256 + G + B / 256) - 32768`, always provide a deterministic procedural fallback) |
| Satellite raster | Esri World Imagery `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}` (attribution required) |
| Earth textures for Three.js globe | `https://cdn.jsdelivr.net/npm/three-globe@2.45.0/example/img/earth-blue-marble.jpg`, `earth-night.jpg`, `earth-topology.png` |

Always keep attribution visible (© OpenStreetMap contributors, CARTO, Esri, etc.).

## User data shapes

Accept any of these and normalize:

```js
// Region values (choropleth / extrude / bars)
[{ name: '广东省', value: 12900 }]            // join by name (strip 省/市/自治区 suffix for fuzzy match)
[{ adcode: 440000, value: 12900 }]            // preferred join key
// Points (ripples / heatmap / hexbin)
[{ name: '深圳', lng: 114.06, lat: 22.54, value: 80 }]
// OD flows (fly lines / arcs)
[{ from: [116.40, 39.90], to: [121.47, 31.23], value: 50 }]   // or from/to as city names with a lookup
// Trips
[{ path: [[lng,lat],...], timestamps: [t0, t1, ...] }]
```

CSV with `lng,lat` columns → use `scripts/geojson_tools.py csv2geojson`.

Name matching helper:
```js
const norm = s => s.replace(/(省|市|自治区|特别行政区|壮族|回族|维吾尔|地区|盟)$/g, '').replace(/(壮族|回族|维吾尔)/g, '');
```

## Demo data

When the user gives no data, generate deterministic pseudo-random values (seeded) per feature so screenshots are stable, and label the UI "示例数据".
