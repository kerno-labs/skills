# Globe & terrain — CesiumJS (token-free)

Template: `templates/cesium-terrain.html` (Everest flight: Esri imagery + terrarium terrain, glowing
trail, aircraft along `SampledPositionProperty`, peak labels, lighting, themes).

## Setup (no token)

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/cesium@1.147.0/Build/Cesium/Widgets/widgets.css" />
<script src="https://cdn.jsdelivr.net/npm/cesium@1.147.0/Build/Cesium/Cesium.js"></script>  <!-- global Cesium -->
```

`CESIUM_BASE_URL` is derived from the script `src` automatically (workers/assets load from the CDN).

**Rule: never let Cesium touch ion.** Cesium ships a default ion token and anything ion-backed
(default Bing imagery, `createWorldTerrainAsync`, geocoder, base layer picker) prints a token warning /
credit, or fails. Pass everything explicitly:

```js
const viewer = new Cesium.Viewer('cesium', {
  baseLayer: new Cesium.ImageryLayer(imageryProvider),   // default = ion Bing → MUST override
  terrainProvider: createTerrariumTerrain(),              // default = ellipsoid (fine, no ion)
  baseLayerPicker: false, geocoder: false,                // both use ion
  homeButton: false, sceneModePicker: false, navigationHelpButton: false,
  animation: false, timeline: false, fullscreenButton: false, infoBox: false, selectionIndicator: false,
  shouldAnimate: true,
});
// pixel ratio cap 2
viewer.useBrowserRecommendedResolution = false;
viewer.resolutionScale = Math.min(devicePixelRatio, 2) / devicePixelRatio;
// pause when hidden
document.addEventListener('visibilitychange', () => { viewer.useDefaultRenderLoop = !document.hidden; });
```

User has an ion token? Upgrade path: `Cesium.Ion.defaultAccessToken = TOKEN; terrain: Cesium.Terrain.fromWorldTerrain()`,
`Cesium.createOsmBuildingsAsync()`, `Cesium.Cesium3DTileset.fromIonAssetId(id)`.

Hide the Cesium logo but keep data credits: `.cesium-credit-logoContainer{display:none!important}`.

## Imagery

```js
// Esri World Imagery (no key, attribution required)
const imageryProvider = new Cesium.UrlTemplateImageryProvider({
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  maximumLevel: 18,
  credit: new Cesium.Credit('Imagery © Esri, Maxar, Earthstar Geographics, and the GIS User Community') });
// Silence per-tile console logs and surface a UI message instead:
imageryProvider.errorEvent.addEventListener(() => { /* count → toast */ });

// OSM raster alternative
new Cesium.OpenStreetMapImageryProvider({ url: 'https://tile.openstreetmap.org/' });
// CARTO dark raster: UrlTemplateImageryProvider({ url: 'https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png', subdomains: 'abcd' })
```

Avoid `ArcGisMapServerImageryProvider.fromUrl` without thinking: newer Cesium versions route
some ArcGIS basemaps through `ArcGisMapService.defaultAccessToken`; the plain tile URL template is deterministic.

Color grading per theme (live): `layer.brightness / contrast / saturation / gamma / hue`. Tint overlay = a 1×1 canvas:

```js
const cv = document.createElement('canvas'); cv.width = cv.height = 1;
const cx = cv.getContext('2d'); cx.fillStyle = '#0a6bd6'; cx.fillRect(0, 0, 1, 1);
const tint = viewer.imageryLayers.addImageryProvider(
  new Cesium.SingleTileImageryProvider({ url: cv.toDataURL(), tileWidth: 1, tileHeight: 1 }));
