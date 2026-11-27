# Geo maps — MapLibre GL + deck.gl

Real-world basemaps, 3D buildings, terrain, and large-data layers. Template files:
`templates/maplibre-3d-city.html` (buildings, terrain, sky, tour) and
`templates/deckgl-trips-hexagon.html` (TripsLayer, HexagonLayer, ArcLayer, interleaved).

> [!IMPORTANT]
> **MapLibre GL JS 6.x is ESM-only.** `dist/maplibre-gl.js` (UMD) no longer exists — it 404s on jsDelivr.
> Use `dist/maplibre-gl.mjs` with a namespace import (there is no default export):
>
> ```html
> <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/maplibre-gl@6.19.0/dist/maplibre-gl.css" />
> <script type="importmap">
> { "imports": { "maplibre-gl": "https://cdn.jsdelivr.net/npm/maplibre-gl@6.19.0/dist/maplibre-gl.mjs" } }
> </script>
> <script type="module">
>   import * as maplibregl from 'maplibre-gl';
>   const map = new maplibregl.Map({ container: 'map', style: 'https://tiles.openfreemap.org/styles/liberty',
>     center: [121.4985, 31.238], zoom: 15.4, pitch: 62, bearing: -28, maxPitch: 78,
>     pixelRatio: Math.min(devicePixelRatio, 2) });
> </script>
> ```
> The worker (`maplibre-gl-worker.mjs`) is resolved from `import.meta.url` automatically on a CDN — no `setWorkerUrl` needed.
> Bundlers (Vite) need `setWorkerUrl(workerUrl)` with `import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'`.

## Styles (free)

No token needed for any of these:

| Style | URL | Notes |
|---|---|---|
| OpenFreeMap Liberty | `https://tiles.openfreemap.org/styles/liberty` | **Has `building-3d` fill-extrusion** (`render_height`, `render_min_height`). Best for 3D cities. |
| OpenFreeMap Bright / Positron | `https://tiles.openfreemap.org/styles/bright`, `/positron` | Same OpenMapTiles schema. |
| CARTO Dark Matter | `https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json` | Great under deck.gl layers. No 3D buildings layer. |
| CARTO Positron / Voyager | `.../positron-gl-style/style.json`, `.../voyager-gl-style/style.json` | Light basemaps. |
| Esri imagery (raster) | `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}` | Add as `raster` source, attribution required. |

Gotchas:
- **Coordinates must be WGS84.** OSM tiles are WGS84; coordinates copied from 高德/腾讯 (GCJ-02) or 百度 (BD-09) land ~300–600 m off in China. Convert, or snap to OSM features (`queryRenderedFeatures`).
- Liberty quirks (cause console warnings): US shield layers have `null` filters; some POI sprites are missing; `render_height` can be null. Fix by fetching and patching the style before passing it to `Map`:

```js
async function loadStyle(url) {
  const res = await fetch(url); if (!res.ok) throw new Error('HTTP ' + res.status);
  const style = await res.json();
  style.layers = style.layers.filter(l => !/shield/.test(l.id));
  const b = style.layers.find(l => l.id === 'building-3d');
  if (b) Object.assign(b.paint, {
    'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 0],
    'fill-extrusion-base':   ['coalesce', ['get', 'render_min_height'], 0] });
  return style;
}
const map = new maplibregl.Map({ container: 'map', style: await loadStyle(STYLE_URL) /* … */ });
map.on('styleimagemissing', e => { if (!map.hasImage(e.id)) map.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) }); });
```

- Chinese labels: `map.setLayoutProperty(id, 'text-field', ['coalesce', ['get','name:zh'], ['get','name:nonlatin'], ['get','name']])` for every symbol layer that has `text-field`. CJK glyphs render from local fonts (`localIdeographFontFamily`, default `sans-serif`).
- **Restyle any OpenMapTiles style live** (themes) by iterating `map.getStyle().layers` and calling `setPaintProperty` by `type` / `source-layer` / id regex: `background → background-color`, `source-layer: water → fill-color`, `transportation` lines (`/casing/`, `/motorway|trunk|primary/`) → `line-color`, symbols → `text-color` / `text-halo-color`. See `restyleBasemap()` in the city template. Wrap each call in `try/catch`.
- `map.setStyle()` drops custom sources/layers, sky and terrain — re-add them on `style.load`. Prefer restyling paint properties for theme switches.

## Buildings

Liberty already contains `building-3d` (minzoom 14). Recolor by height with the theme ramp:

