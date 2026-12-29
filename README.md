# 🧪 化学实验室 · 3D 交互式化学实验模拟器

一款像小程序一样简洁的 **WebGL 3D 虚拟化学实验室**：5 个一级分类、20 个可交互实验，从首页分类磁贴一路点到 3D 实验台，亲手完成取钠、投钠、连接电源、观察气泡与火焰，最后自动生成评分报告。

- **纯前端 · 零构建**：原生 HTML / CSS / JavaScript + Three.js，无后端、无框架、无打包依赖
- **真实的 3D 实验舞台**：WebGL 透视相机、体积化玻璃器皿、液体、金属、灯光阴影、环境反射，支持拖拽旋转与滚轮缩放
- **像 App 一样简单**：首页只放 5 个分类磁贴 → 分类实验列表 → 实验操作页，三层导航一目了然
- **离线单文件**：`lab-standalone.html` 内置全部 20 个实验与 Three.js，双击浏览器打开即可体验

> 本项目由一名 **0 编程基础** 的同学在 TRAE 中从 0 到 1 完成，比赛演示视频：https://t.bilibili.com/1284658339308896257?share_source=pc_native

## 🌐 在线体验

- **在线版（GitHub Pages）**：https://jyranN.github.io/chemistry-lab-3d/lab-index.html
- **单文件离线版**：直接下载仓库根目录的 [`lab-standalone.html`](./lab-standalone.html)，双击用 Chrome / Edge / Safari 打开即可（推荐桌面端，支持鼠标拖拽旋转 3D 视角）
- **本地运行**：

```bash
git clone https://github.com/jyranN/chemistry-lab-3d.git
cd chemistry-lab-3d
python3 -m http.server 4173
# 打开 http://localhost:4173/lab-index.html
```

> 开发模式下 `stage3d.js` 使用 ES Module 动态加载，请通过本地 HTTP 服务访问；如果希望直接双击打开，请使用 `lab-standalone.html`。

## 📸 界面预览

| 首页 · 5 个一级分类 | 分类实验列表 |
|---|---|
| ![首页](docs/screenshots/home.png) | ![分类列表](docs/screenshots/category-list.png) |

| 3D 实验台 · 电解水 | 3D 反应过程 · 钠与水 |
|---|---|
| ![3D 电解水](docs/screenshots/3d-electrolysis.png) | ![钠与水反应](docs/screenshots/sodium-reaction.png) |

| 完成实验 · 评分报告 | 产品结构白板 |
|---|---|
| ![评分报告](docs/screenshots/report.png) | ![产品结构](docs/screenshots/architecture.png) |

## ✨ 功能特性

- **20 个可交互实验，5 大分类**
  - 无机化学：钠与水反应、铝热反应、酸碱中和滴定、铁与硫酸铜反应、氯气的制备与性质、铁的腐蚀与防锈
  - 有机化学：煤的干馏、乙醇的燃烧与催化氧化、银镜反应、乙醇发酵、有机物与无机物的区别
  - 电化学：电解水、原电池原理
  - 热力学：沸点升高与熔点降低、熵增演示、渗透现象、晶体的制备与观察
  - 综合与其他：过氧化氢催化分解、模拟酸雨的形成与危害、肥皂泡的表面张力
- **两种模式**：教程模式逐步引导并阻止跳步；自由模式可任意探索
- **操作引导条**：自动从要点清单推导「下一步该做什么」并显示进度
- **3D 舞台交互**：射线拾取点击 3D 器材；鼠标拖拽旋转视角（水平 ±63°）、滚轮缩放
- **真实感渲染**：玻璃容器开口圆柱 + 管口圆环 + 高光、液体柱与液面高光、软阴影与接触投影、环境反射、火焰光晕、文字白描边
- **反应动画同步**：液面升降、气泡、颜色变化、温度读数、火焰、表面皿盖合等实时同步到 3D
- **实验评分报告**：完成实验自动弹出弹窗，逐项核对要点并给出得分；危险操作一票否决（如钠与水未及时盖表面皿 → 碱液飞溅 0 分）
- **信息 Tab**：实验要点 / 实验目的 / 实验原理 / 实验日志
- **渐进增强**：浏览器不支持 WebGL 时自动回退到 2D SVG 舞台

## 🏗️ 技术架构