tint.alpha = 0.3;   // remove with viewer.imageryLayers.remove(tint, true)
```

## Terrain

No public token-free quantized-mesh endpoint is reliable. **Decode terrarium PNG tiles (AWS, no key)
with `CustomHeightmapTerrainProvider`** — real elevation, WebMercator tiling matches XYZ:

```js
function createTerrariumTerrain({ maxZ = 12, N = 65 } = {}) {
  const cache = new Map(), cv = new OffscreenCanvas(256, 256), ctx = cv.getContext('2d', { willReadFrequently: true });
  const load = (z, x, y) => {
    const k = `${z}/${x}/${y}`; if (cache.has(k)) return cache.get(k);
    const p = fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`)
      .then(r => { if (!r.ok) throw 0; return r.blob(); }).then(createImageBitmap).then(img => {
        ctx.drawImage(img, 0, 0); const d = ctx.getImageData(0, 0, 256, 256).data, h = new Float32Array(65536);
        for (let i = 0; i < h.length; i++) h[i] = d[i*4] * 256 + d[i*4+1] + d[i*4+2] / 256 - 32768;   // meters
        return h; }).catch(() => { cache.delete(k); return null; });
    cache.set(k, p); if (cache.size > 400) cache.delete(cache.keys().next().value); return p;
  };
  return new Cesium.CustomHeightmapTerrainProvider({
    width: N, height: N, tilingScheme: new Cesium.WebMercatorTilingScheme(),
    credit: new Cesium.Credit('Terrain: Mapzen / AWS Terrain Tiles'),
    callback: async (x, y, level) => {
      const z = Math.min(level, maxZ), s = 2 ** (level - z);           // deeper levels: crop ancestor tile
      const ax = Math.floor(x / s), ay = Math.floor(y / s), ox = x - ax * s, oy = y - ay * s;
      const src = await load(z, ax, ay), out = new Float32Array(N * N);
      if (!src) return out;                                            // never return undefined (Cesium retries forever)
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const u = Math.min(255, Math.max(0, (ox + i / (N - 1)) / s * 256 - 0.5));
        const v = Math.min(255, Math.max(0, (oy + j / (N - 1)) / s * 256 - 0.5));
        out[j * N + i] = bilinear(src, u, v);                           // row 0 = north
      }
      return out;
    } });
}
```

Notes:
- Heightmap terrain has no normals from the server, but `globe.enableLighting` still shades slopes acceptably; skirts hide seams.
- `scene.verticalExaggeration = 1.5` (1.113+ API; old `terrainExaggeration` is gone).
- `globe.depthTestAgainstTerrain = true` so entities hide behind mountains; set `disableDepthTestDistance: Infinity` on labels you always want visible.
- Flat fallback: `new Cesium.EllipsoidTerrainProvider()`.
- Sample height at a point: `await Cesium.sampleTerrainMostDetailed(viewer.terrainProvider, [Cesium.Cartographic.fromDegrees(lng, lat)])`.

## Tiles

3D Tiles need either an ion token (OSM Buildings asset 96188, Google Photorealistic 2275207) or a self-hosted/public `tileset.json`:

```js
const tileset = await Cesium.Cesium3DTileset.fromUrl('https://example.com/tiles/tileset.json', { maximumScreenSpaceError: 8 });
viewer.scene.primitives.add(tileset);
tileset.style = new Cesium.Cesium3DTileStyle({
  color: { conditions: [['${Height} > 200', "color('#3fd0ff')"], ['true', "color('#0b3c6f')"]] } });
```

Token-free alternatives for buildings: extrude GeoJSON footprints (`polygon.extrudedHeight`) from an Overpass export,
or use MapLibre `fill-extrusion` (see `geo-maplibre-deckgl.md#buildings`) when a globe isn't required.

```js
const ds = await Cesium.GeoJsonDataSource.load(url, { clampToGround: false });
ds.entities.values.forEach(e => { const h = e.properties.height?.getValue() ?? 20;
  e.polygon.extrudedHeight = h; e.polygon.material = Cesium.Color.fromCssColorString(rampColor(h)); e.polygon.outline = false; });
viewer.dataSources.add(ds);
```

## Entities

```js
// Peak label (always on top, fades with distance)
viewer.entities.add({ position: Cesium.Cartesian3.fromDegrees(86.925, 27.9881, 8880),
  point: { pixelSize: 9, color: Cesium.Color.WHITE, disableDepthTestDistance: Number.POSITIVE_INFINITY },
  label: { text: '珠穆朗玛峰\n8,848.86 m', font: '600 15px "PingFang SC",sans-serif',
    style: Cesium.LabelStyle.FILL_AND_OUTLINE, outlineWidth: 4, outlineColor: Cesium.Color.BLACK.withAlpha(.75),
    verticalOrigin: Cesium.VerticalOrigin.BOTTOM, pixelOffset: new Cesium.Cartesian2(0, -14),
    disableDepthTestDistance: Number.POSITIVE_INFINITY, scaleByDistance: new Cesium.NearFarScalar(2e4, 1, 2.5e5, .6) } });

// Moving aircraft + glowing trail
const pos = new Cesium.SampledPositionProperty();
pos.setInterpolationOptions({ interpolationDegree: 3, interpolationAlgorithm: Cesium.HermitePolynomialApproximation });
route.forEach(([lng, lat, alt], i) => pos.addSample(Cesium.JulianDate.addSeconds(start, i * dt, new Cesium.JulianDate()),
                                                    Cesium.Cartesian3.fromDegrees(lng, lat, alt)));
viewer.entities.add({ position: pos, availability,
  billboard: { image: planeSvgDataUrl, scale: .6, alignedAxis: new Cesium.VelocityVectorProperty(pos, true) },  // nose follows velocity
  path: { leadTime: 0, trailTime: 600, width: 12, resolution: 5,
          material: new Cesium.PolylineGlowMaterialProperty({ glowPower: .22, taperPower: .6, color: Cesium.Color.CYAN }) } });
// Or a glTF: model: { uri: 'plane.glb', minimumPixelSize: 64 }, orientation: new Cesium.VelocityOrientationProperty(pos)

// Fly line (static) / dashed route
polyline: { positions, width: 2, arcType: Cesium.ArcType.GEODESIC,
  material: new Cesium.PolylineDashMaterialProperty({ color: Cesium.Color.WHITE.withAlpha(.55), dashLength: 18 }) }
// 3D bar
cylinder: { length: v * 1000, topRadius: 8000, bottomRadius: 8000, material: color }   // position at length/2 height
// Extruded region
polygon: { hierarchy: Cesium.Cartesian3.fromDegreesArray(coords), extrudedHeight: v * 500, material: color.withAlpha(.85) }
```

Gotchas: SVG data-URL billboards need explicit `width`/`height` attributes on `<svg>` (otherwise
`texSubImage2D: bad image data` and a black square). Clock drives `SampledPositionProperty`:
set `clock.startTime/stopTime/currentTime`, `clockRange = LOOP_STOP`, `multiplier`.

## Camera

```js
viewer.camera.setView({ destination: Cesium.Cartesian3.fromDegrees(86.9, 18, 1.4e7) });          // start: whole globe
viewer.camera.flyTo({ destination: Cesium.Cartesian3.fromDegrees(86.83, 27.66, 21000),             // intro fly-in
  orientation: { heading: Cesium.Math.toRadians(18), pitch: Cesium.Math.toRadians(-24), roll: 0 },
  duration: 7, easingFunction: Cesium.EasingFunction.QUADRATIC_IN_OUT });
// Look at a point from an offset
viewer.camera.flyToBoundingSphere(new Cesium.BoundingSphere(Cesium.Cartesian3.fromDegrees(lng, lat, h), 3500),
  { offset: new Cesium.HeadingPitchRange(Cesium.Math.toRadians(200), Cesium.Math.toRadians(-18), 14000), duration: 3.5 });
// Follow cam
entity.viewFrom = new Cesium.Cartesian3(-9000, -9000, 4500); viewer.trackedEntity = entity;   // undefined to release
// Orbit
viewer.clock.onTick.addEventListener(() => viewer.camera.rotate(Cesium.Cartesian3.UNIT_Z, -0.0006));  // after lookAt(...)
```

Click picking: `new Cesium.ScreenSpaceEventHandler(scene.canvas).setInputAction(m => scene.pick(m.position)?.id, Cesium.ScreenSpaceEventType.LEFT_CLICK)`.

## Lighting

```js
globe.enableLighting = true;                      // sun-lit terminator + slope shading
globe.dynamicAtmosphereLighting = true; globe.dynamicAtmosphereLightingFromSun = true;
scene.skyAtmosphere.show = true; globe.showGroundAtmosphere = true;
// time of day = clock time (sun position). Nepal 07:30 local:
viewer.clock.currentTime = Cesium.JulianDate.fromIso8601('2026-11-27T01:45:00Z');
// Fixed artistic light instead of the sun:
scene.light = new Cesium.DirectionalLight({ direction: new Cesium.Cartesian3(0.3, -0.6, -0.7), intensity: 2.2 });
// Night-side city lights: add a second imagery layer (e.g. NASA Black Marble) with
//   layer.dayAlpha = 0; layer.nightAlpha = 1;
```

Time-of-day slider: rebuild the flight with a new start `JulianDate` (sun follows clock) — see `setHour()`.

## Effects

```js
scene.fog.enabled = true; scene.fog.density = 1.2e-4;                         // aerial perspective
scene.skyAtmosphere.hueShift = -0.05; scene.skyAtmosphere.brightnessShift = -0.25;   // theme the sky
globe.atmosphereHueShift = …; globe.atmosphereBrightnessShift = …;
scene.postProcessStages.fxaa.enabled = true;
const bloom = scene.postProcessStages.bloom; bloom.enabled = true;
bloom.uniforms.glowOnly = false; bloom.uniforms.contrast = 128; bloom.uniforms.brightness = -0.3;
scene.postProcessStages.add(Cesium.PostProcessStageLibrary.createLensFlareStage());
// Weather: Cesium.ParticleSystem (snow/rain) attached to modelMatrix near the camera
// Pulsing marker: point.pixelSize = new Cesium.CallbackProperty(t => 8 + 4 * Math.sin(Date.now() / 300), false)
// Scan ring on terrain: ellipse with semiMajorAxis CallbackProperty + ColorMaterialProperty alpha fade
```

Performance: `globe.maximumScreenSpaceError` 1.5–2 (higher = fewer tiles), `globe.tileCacheSize`, `requestRenderMode: true`
for static scenes (call `scene.requestRender()` on change), keep terrain fetch `maxZ ≤ 12–13` and upsample beyond.
Loading overlay: hide when `globe.tileLoadProgressEvent` reports `0` and `globe.tilesLoaded`, plus a safety timeout.


## GIS analysis

Token-free terrain analysis features demonstrated in `templates/cesium-terrain.html`:

### Real sun shadows
```js
viewer.shadows = true;
viewer.terrainShadows = Cesium.ShadowMode.ENABLED;
viewer.shadowMap.softShadows = true;
viewer.shadowMap.size = 2048;
viewer.shadowMap.maximumDistance = 120000;
viewer.shadowMap.darkness = 0.48;
```
Requires `globe.enableLighting = true` and a realistic solar time via `viewer.clock.currentTime`.

### Elevation contours & hypsometric ramp (`globe.material`)
```js
// Contours only (spacing in meters)
const mat = Cesium.Material.fromType('ElevationContour');
mat.uniforms.spacing = 200;
mat.uniforms.width = 1.5;
mat.uniforms.color = Cesium.Color.fromCssColorString('#ffd400').withAlpha(0.75);
viewer.scene.globe.material = mat;

// Clear material
viewer.scene.globe.material = undefined;
```
To combine a hypsometric elevation color ramp with contour lines, build a composite `new Cesium.Material({ fabric: { type: 'ElevationRampContour', materials: { rampMaterial: { type: 'ElevationRamp', ... }, contourMaterial: { type: 'ElevationContour', ... } }, components: { diffuse: '...', alpha: '...' } } })` — see `setContourMode()` in `templates/cesium-terrain.html`.

### 3D Viewshed / Line-of-Sight (LOS) without Cesium ion
Share the decoded Terrarium DEM tile cache between `CustomHeightmapTerrainProvider` and a bilinear `sampleElevation(lng, lat)` helper:
1. Pick observer coordinates via preset or `viewer.scene.globe.pick(viewer.camera.getPickRay(clickPos), viewer.scene)`.
2. Cast a fan of azimuth rays (`N` rays × `M` distance steps), accounting for Earth curvature drop (`d^2 / (2 * R_earth)`).
3. Track the running maximum elevation angle along each ray; any step whose angle falls below `maxAngle` is occluded (red polyline segment), otherwise visible (green polyline segment).
4. Place all generated entities in a dedicated `Cesium.CustomDataSource('viewshed')` so toggling viewshed OFF removes everything in one `dataSource.entities.removeAll()` call.
