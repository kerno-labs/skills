#!/usr/bin/env python3
"""geojson_tools.py — dependency-free GeoJSON helpers for the 3dmap skill (Python 3.8+, stdlib only).

Subcommands
-----------
  fetch <adcode> [--full] [-o FILE]          Download Aliyun DataV GeoAtlas boundaries.
  simplify <in> <out> --tolerance T          Douglas-Peucker simplify every ring/line (degrees).
  bbox <in>                                  Print [minLng, minLat, maxLng, maxLat] and center.
  list <in> [--json]                         Print adcode / name / centroid of each feature.
  csv2geojson <in.csv> <out> [--lng lng --lat lat]
                                             CSV rows -> Point FeatureCollection (other columns -> properties).
  join <geojson> <values.csv> --key name|adcode --field value -o OUT [--csv-key COL]
                                             Attach a CSV column to feature properties
                                             (fuzzy name match strips 省/市/自治区… suffixes).

Examples
--------
  python3 geojson_tools.py fetch 100000 --full -o china.json
  python3 geojson_tools.py fetch 440000 --full -o guangdong.json
  python3 geojson_tools.py simplify china.json china.min.json --tolerance 0.01
  python3 geojson_tools.py bbox guangdong.json
  python3 geojson_tools.py list china.json
  python3 geojson_tools.py csv2geojson pois.csv pois.geojson --lng lon --lat lat
  python3 geojson_tools.py join china.json gdp.csv --key name --field gdp -o china_gdp.json

Use "-" as an input/output path for stdin/stdout where a file is expected.
"""
import argparse
import csv
import io
import json
import math
import re
import sys
import urllib.error
import urllib.request

DATAV_BASE = "https://geo.datav.aliyun.com/areas_v3/bound/"

# ----------------------------------------------------------------------------- IO helpers

def read_json(path):
    if path == "-":
        return json.load(sys.stdin)
    with open(path, "r", encoding="utf-8-sig") as f:
        return json.load(f)


def write_json(obj, path, compact=True):
    text = json.dumps(obj, ensure_ascii=False, separators=(",", ":") if compact else None,
                      indent=None if compact else 2)
    if path in (None, "-"):
        sys.stdout.write(text + "\n")
    else:
        with open(path, "w", encoding="utf-8") as f:
            f.write(text)
        print(f"wrote {path} ({len(text.encode('utf-8')):,} bytes)", file=sys.stderr)


def read_csv(path):
    if path == "-":
        data = sys.stdin.read()
    else:
        with open(path, "r", encoding="utf-8-sig", newline="") as f:
            data = f.read()
    return list(csv.DictReader(io.StringIO(data)))


def features_of(gj):
    t = gj.get("type")
    if t == "FeatureCollection":
        return gj.get("features", [])
    if t == "Feature":
        return [gj]
    return [{"type": "Feature", "properties": {}, "geometry": gj}]


def iter_coords(geom):
    """Yield every [lng, lat] position of a geometry."""
    if not geom:
        return
    t, c = geom.get("type"), geom.get("coordinates")
    if t == "Point":
        yield c
    elif t in ("MultiPoint", "LineString"):
        yield from c
    elif t in ("MultiLineString", "Polygon"):
        for ring in c:
            yield from ring
    elif t == "MultiPolygon":
        for poly in c:
            for ring in poly:
                yield from ring
    elif t == "GeometryCollection":
        for g in geom.get("geometries", []):
            yield from iter_coords(g)


def bbox_of(geoms):
    mnx = mny = math.inf
    mxx = mxy = -math.inf
    for g in geoms:
        for p in iter_coords(g):
            x, y = p[0], p[1]
            mnx, mny, mxx, mxy = min(mnx, x), min(mny, y), max(mxx, x), max(mxy, y)
    return [mnx, mny, mxx, mxy]


def ring_area_centroid(ring):
    """Signed area and centroid of a ring (planar, lon/lat degrees; works for closed or unclosed rings)."""
    a = cx = cy = 0.0
    n = len(ring)
    if n < 3:
        return 0.0, None
    for i in range(n):
        j = (i + 1) % n
        x0, y0 = ring[i][0], ring[i][1]
        x1, y1 = ring[j][0], ring[j][1]
        cross = x0 * y1 - x1 * y0
        a += cross
        cx += (x0 + x1) * cross
        cy += (y0 + y1) * cross
    a *= 0.5
    if abs(a) < 1e-12:
        return 0.0, None
    return a, (cx / (6 * a), cy / (6 * a))