```
┌─────────────────────────────┐
│  lab-index.html  首页        │  5 个一级分类磁贴 + 二级实验列表 + 详情弹窗
└──────────────┬──────────────┘
               │ 点击实验卡片
┌──────────────▼──────────────┐
│  engine.js  实验页公共引擎    │  顶栏 / 操作引导条 / Tab / 清单 / 日志 / 评分报告
│                             │  读取每个实验的 EXP_CONFIG（SVG 装置 + 动作 + 反应循环）
└──────────────┬──────────────┘
               │ 隐藏 SVG 舞台，挂载 3D
┌──────────────▼──────────────┐
│  stage3d.js  3D 转译渲染层    │  Three.js WebGL 场景
│  · SVG DOM → 3D 几何自动转译  │  圆柱玻璃容器 / 液体柱 / 挤压路径 / 文字精灵
│  · MutationObserver 同步动画  │  原实验代码无需改动即可 3D 化
│  · Raycaster 点击 → 转发 .hit │  点击 3D 物体触发原本的动作逻辑
└──────────────┬──────────────┘
               │
     vendor/three.module.min.js + vendor/SVGLoader.js (Three.js r160, MIT)
```

**核心设计：** 每个实验页只声明一份 `EXP_CONFIG`（包含 `svg` 场景、`actions` 点击动作、`reaction` 反应循环、`checklist` 要点、`assess` 评分等），由 `engine.js` 统一渲染；`stage3d.js` 再把隐藏的 SVG 装置自动转译成真实 3D 场景，通过 `MutationObserver` 把液面、气泡、颜色、文字等变化同步到 3D，因此 **20 个实验不需要重写任何逻辑就统一获得了 3D 效果**。

### 目录结构

```
.
├── lab-index.html          # 首页：5 个一级分类磁贴
├── engine.js               # 实验页公共引擎
├── stage3d.js              # SVG → Three.js 3D 转译与渲染层
├── vendor/
│   ├── three.module.min.js # Three.js r160
│   └── SVGLoader.js        # Three.js 官方 SVGLoader（已适配本地 import）
├── na-water.html           # 各实验页面（共 20 个，统一由 engine.js 渲染）
├── h2o-electrolysis.html
├── mno2-h2o2.html
├── ...                    
├── lab-standalone.html     # 预构建的单文件离线版（内置全部 20 个实验）
├── docs/screenshots/       # README 截图
├── LICENSE                 # MIT
└── README.md
```

### 实验页面配置（新增实验）

每个实验只需新建一个 HTML 并调用 `LaunchExp(EXP_CONFIG)`：

```js
const EXP_CONFIG = {
  title: '电解水',
  eq: '2 H₂O → 2 H₂ ↑ + O₂ ↑',
  goals: ['...'], principle: ['...'],
  initState: () => ({ /* 可序列化状态 */ }),
  checklist: [{ key: 'power', text: '连接直流电源' }],
  tutorial: [{ tip: '连接直流电源', target: 'battery', action: 'battery' }],
  svg: `<g id="battery" class="hit" data-object="battery">...</g>`,
  actions: { battery(obj, c) { /* c.state、c.addLog、c.startReaction ... */ } },
  reaction(state, c) { /* 每 167ms 调用一次，返回 'done' 结束 */ },
  assess(state) { /* 写入 state.score、state.verdict */ },
};
LaunchExp(EXP_CONFIG);
```

`actions` / `reaction` 回调里的 `c` 提供 `$`、`$$`、`state`、`toast`、`addLog`、`shake`、`startReaction` 等工具；点击与反应逻辑照常操作 SVG 元素，`stage3d.js` 会自动把变化同步到 3D 场景。

## 🧩 兼容性

- 推荐使用最新版 Chrome / Edge / Safari（需要 WebGL2 以获得 3D 舞台）
- 不支持 WebGL 的设备自动降级为 2D SVG 实验台，全部交互与评分功能仍可使用
- 移动端自适应布局；3D 舞台拖拽旋转建议在桌面端使用

## 📄 License

[MIT](./LICENSE)

第三方依赖：

- [Three.js](https://threejs.org/) r160 — MIT License
- [SVGLoader](https://threejs.org/docs/#examples/en/loaders/SVGLoader)（Three.js examples）— MIT License