```js
const STOPS = [0, 30, 80, 200, 400];
const colorExpr = ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 0],
  ...STOPS.flatMap((h, i) => [h, THEME.ramp[i]])];
map.setPaintProperty('building-3d', 'fill-extrusion-color', colorExpr);
map.setPaintProperty('building-3d', 'fill-extrusion-opacity', 0.92);
map.setPaintProperty('building-3d', 'fill-extrusion-vertical-gradient', true);
map.setLayerZoomRange('building-3d', 13, 24);
```

For a style without it (CARTO), add your own on the `openmaptiles`-schema source (OpenFreeMap vector tiles: `https://tiles.openfreemap.org/planet`):

```js
map.addSource('ofm', { type: 'vector', url: 'https://tiles.openfreemap.org/planet' });
map.addLayer({ id: '3d', type: 'fill-extrusion', source: 'ofm', 'source-layer': 'building', minzoom: 14,
  paint: { 'fill-extrusion-color': colorExpr, 'fill-extrusion-height': ['coalesce', ['get','render_height'], 0],
           'fill-extrusion-base': ['coalesce', ['get','render_min_height'], 0], 'fill-extrusion-opacity': 0.9 } }, firstSymbolId);
```

Data "light pillars" / value columns: a `fill-extrusion` of small circle polygons (`circlePolygon([lng,lat], 22m)`) with `fill-extrusion-height: ['get','h']`.
Light: `map.setLight({ anchor: 'viewport', color: THEME.lights.directional[0], intensity: 0.4, position: [1.4, 210, 35] })`.
Stats from real data: `map.queryRenderedFeatures({ layers: ['building-3d'] })` → count / max `render_height`.

## Terrain

Terrarium DEM (AWS, no key). Use **two** raster-dem sources — one for terrain, one for hillshade — otherwise MapLibre warns about shared sources:

```js
const dem = { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
              encoding: 'terrarium', tileSize: 256, maxzoom: 15 };
map.addSource('terrain-dem', dem);
map.addSource('hillshade-dem', { ...dem });
map.addLayer({ id: 'hillshade', type: 'hillshade', source: 'hillshade-dem',
  paint: { 'hillshade-exaggeration': 0.35, 'hillshade-shadow-color': '#000' } }, 'building');
map.setTerrain({ source: 'terrain-dem', exaggeration: 1.4 });   // setTerrain(null) to disable
```

Add attribution: `attributionControl: { customAttribution: 'Terrain © Mapzen/AWS Terrain Tiles' }`. DOM `Marker`s follow terrain automatically.

## Sky

```js
map.setSky({
  'sky-color': '#04173a', 'horizon-color': '#0e4b84', 'fog-color': '#020b1a',
  'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.35, 'atmosphere-blend': 0 });
```

Sky/fog only show when pitched (> ~45°). Set `atmosphere-blend` > 0 for the globe projection halo. Day/night: lerp sky colors + `setLight` intensity, swap basemap colors via the restyle function.

## deck.gl layers

UMD build exposes everything on `window.deck` (verified in 9.4.2: `deck.MapboxOverlay`, `deck.TripsLayer`, `deck.HexagonLayer`, `deck.ArcLayer`, `deck.ScatterplotLayer`, `deck.TextLayer`, `deck.ColumnLayer`, `deck.HeatmapLayer`, `deck.GeoJsonLayer`, `deck.PathLayer`, `deck.Deck`).
Load it as a **classic** script before your module: `<script src="https://cdn.jsdelivr.net/npm/deck.gl@9.4.2/dist.min.js"></script>`.
Under SwiftShader/headless, luma.gl logs harmless `console.debug/warn` lines (`uniform block reflection failed`, `layout for attribute "positions" not present`) for lit layers — not errors.

Colors are `[r,g,b,a]` 0–255: `const rgb = (hex, a) => { const n = parseInt(hex.slice(1), 16); return [n>>16&255, n>>8&255, n&255, a ?? 255]; };`

```js
new deck.TripsLayer({ id: 'trips', data: trips,           // [{ path:[[lng,lat]…], timestamps:[t…], type }]
  getPath: d => d.path, getTimestamps: d => d.timestamps, getColor: d => COLORS[d.type],
  widthMinPixels: 2.5, capRounded: true, jointRounded: true, fadeTrail: true,
  trailLength: 140, currentTime });                         // animate currentTime only

new deck.HexagonLayer({ id: 'hex', data: points, getPosition: d => d,   // [[lng,lat]…]
  radius: 260, coverage: 0.86, extruded: true, elevationScale: 5, upperPercentile: 99.5,
  colorRange: [...THEME.ramp, THEME.highlight].map(c => rgb(c)), pickable: true, autoHighlight: true,
  material: { ambient: 0.6, diffuse: 0.6, shininess: 40 } });
// picking object (9.x): { count, colorValue, elevationValue, position, pointIndices }

new deck.ArcLayer({ id: 'arcs', data: flows, getSourcePosition: d => d.from, getTargetPosition: d => d.to,
  getSourceColor: rgb(THEME.accent[1]), getTargetColor: rgb(THEME.accent[0]),
  getWidth: d => 1 + 5 * d.value / max, getHeight: 0.6, pickable: true });

new deck.TextLayer({ id: 'labels', data: hubs, getPosition: d => d.coord, getText: d => d.name,
  characterSet: 'auto',                                    // REQUIRED for Chinese
  fontFamily: '"PingFang SC","Microsoft YaHei",sans-serif', getSize: 14, getPixelOffset: [0, -18],
  outlineWidth: 3, outlineColor: rgb(THEME.background), fontSettings: { sdf: true } });
```