def centroid_of(geom):
    t = geom.get("type") if geom else None
    polys = []
    if t == "Polygon":
        polys = [geom["coordinates"]]
    elif t == "MultiPolygon":
        polys = geom["coordinates"]
    tot = sx = sy = 0.0
    for poly in polys:
        if not poly:
            continue
        a, c = ring_area_centroid(poly[0])  # outer ring only
        if c:
            w = abs(a)
            tot += w
            sx += c[0] * w
            sy += c[1] * w
    if tot > 0:
        return [round(sx / tot, 6), round(sy / tot, 6)]
    pts = list(iter_coords(geom))
    if not pts:
        return None
    return [round(sum(p[0] for p in pts) / len(pts), 6), round(sum(p[1] for p in pts) / len(pts), 6)]

# ----------------------------------------------------------------------------- Douglas-Peucker

def _perp_dist2(p, a, b):
    ax, ay = a[0], a[1]
    dx, dy = b[0] - ax, b[1] - ay
    if dx == 0 and dy == 0:
        return (p[0] - ax) ** 2 + (p[1] - ay) ** 2
    t = ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy)
    t = max(0.0, min(1.0, t))
    qx, qy = ax + t * dx, ay + t * dy
    return (p[0] - qx) ** 2 + (p[1] - qy) ** 2


def douglas_peucker(points, tol):
    """Iterative DP (no recursion limit issues). Keeps first & last point."""
    n = len(points)
    if n < 3 or tol <= 0:
        return list(points)
    tol2 = tol * tol
    keep = [False] * n
    keep[0] = keep[-1] = True
    stack = [(0, n - 1)]
    while stack:
        s, e = stack.pop()
        dmax, idx = -1.0, -1
        for i in range(s + 1, e):
            d = _perp_dist2(points[i], points[s], points[e])
            if d > dmax:
                dmax, idx = d, i
        if dmax > tol2 and idx > 0:
            keep[idx] = True
            stack.append((s, idx))
            stack.append((idx, e))
    return [p for p, k in zip(points, keep) if k]


