<div align="center">

# kerno-labs/skills

**Kerno Labs 构建的生产级 AI Agent 技能集。**

[English](./README.md) | 简体中文

[技能目录](#技能目录) · [安装与使用](#安装与使用) · [本地交互画廊](#本地交互画廊) · [仓库结构](#仓库结构)

</div>

---

## 技能目录

| 技能 | 简介 | 内置资产 | 文档 |
|---|---|---|---|
| [**`3dmap`**](./3dmap/README.zh-CN.md) | 全谱系 3D 地图构建技能，覆盖数据大屏、智慧城市与地下轨交、实景 GIS、科学测绘及创意手工沙盘。 | 16 套单文件 HTML 模板 · 交互画廊 · 16 套主题 · 7 个 Metal 安全特效模块 · 8 篇参考 · GeoJSON CLI | [中文文档](./3dmap/README.zh-CN.md) · [English](./3dmap/README.md) · [SKILL.md](./3dmap/SKILL.md) |

### [`3dmap`](./3dmap/README.zh-CN.md) — 全谱系 3D 地图构建技能

<a href="./3dmap/templates/china-dashboard-extrude-flylines.html">
  <img src="./3dmap/gallery/china-dashboard-extrude-flylines.png" alt="3dmap 效果预览 — 中国省份 3D 立体挤出、发光光墙、OD 飞线与省市下钻数据大屏" width="100%" />
</a>

> *效果预览：[`china-dashboard-extrude-flylines.html`](./3dmap/templates/china-dashboard-extrude-flylines.html) — 基于 DataV 真实中国省界，集成指标立体挤出、边界发光光墙、动态 OD 飞线、省市下钻爆裂重组转场及一键 PNG/WebM 导出。*

`3dmap` 内置 **16 套零 API Key、开箱即用的单文件 HTML 模板**，横跨 **Three.js**、**MapLibre GL**、**deck.gl** 与 **CesiumJS** 四大引擎栈——涵盖数据大屏、智慧城市 CBD 数字孪生、3D 多层地下轨道交通、28 万点机载 LiDAR 激光点云、海洋水深与远洋航运、气象风场流场、真实地形 GIS 视域分析以及剪纸/黏土/磨砂晶体创意微缩沙盘。

> [!TIP]
> 查看全部 16 套 3D 地图模板预览图、主题色卡、可复用特效模块与 GeoJSON CLI 用法，请前往 [**`3dmap/README.zh-CN.md`**](./3dmap/README.zh-CN.md)。

## 安装与使用

### 通过 Skills CLI 按需安装

先列出仓库中的可用技能，再通过 `--skill` 按需安装指定技能：

```bash
# 仅查看可用技能列表（不安装）
npx skills add kerno-labs/skills --list

# 仅安装 3dmap 技能
npx skills add kerno-labs/skills --skill 3dmap
```

> [!NOTE]
> 在交互式终端运行 `npx skills add kerno-labs/skills` 会弹出多选列表供勾选；在非交互环境或 CI 中建议显式传入 `--skill <name>`，避免一次安装仓库中的全部技能。

### 手动克隆接入

克隆仓库后，将所需技能目录（例如 `3dmap/`）复制到你的 AI 编码助手技能目录（如 `.agents/skills/`、`.claude/skills/` 或 IDE 全局技能目录）：

```bash
git clone https://github.com/kerno-labs/skills.git
```

接入后直接用自然语言向 Agent 提问即可触发，例如：

- 「帮我做一个带光墙、OD 飞线和省市下钻转场的中国 3D 数据大屏地图。」
- 「做一个 28 万点的机载 LiDAR 激光点云测绘地图，支持高程/地物分类着色与无人机激光扫面。」
- 「生成一个 3D 海洋水深与远洋航运地图，可透明剥离海面查看海沟地形与实时声呐测深。」

## 本地交互画廊

`3dmap` 所有模板均为**零 API Key**、开箱即用的单文件 HTML。在仓库根目录启动本地静态服务即可打开内置的 16 套模板交互画廊：

```bash
python3 -m http.server 8080 -d 3dmap
```

随后在浏览器访问 [http://localhost:8080/](http://localhost:8080/)，即可按分类、引擎栈和关键词检索并一键启动任意 3D 地图模板。

> [!NOTE]
> 请务必通过 `http://` 本地服务打开。直接双击 `file://` 会触发浏览器 CORS 限制，导致 GeoJSON 行政边界与 Terrarium DEM 高程瓦片无法加载。

## 仓库结构

```text
kerno-labs-skills/
├── README.md                 # 仓库总览（英文）
├── README.zh-CN.md           # 仓库总览（简体中文）
└── 3dmap/                    # 3D 地图构建技能
    ├── README.md             # 3dmap 独立说明文档（英文）
    ├── README.zh-CN.md       # 3dmap 独立说明文档（简体中文）
    ├── SKILL.md              # Agent 路由表、CDN 版本锁定与质量规范
    ├── index.html            # 本地 16 套模板交互式画廊入口
    ├── templates/            # 16 套独立单文件 HTML 模板
    ├── gallery/              # 16 张 Apple Metal 实机验证预览图
    ├── themes/               # 16 套预设视觉主题（themes.json）
    ├── snippets/             # 7 个 Apple Metal 安全可复用 Three.js 特效模块
    ├── references/           # 8 篇模块化工程与框架移植指南
    └── scripts/              # 零依赖 Python GeoJSON 数据处理 CLI
```