Gotchas:
- Accessors with constant values that change with theme need `updateTriggers` (e.g. `updateTriggers: { getColor: THEME.accent.join() }`), otherwise colors don't update.
- Re-creating layer instances every frame is the normal deck pattern (`overlay.setProps({ layers: buildLayers() })`); data identity unchanged → no re-aggregation.
- Synthetic trips: random-walk on a jittered, rotated grid (see `genRoadGraph()/genTrips()`); timestamps = cumulative distance / speed + random start in `[0, loopLength)`.

## Interleaving

> [!WARNING]
> **deck.gl 9.4.2 `interleaved: true` crashes with MapLibre 6.x** (verified): deck reads the removed
> `map.transform` internals → `TypeError: Cannot read properties of undefined (reading '_nearZ')` / `('height')` every frame.
> The same internals are read in overlaid mode **when terrain is enabled** (`map.getTerrain()` truthy).

What works with the pinned versions (MapLibre 6.19.0 + deck 9.4.2):

```js
const overlay = new deck.MapboxOverlay({ interleaved: false, layers: [], getTooltip });  // separate synced canvas
map.addControl(overlay);
// no map.setTerrain() on this map; deck layers draw on top of all basemap layers incl. labels
```

- Overlaid mode syncs via public camera APIs (`getCenter/getZoom/getBearing/getPitch/getPadding`) and survives `map.setStyle()` (theme basemap swap verified).
- Points/labels that must stay visible above extruded hexagons: `parameters: { depthCompare: 'always', depthWriteEnabled: false }` (luma.gl v9 names; the old `depthTest: false` is ignored).
- Need true interleaving (deck columns occluded by MapLibre buildings, `beforeId` under labels)? Pin `maplibre-gl@5.24.1` (still ships UMD `dist/maplibre-gl.js`) and use `interleaved: true` + `beforeId: firstSymbolId`. Re-check when deck.gl ≥ 9.5 / 10 adds MapLibre 6 support.
- Standalone `new deck.Deck({ initialViewState, controller: true, layers })` when no basemap is needed.

## Interaction

```js
// Popups on DOM markers
new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([lng, lat])
  .setPopup(new maplibregl.Popup({ offset: 18 }).setHTML(html)).addTo(map);

// Hover on a style layer
map.on('mousemove', 'building-3d', e => { const f = e.features[0]; /* f.properties.render_height */ });

// deck tooltip
function getTooltip({ object, layer }) {
  if (!object) return null;
  return { html: `<b>${object.name}</b>`, style: { background: 'rgba(10,20,40,.7)', color: '#fff', borderRadius: '8px' } };
}

// Cinematic tour: flyTo → await moveend → slow orbit → next
for (const p of stops) {
  map.flyTo({ center: [p.lng, p.lat], zoom: 16.2, pitch: 64, bearing: map.getBearing() + 70, duration: 6500, curve: 1.6, essential: true });
  await new Promise(r => map.once('moveend', r));
  map.easeTo({ bearing: map.getBearing() + 50, duration: 7000, easing: t => t });
  await new Promise(r => setTimeout(r, 7200));
}
// stop on user input: canvasContainer 'mousedown' | 'wheel' | 'touchstart' → map.stop()
```

Layer toggle: `map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')`; deck: `visible` prop.

## Performance

- `pixelRatio: Math.min(devicePixelRatio, 2)` in `Map` options. MapLibre stops its own render loop when idle/hidden; pause your rAF (deck time animation) on `document.hidden`.
- `map.on('error')` fires for every failed tile — treat it as fatal only before `load`.
- Keep extrusion layers below symbols; limit `fill-extrusion` to `minzoom ≥ 13`.
- deck: > 1M points → `HexagonLayer`/`ScreenGridLayer` (GPU aggregation) or pre-aggregate; trips → keep ≤ ~10k paths per layer, use binary attributes for more.
- Headless screenshot testing: `--virtual-time-budget` doesn't wait for tiles reliably; drive Chrome via CDP and wait real time (~20 s with SwiftShader).
