<div align="center">

# kerno-labs/skills

**Production-ready AI agent skills built by Kerno Labs.**

English | [简体中文](./README.zh-CN.md)

[Skills](#available-skills) · [Installation](#installation) · [Local Preview](#local-preview) · [Repository Structure](#repository-structure)

</div>

---

## Available Skills

| Skill | Summary | Assets | Docs |
|---|---|---|---|
| [**`3dmap`**](./3dmap/README.md) | Full-spectrum 3D map builder covering dashboards, city & transit digital twins, real-world GIS, scientific survey maps, and stylized craft dioramas. | 16 single-file HTML templates · Interactive gallery · 16 themes · 7 Metal-safe snippets · 8 guides · GeoJSON CLI | [README](./3dmap/README.md) · [中文文档](./3dmap/README.zh-CN.md) · [SKILL.md](./3dmap/SKILL.md) |

### [`3dmap`](./3dmap/README.md) — Full-Spectrum 3D Map Builder

<a href="./3dmap/templates/china-dashboard-extrude-flylines.html">
  <img src="./3dmap/gallery/china-dashboard-extrude-flylines.png" alt="3dmap showcase — China 3D extruded provinces dashboard with glowing light wall, OD fly lines, and drill-down transitions" width="100%" />
</a>

> *Preview of [`china-dashboard-extrude-flylines.html`](./3dmap/templates/china-dashboard-extrude-flylines.html) — real DataV China provinces with 3D metric extrusion, glowing perimeter light wall, animated OD fly lines, drill-down explode/assemble transitions, and built-in PNG/WebM export.*

`3dmap` ships **16 zero-API-key, single-file HTML templates** across **Three.js**, **MapLibre GL**, **deck.gl**, and **CesiumJS**—covering data dashboards, smart-city CBD digital twins, 3D underground transit networks, airborne 280k LiDAR point clouds, ocean bathymetry & maritime shipping, wind flow fields, real-world GIS viewshed analysis, and tactile papercut/clay/crystal craft dioramas.

> [!TIP]
> Browse all 16 template previews, theme presets, reusable Metal-safe effect snippets, and GeoJSON CLI examples in [**`3dmap/README.md`**](./3dmap/README.md).

## Installation

### Install via Skills CLI

List available skills in this repository, or install a specific skill on demand with `--skill`:

```bash
# List available skills without installing
npx skills add kerno-labs/skills --list

# Install only the 3dmap skill
npx skills add kerno-labs/skills --skill 3dmap
```

> [!NOTE]
> Running `npx skills add kerno-labs/skills` in an interactive terminal lets you pick which skills to install; in non-interactive or CI environments, pass `--skill <name>` so only the skills you need are installed.

### Clone Manually

Clone this repository and copy or symlink the desired skill folder (e.g. `3dmap/`) into your agent's skills directory (`.agents/skills/`, `.claude/skills/`, or your IDE's global skills folder):

```bash
git clone https://github.com/kerno-labs/skills.git
```

Once installed, prompt your AI coding agent naturally—for example:

- *"Build a 3D China provinces dashboard with fly lines, light wall, and drill-down."*
- *"Create an airborne LiDAR 3D point cloud survey map with elevation slicing and classification modes."*
- *"Generate a 3D ocean bathymetry and maritime shipping map with animated container vessels."*

## Local Preview

Every `3dmap` template is a self-contained HTML file that runs with **zero API keys**. Start a local static server to launch the built-in interactive gallery:

```bash
python3 -m http.server 8080 -d 3dmap
```

Then open [http://localhost:8080/](http://localhost:8080/) to filter, search, and launch all 16 templates.

> [!NOTE]
> Serving over `http://` is required because browsers block `fetch()` requests for GeoJSON and Terrarium DEM tiles when opened directly via `file://`.

## Repository Structure

```text
kerno-labs-skills/
├── README.md                 # Repository overview (English)
├── README.zh-CN.md           # Repository overview (Simplified Chinese)
└── 3dmap/                    # 3D Map Builder skill
    ├── README.md             # Dedicated skill documentation (English)
    ├── README.zh-CN.md       # Dedicated skill documentation (Simplified Chinese)
    ├── SKILL.md              # Agent routing spec, CDN pins, quality bar
    ├── index.html            # Local 16-template interactive gallery launcher
    ├── templates/            # 16 standalone single-file HTML templates
    ├── gallery/              # 16 Apple Metal GPU-verified preview screenshots
    ├── themes/               # 16 curated visual theme presets (themes.json)
    ├── snippets/             # 7 reusable Metal-safe Three.js effect modules
    ├── references/           # 8 modular technical reference guides
    └── scripts/              # Dependency-free Python GeoJSON CLI
```