def simplify_ring(ring, tol, closed):
    if closed:
        pts = list(ring)
        if pts and (pts[0][0] != pts[-1][0] or pts[0][1] != pts[-1][1]):
            pts.append(pts[0])
        if len(pts) < 5:
            return pts
        # split closed ring at the farthest point from the start so both halves are open polylines
        start = pts[0]
        far = max(range(len(pts)), key=lambda i: (pts[i][0] - start[0]) ** 2 + (pts[i][1] - start[1]) ** 2)
        if far == 0 or far == len(pts) - 1:
            return [pts[0], pts[len(pts) // 3], pts[2 * len(pts) // 3], pts[0]]
        a = douglas_peucker(pts[: far + 1], tol)
        b = douglas_peucker(pts[far:], tol)
        out = a[:-1] + b
        if len(out) < 4:  # degenerate -> keep a minimal triangle
            return [pts[0], pts[len(pts) // 3], pts[2 * len(pts) // 3], pts[0]]
        return out
    return douglas_peucker(ring, tol)


def simplify_geom(geom, tol, rnd):
    if not geom:
        return geom
    t, c = geom.get("type"), geom.get("coordinates")

    def r(pts):
        return [[round(p[0], rnd), round(p[1], rnd)] for p in pts] if rnd is not None else pts

    if t == "LineString":
        return {**geom, "coordinates": r(simplify_ring(c, tol, False))}
    if t == "MultiLineString":
        return {**geom, "coordinates": [r(simplify_ring(l, tol, False)) for l in c]}
    if t == "Polygon":
        return {**geom, "coordinates": [r(simplify_ring(ring, tol, True)) for ring in c]}
    if t == "MultiPolygon":
        return {**geom, "coordinates": [[r(simplify_ring(ring, tol, True)) for ring in poly] for poly in c]}
    if t == "GeometryCollection":
        return {**geom, "geometries": [simplify_geom(g, tol, rnd) for g in geom.get("geometries", [])]}
    return geom

# ----------------------------------------------------------------------------- name matching

_SUFFIX = re.compile(r"(省|市|自治区|特别行政区|自治州|自治县|地区|盟|区|县)$")
_ETHNIC = re.compile(r"(壮族|回族|维吾尔|藏族|蒙古族|朝鲜族|土家族|苗族|彝族|哈萨克|傣族|白族|布依族|侗族|黎族|羌族)")


def norm_name(s):
    orig = (s or "").strip()
    s = orig
    prev = None
    while prev != s:
        prev = s
        s = _SUFFIX.sub("", s)
    s = _ETHNIC.sub("", s)
    s = _SUFFIX.sub("", s)
    return s or orig

# ----------------------------------------------------------------------------- commands

def cmd_fetch(a):
    code = str(a.adcode).strip()
    url = f"{DATAV_BASE}{code}{'_full' if a.full else ''}.json"
    print(f"GET {url}", file=sys.stderr)
    req = urllib.request.Request(url, headers={
        "User-Agent": "Mozilla/5.0 (3dmap geojson_tools)",
        "Referer": "https://datav.aliyun.com/",
    })
    try:
        with urllib.request.urlopen(req, timeout=a.timeout) as resp:
            raw = resp.read()
    except urllib.error.HTTPError as e:
        hint = " (no _full children for this adcode? try without --full)" if a.full and e.code in (403, 404) else ""
        sys.exit(f"error: HTTP {e.code} for {url}{hint}")
    except urllib.error.URLError as e:
        sys.exit(f"error: cannot reach {url}: {e.reason}")
    try:
        gj = json.loads(raw.decode("utf-8"))
    except ValueError:
        sys.exit("error: response is not JSON (blocked or rate-limited?)")
    out = a.output or f"{code}{'_full' if a.full else ''}.json"
    write_json(gj, out, compact=True)
    print(f"{len(features_of(gj))} features", file=sys.stderr)


def cmd_simplify(a):
    gj = read_json(a.input)
    before = sum(1 for f in features_of(gj) for _ in iter_coords(f.get("geometry")))
    for f in features_of(gj):
        f["geometry"] = simplify_geom(f.get("geometry"), a.tolerance, a.precision)
    after = sum(1 for f in features_of(gj) for _ in iter_coords(f.get("geometry")))
    write_json(gj, a.output)
    pct = (100.0 * after / before) if before else 0
    print(f"points {before:,} -> {after:,} ({pct:.1f}%) at tolerance {a.tolerance}", file=sys.stderr)


def cmd_bbox(a):
    gj = read_json(a.input)
    b = bbox_of(f.get("geometry") for f in features_of(gj))
    if math.isinf(b[0]):
        sys.exit("error: no coordinates found")
    cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
    res = {"bbox": [round(v, 6) for v in b], "center": [round(cx, 6), round(cy, 6)],
           "width_deg": round(b[2] - b[0], 6), "height_deg": round(b[3] - b[1], 6)}
    print(json.dumps(res, ensure_ascii=False))


def cmd_list(a):
    gj = read_json(a.input)
    rows = []
    for f in features_of(gj):
        p = f.get("properties") or {}
        c = p.get("centroid") or p.get("center") or centroid_of(f.get("geometry"))
        rows.append({"adcode": p.get("adcode", p.get("id", f.get("id", ""))), "name": p.get("name", ""),
                     "centroid": c, "childrenNum": p.get("childrenNum"), "level": p.get("level")})
    if a.json:
        print(json.dumps(rows, ensure_ascii=False, indent=1))
        return
    print(f"{'adcode':<12}{'name':<16}{'centroid':<26}level")
    for r in rows:
        c = r["centroid"]
        cs = f"{c[0]:.4f},{c[1]:.4f}" if c else "-"
        print(f"{str(r['adcode']):<12}{str(r['name']):<16}{cs:<26}{r['level'] or ''}")
    print(f"# {len(rows)} features", file=sys.stderr)


def _num(v):
    if v is None:
        return v
    s = str(v).strip()
    if s == "":
        return None
    try:
        f = float(s.replace(",", ""))
        return int(f) if f.is_integer() and re.fullmatch(r"-?[\d,]+", s) else f
    except ValueError:
        return s


def cmd_csv2geojson(a):
    rows = read_csv(a.input)
    if not rows:
        sys.exit("error: empty CSV")
    cols = rows[0].keys()
    for c in (a.lng, a.lat):
        if c not in cols:
            sys.exit(f"error: column '{c}' not in CSV header {list(cols)} (use --lng/--lat)")
    feats, skipped = [], 0
    for r in rows:
        try:
            x, y = float(r[a.lng]), float(r[a.lat])
        except (TypeError, ValueError):
            skipped += 1
            continue
        props = {k: _num(v) for k, v in r.items() if k not in (a.lng, a.lat)}
        feats.append({"type": "Feature", "properties": props, "geometry": {"type": "Point", "coordinates": [x, y]}})
    write_json({"type": "FeatureCollection", "features": feats}, a.output)
    print(f"{len(feats)} points, {skipped} skipped", file=sys.stderr)


def cmd_join(a):
    gj = read_json(a.geojson)
    rows = read_csv(a.values)
    if not rows:
        sys.exit("error: empty CSV")
    csv_key = a.csv_key or a.key
    if csv_key not in rows[0]:
        sys.exit(f"error: CSV has no column '{csv_key}' (header: {list(rows[0].keys())}); use --csv-key")
    if a.field not in rows[0]:
        sys.exit(f"error: CSV has no column '{a.field}'")
    exact, fuzzy, collisions = {}, {}, set()
    for r in rows:
        k = str(r[csv_key]).strip()
        exact[k] = r
        if a.key == "name":
            nk = norm_name(k)
            if nk in fuzzy and str(fuzzy[nk][csv_key]).strip() != k:
                collisions.add(nk)
            fuzzy[nk] = r
    if collisions:
        print(f"warning: ambiguous normalized names in CSV (consider --key adcode): {', '.join(sorted(collisions))}", file=sys.stderr)
    matched, unmatched = 0, []
    used = set()
    for f in features_of(gj):
        p = f.setdefault("properties", {})
        if str(p.get("adcode", "")).endswith("_JD"):
            continue  # DataV South China Sea box
        fk = str(p.get(a.key, "")).strip()
        r = exact.get(fk)
        if r is None and a.key == "name":
            r = fuzzy.get(norm_name(fk))
        if r is None:
            unmatched.append(fk)
            continue
        p[a.as_ or a.field] = _num(r[a.field])
        used.add(str(r[csv_key]).strip())
        matched += 1
    write_json(gj, a.output)
    print(f"matched {matched} features", file=sys.stderr)
    if unmatched:
        print(f"features without value: {', '.join(unmatched)}", file=sys.stderr)
    extra = [k for k in exact if k not in used]
    if extra:
        print(f"CSV rows not used: {', '.join(extra)}", file=sys.stderr)


def build_parser():
    p = argparse.ArgumentParser(prog="geojson_tools.py", description=__doc__,
                                formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = p.add_subparsers(dest="cmd", metavar="<command>")
    sp.required = True

    s = sp.add_parser("fetch", help="download DataV GeoJSON by adcode",
                      description="Download https://geo.datav.aliyun.com/areas_v3/bound/<adcode>[_full].json")
    s.add_argument("adcode", help="e.g. 100000 (China), 440000 (Guangdong), 440300 (Shenzhen)")
    s.add_argument("--full", action="store_true", help="children subdivisions (<adcode>_full.json)")
    s.add_argument("-o", "--output", help="output file (default <adcode>[_full].json, '-' = stdout)")
    s.add_argument("--timeout", type=float, default=30)
    s.set_defaults(func=cmd_fetch)

    s = sp.add_parser("simplify", help="Douglas-Peucker simplify all rings",
                      description="Simplify every Polygon/MultiPolygon ring and LineString. Tolerance in degrees "
                                  "(0.005 ≈ 500 m; 0.01-0.02 is fine for a national 3D map).")
    s.add_argument("input")
    s.add_argument("output")
    s.add_argument("--tolerance", "-t", type=float, required=True, help="max deviation in degrees")
    s.add_argument("--precision", type=int, default=5, help="round coordinates to N decimals (default 5)")
    s.set_defaults(func=cmd_simplify)

    s = sp.add_parser("bbox", help="print bounding box and center")
    s.add_argument("input")
    s.set_defaults(func=cmd_bbox)

    s = sp.add_parser("list", help="print adcode/name/centroid of features")
    s.add_argument("input")
    s.add_argument("--json", action="store_true", help="output JSON array")
    s.set_defaults(func=cmd_list)

    s = sp.add_parser("csv2geojson", help="CSV with lng/lat columns -> Point FeatureCollection")
    s.add_argument("input")
    s.add_argument("output")
    s.add_argument("--lng", default="lng", help="longitude column (default lng)")
    s.add_argument("--lat", default="lat", help="latitude column (default lat)")
    s.set_defaults(func=cmd_csv2geojson)

    s = sp.add_parser("join", help="join CSV values onto features by name/adcode",
                      description="Copy a CSV column into feature properties. --key name uses fuzzy matching that "
                                  "strips 省/市/自治区/特别行政区/壮族… so '广东' matches '广东省'.")
    s.add_argument("geojson")
    s.add_argument("values")
    s.add_argument("--key", choices=["name", "adcode"], default="name")
    s.add_argument("--csv-key", help="CSV column holding the key (default: same as --key)")
    s.add_argument("--field", default="value", help="CSV column to copy (default value)")
    s.add_argument("--as", dest="as_", help="property name to write (default: same as --field)")
    s.add_argument("-o", "--output", required=True)
    s.set_defaults(func=cmd_join)
    return p


def main(argv=None):
    args = build_parser().parse_args(argv)
    args.func(args)


if __name__ == "__main__":
    main()
