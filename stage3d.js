/* =========================================================
   stage3d.js —— 实验舞台 WebGL 3D 渲染层（Three.js）
   把隐藏的 SVG 装置 DOM 自动转译成真实 3D 场景：
   - 玻璃容器 → 开口圆柱 + 管口圆环 + 高光玻璃材质
   - 液体 / 金属 / 固体 → 有厚度的立体几何
   - 路径 → 挤压成型（玻璃轮廓 / 火焰 / 水滴）
   - 文字 → 3D 精灵标签
   - MutationObserver 同步反应动画（液面、气泡、颜色、透明度）
   - 射线拾取点击，转发回原 SVG 的 .hit 元素
   ========================================================= */
import * as THREE from './vendor/three.module.min.js';
import { SVGLoader } from './vendor/SVGLoader.js';

const S = 0.01;          /* SVG px → 世界单位 */
const CX = 400;          /* SVG 中心 x */
const CY = 470;          /* 台面基准线（SVG y） */
const VISUAL_SEL = 'rect,circle,ellipse,line,path,polygon,polyline,text';
const SKIP_SEL = '#s3d-bg,#s3d-glass,#s3d-contact-layer,.s3d-deco,defs,style,title,desc';

export function mountStage3D({ svgEl, stageEl }) {
  if (!svgEl || !stageEl) return;
  const rootCtm = svgEl.getCTM();
  if (!rootCtm) return;

  /* ---------- 渲染器 ---------- */
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  const canvas = renderer.domElement;
  canvas.className = 's3d-canvas';
  const rect = stageEl.getBoundingClientRect();
  renderer.setSize(rect.width || 800, rect.height || 540, false);
  stageEl.appendChild(canvas);
  stageEl.classList.add('stage3d-on');
  stageEl.style.transform = 'none';
  svgEl.style.opacity = '0';
  svgEl.style.pointerEvents = 'none';

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xe9f1fb, 13, 30);

  const camera = new THREE.PerspectiveCamera(34, (rect.width || 800) / (rect.height || 540), 0.1, 80);
  const TARGET = new THREE.Vector3(0, 2.0, 0);

  /* ---------- 环境反射 ---------- */
  function makeEnvTexture() {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 512;
    const x = c.getContext('2d');
    const grad = x.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.42, '#e4eefc');
    grad.addColorStop(0.55, '#c9d9ec');
    grad.addColorStop(1, '#a3b6ce');
    x.fillStyle = grad;
    x.fillRect(0, 0, 1024, 512);
    x.filter = 'blur(16px)';
    x.fillStyle = 'rgba(255,255,255,.95)';
    x.beginPath(); x.roundRect(120, 55, 240, 105, 30); x.fill();
    x.fillStyle = 'rgba(255,255,255,.85)';
    x.beginPath(); x.roundRect(640, 70, 190, 90, 28); x.fill();
    x.fillStyle = 'rgba(255,247,226,.8)';
    x.beginPath(); x.roundRect(420, 170, 200, 70, 24); x.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromEquirectangular(makeEnvTexture());
    scene.environment = envRT.texture;
    if (pmrem.dispose) pmrem.dispose();
  } catch (e) { /* 无环境贴图也能渲染 */ }

  /* ---------- 灯光 ---------- */
  scene.add(new THREE.HemisphereLight(0xffffff, 0xa3b6cf, 0.82));
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(-4.5, 9, 6.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -6; key.shadow.camera.right = 6;
  key.shadow.camera.top = 8; key.shadow.camera.bottom = -5;
  key.shadow.camera.near = 1; key.shadow.camera.far = 30;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 4;
  key.target.position.set(0, 1.4, 0);
  scene.add(key); scene.add(key.target);
  const fill = new THREE.DirectionalLight(0xd8e8ff, 0.34);
  fill.position.set(5.5, 4, 5);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffffff, 0.38);
  rim.position.set(0.5, 4, -6);
  scene.add(rim);

  /* ---------- 地面 ---------- */
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 22),
    new THREE.MeshStandardMaterial({ color: 0xc7d7ea, roughness: 0.96, metalness: 0 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.01;
  floor.receiveShadow = true;
  scene.add(floor);
  const grid = new THREE.GridHelper(24, 24, 0x8aa3c6, 0xa6bad6);
  grid.material.transparent = true;
  grid.material.opacity = 0.32;
  grid.position.y = 0.002;
  scene.add(grid);

  /* 接触投影（柔和椭圆落地阴影） */
  function makeBlobTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, 'rgba(24,46,80,.34)');
    g.addColorStop(0.45, 'rgba(24,46,80,.18)');
    g.addColorStop(1, 'rgba(24,46,80,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const blobGeo = new THREE.PlaneGeometry(1, 1);
  const blobMat = new THREE.MeshBasicMaterial({
    map: makeBlobTexture(), transparent: true, opacity: 0.8,
    depthWrite: false, color: 0xffffff
  });

  /* ---------- 颜色 / 材质 ---------- */
  const cv = document.createElement('canvas'); cv.width = 1; cv.height = 1;
  const c2d = cv.getContext('2d');
  const gradients = new Map();

  function parseColor(raw) {
    if (!raw) return null;
    raw = String(raw).trim();
    if (!raw || raw === 'none' || raw === 'transparent') return null;
    const urlM = raw.match(/url\(["']?#([^"')]+)["']?\)/);
    if (urlM) {
      const g = gradients.get(urlM[1]);
      return g || { r: 0.62, g: 0.78, b: 0.92, alpha: 1, hex: '#9ec7ea' };
    }
    c2d.fillStyle = '#000000';
    c2d.fillStyle = raw;
    let str = c2d.fillStyle;
    let r, g, b, a = 1;
    if (str[0] === '#') {
      const h = str.slice(1);
      if (h.length === 3) { r = parseInt(h[0] + h[0], 16); g = parseInt(h[1] + h[1], 16); b = parseInt(h[2] + h[2], 16); }
      else { r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16); }
    } else {
      const m = str.match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const p = m[1].split(',').map(Number);
      r = p[0] || 0; g = p[1] || 0; b = p[2] || 0;
      if (p.length > 3) a = isNaN(p[3]) ? 1 : p[3];
    }
    return {
      r: r / 255, g: g / 255, b: b / 255, alpha: a,
      hex: '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('')
    };
  }

  /* 渐变 → 平均色 */
  svgEl.querySelectorAll('linearGradient,radialGradient').forEach(gr => {
    const stops = [...gr.querySelectorAll('stop')];
    if (!stops.length) return;
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    stops.forEach(st => {
      const raw = st.getAttribute('stop-color') || (st.style && st.style.stopColor) || '';
      const c = parseColor(raw);
      if (c) { r += c.r; g += c.g; b += c.b; a += c.alpha; n++; }
    });
    if (!n) return;
    r /= n; g /= n; b /= n; a /= n;
    gradients.set(gr.id, {
      r, g, b, alpha: a,
      hex: '#' + [r, g, b].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('')
    });
  });

  const sat = (c) => {
    const mx = Math.max(c.r, c.g, c.b), mn = Math.min(c.r, c.g, c.b);
    return mx === 0 ? 0 : (mx - mn) / mx;
  };
  const lum = (c) => 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;

  function isGlowColor(c) {
    return c && c.r > 0.86 && c.g > 0.45 && (c.r - c.b) > 0.28;
  }

  const matCache = new Map();
  function cachedMat(key, make) {
    if (!matCache.has(key)) matCache.set(key, make());
    return matCache.get(key);
  }
  function glassMaterial(tint = 0xcfe6ff, opacity = 0.15) {
    return cachedMat(`glass|${tint}|${opacity}`, () => new THREE.MeshPhysicalMaterial({
      color: tint, metalness: 0, roughness: 0.05,
      clearcoat: 0.7, clearcoatRoughness: 0.06,
      transparent: true, opacity, side: THREE.DoubleSide,
      depthWrite: false, envMapIntensity: 1.05,
      reflectivity: 0.55
    }));
  }
  function glassRimMaterial(tint = 0x7fa3cc) {
    return cachedMat(`rim|${tint}`, () => new THREE.MeshPhysicalMaterial({
      color: tint, metalness: 0.15, roughness: 0.22,
      transparent: true, opacity: 0.62, side: THREE.DoubleSide,
      depthWrite: false, envMapIntensity: 0.9
    }));
  }
  function liquidMaterial(c, opacity) {
    return cachedMat(`liq|${c.hex}|${opacity.toFixed(2)}`, () => new THREE.MeshStandardMaterial({
      color: c.hex, metalness: 0, roughness: 0.22,
      emissive: c.hex, emissiveIntensity: 0.16,
      transparent: true, opacity, side: THREE.DoubleSide,
      depthWrite: false, envMapIntensity: 0.35
    }));
  }
  function liquidTopMaterial(c, opacity) {
    const hi = '#' + [c.r, c.g, c.b].map(v => Math.round(Math.min(1, v * 1.16 + 0.04) * 255).toString(16).padStart(2, '0')).join('');
    return cachedMat(`liqtop|${hi}|${opacity.toFixed(2)}`, () => new THREE.MeshStandardMaterial({
      color: hi, metalness: 0, roughness: 0.12,
      transparent: true, opacity: Math.min(1, opacity * 0.98), side: THREE.DoubleSide,
      depthWrite: false, envMapIntensity: 0.5
    }));
  }
  function addLiquidSurface(g, el, mm, cx, topY, radius, c, opacity, z) {
    const geo = new THREE.CircleGeometry(radius * 0.985, 48);
    geo.rotateX(-Math.PI / 2);
    geo.translate(cx, topY, 0);
    const m = makeMesh(el, mm, geo, liquidTopMaterial(c, opacity), z + 0.002);
    m.castShadow = false;
    g.add(m);
  }
  function solidMaterial(c, opacity, sw) {
    const metal = sat(c) < 0.22 && lum(c) < 0.86 ? 0.55 : 0.08;
    return cachedMat(`sol|${c.hex}|${opacity.toFixed(2)}|${metal}`, () => new THREE.MeshStandardMaterial({
      color: c.hex, metalness: metal, roughness: metal > 0.3 ? 0.32 : 0.55,
      transparent: opacity < 0.999, opacity, envMapIntensity: 0.7, side: THREE.DoubleSide
    }));
  }
  function glowMaterial(c, opacity) {
    return cachedMat(`glow|${c.hex}|${opacity.toFixed(2)}`, () => new THREE.MeshBasicMaterial({
      color: c.hex, transparent: true, opacity: Math.min(1, opacity * 0.92),
      depthWrite: false, toneMapped: false, side: THREE.DoubleSide
    }));
  }
  function wireMaterial(c, opacity) {
    return cachedMat(`wire|${c.hex}|${opacity.toFixed(2)}`, () => new THREE.MeshStandardMaterial({
      color: c.hex, metalness: 0.4, roughness: 0.35,
      transparent: opacity < 0.999, opacity, envMapIntensity: 0.9
    }));
  }

  /* ---------- 样式读取 ---------- */
  function styleInfo(el) {
    const cs = getComputedStyle(el);
    let fillRaw = el.getAttribute('fill');
    if (fillRaw == null) fillRaw = cs.fill;
    let strokeRaw = el.getAttribute('stroke');
    if (strokeRaw == null) strokeRaw = cs.stroke;
    const sw = parseFloat(el.getAttribute('stroke-width') != null ? el.getAttribute('stroke-width') : cs.strokeWidth) || 1;
    let op = parseFloat(el.getAttribute('opacity'));
    if (isNaN(op)) op = parseFloat(cs.opacity);
    if (isNaN(op)) op = 1;
    let anc = el.parentElement;
    while (anc && anc !== svgEl) {
      const po = parseFloat(anc.getAttribute && anc.getAttribute('opacity'));
      if (!isNaN(po)) op *= po;
      anc = anc.parentElement;
    }
    let fill = parseColor(fillRaw);
    let stroke = parseColor(strokeRaw);
    let fo = parseFloat(el.getAttribute('fill-opacity'));
    if (isNaN(fo)) fo = parseFloat(cs.fillOpacity);
    if (!isNaN(fo) && fill) fill = Object.assign({}, fill, { alpha: fill.alpha * fo });
    let so = parseFloat(el.getAttribute('stroke-opacity'));
    if (isNaN(so)) so = parseFloat(cs.strokeOpacity);
    if (!isNaN(so) && stroke) stroke = Object.assign({}, stroke, { alpha: stroke.alpha * so });
    const fillNone = !fillRaw || fillRaw === 'none' || fillRaw === 'transparent' || !fill || fill.alpha <= 0.01;
    return { fillRaw, strokeRaw, fill, stroke, fillNone, sw, op, cs };
  }

  /* ---------- 几何变换 ---------- */
  function relMatrix(el) {
    try {
      const m = el.getCTM();
      if (!m) return null;
      return rootCtm.inverse().multiply(m);
    } catch (e) { return null; }
  }
  function toWorldM4(mm, z) {
    return new THREE.Matrix4().set(
      mm.a * S, mm.c * S, 0, (mm.e - CX) * S,
      -mm.b * S, -mm.d * S, 0, (CY - mm.f) * S,
      0, 0, S, z,
      0, 0, 0, 1
    );
  }
  function makeMesh(el, mm, geom, mat, z) {
    const M = toWorldM4(mm, z);
    geom.applyMatrix4(M);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.castShadow = !(mat.isMeshBasicMaterial);
    mesh.receiveShadow = false;
    mesh.userData.rawGeom = true;
    return mesh;
  }

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const loader = new SVGLoader();
  const pathCache = new Map();

  function parsePathData(d) {
    if (pathCache.has(d)) return pathCache.get(d);
    let res = null;
    try {
      const data = loader.parse(`<svg xmlns="${SVG_NS}"><path d="${d.replace(/"/g, '&quot;')}"/></svg>`);
      res = data.paths && data.paths[0] || null;
    } catch (e) { res = null; }
    pathCache.set(d, res);
    return res;
  }

  function pathPoints(sp) {
    const pts = [];
    sp.subPaths.forEach(sub => {
      try { sub.getPoints(32).forEach(p => pts.push(p)); } catch (e) {}
    });
    return pts;
  }
  function bboxArea(pts) {
    if (!pts.length) return 0;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    pts.forEach(p => { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); });
    return (x1 - x0) * (y1 - y0);
  }

  /* ---------- 元素 → 3D 演员 ---------- */
  function isSkipped(el) {
    if (!el || el.nodeType !== 1) return true;
    if (el.closest && el.closest(SKIP_SEL)) return true;
    return false;
  }
  function objectIdOf(el) {
    const a = el.closest && el.closest('[data-object]');
    return a && svgEl.contains(a) ? a.dataset.object : null;
  }

  function buildRect(el, info, mm, z) {
    const x = parseFloat(el.getAttribute('x')) || 0;
    const y = parseFloat(el.getAttribute('y')) || 0;
    const w = parseFloat(el.getAttribute('width')) || 0;
    const h = parseFloat(el.getAttribute('height')) || 0;
    if (w <= 0 || h <= 0) return null;
    const g = new THREE.Group();
    const cx = x + w / 2, cy = y + h / 2;
    const hasStroke = !!info.stroke && info.sw > 0;

    /* 玻璃容器判定 */
    const glassish = hasStroke && w >= 14 && h >= 20 && (
      info.fillNone ||
      (info.fill && info.fill.alpha <= 0.52 && sat(info.fill) < 0.16 && lum(info.fill) > 0.62)
    );
    if (glassish) {
      const radius = w / 2;
      const shallow = h < w * 0.26;
      if (shallow) {
        const geo = new THREE.CylinderGeometry(radius, radius * 0.96, Math.max(h, 5), 48, 1, false);
        geo.translate(cx, cy, 0);
        g.add(makeMesh(el, mm, geo, glassMaterial(), z));
      } else {
        const geo = new THREE.CylinderGeometry(radius, radius * 0.94, h, 56, 1, true);
        geo.translate(cx, cy, 0);
        g.add(makeMesh(el, mm, geo, glassMaterial(), z));
        const tor = new THREE.TorusGeometry(radius, 1.7, 8, 56);
        tor.rotateX(Math.PI / 2);
        tor.translate(cx, cy - h / 2, 0);
        g.add(makeMesh(el, mm, tor, glassRimMaterial(), z));
        const bot = new THREE.CircleGeometry(radius * 0.94, 48);
        bot.rotateX(Math.PI / 2);
        bot.translate(cx, cy + h / 2, 0);
        g.add(makeMesh(el, mm, bot, glassMaterial(), z));
      }
      return g;
    }

    /* 液体（半透明彩色 / 渐变） */
    if (info.fill && !info.fillNone && (info.fill.alpha < 0.96 || /url\(/.test(info.fillRaw)) && w >= 20 && h >= 6) {
      const radius = Math.max(2, w / 2 * 0.985);
      const geo = new THREE.CylinderGeometry(radius, radius, Math.max(h, 4), 48, 1, false);
      geo.translate(cx, cy, 0);
      const op = Math.max(0.35, Math.min(0.95, info.fill.alpha * info.op * 0.95));
      g.add(makeMesh(el, mm, geo, liquidMaterial(info.fill, op), z));
      if (h > 14) addLiquidSurface(g, el, mm, cx, cy - h / 2, radius, info.fill, op, z);
      return g;
    }

    /* 固体方块 */
    if (info.fill && !info.fillNone && info.fill.alpha > 0.02) {
      const depth = Math.max(4, Math.min(w, h) * 0.45);
      const geo = new THREE.BoxGeometry(w, h, depth);
      geo.translate(cx, cy, 0);
      const op = Math.max(0.05, Math.min(1, info.fill.alpha * info.op));
      const mat = isGlowColor(info.fill) ? glowMaterial(info.fill, op) : solidMaterial(info.fill, op);
      g.add(makeMesh(el, mm, geo, mat, z));
      return g.children.length ? g : null;
    }

    /* 无填充仅描边的小矩形 → 细边玻璃框 */
    if (hasStroke) {
      const depth = Math.max(3, Math.min(w, h) * 0.35);
      const geo = new THREE.BoxGeometry(w, h, depth);
      geo.translate(cx, cy, 0);
      g.add(makeMesh(el, mm, geo, glassRimMaterial(info.stroke.hex), z));
      return g;
    }
    return null;
  }

  function buildCircle(el, info, mm, z) {
    const cx = parseFloat(el.getAttribute('cx')) || 0;
    const cy = parseFloat(el.getAttribute('cy')) || 0;
    const r = parseFloat(el.getAttribute('r')) || 0;
    if (r <= 0) return null;
    const g = new THREE.Group();
    if (info.fill && !info.fillNone && info.fill.alpha > 0.02) {
      const op = Math.max(0.05, Math.min(1, info.fill.alpha * info.op));
      const geo = new THREE.SphereGeometry(r, 24, 18);
      geo.translate(cx, cy, 0);
      let mat;
      if (isGlowColor(info.fill)) mat = glowMaterial(info.fill, op);
      else if (info.fill.alpha < 0.9 || sat(info.fill) < 0.2) mat = liquidMaterial(info.fill, Math.max(0.45, op));
      else mat = solidMaterial(info.fill, op);
      g.add(makeMesh(el, mm, geo, mat, z));
      return g;
    }
    if (info.stroke && info.sw > 0) {
      const geo = new THREE.TorusGeometry(r, Math.max(0.8, info.sw * 0.55), 10, 36);
      geo.translate(cx, cy, 0);
      g.add(makeMesh(el, mm, geo, wireMaterial(info.stroke, info.op), z));
      return g;
    }
    return null;
  }

  function buildEllipse(el, info, mm, z) {
    const cx = parseFloat(el.getAttribute('cx')) || 0;
    const cy = parseFloat(el.getAttribute('cy')) || 0;
    const rx = parseFloat(el.getAttribute('rx')) || 0;
    const ry = parseFloat(el.getAttribute('ry')) || 0;
    if (rx <= 0 || ry <= 0) return null;
    const g = new THREE.Group();
    const thick = Math.max(3, Math.min(10, ry * 0.65));
    if (info.fill && !info.fillNone && info.fill.alpha > 0.02) {
      const op = Math.max(0.05, Math.min(1, info.fill.alpha * info.op));
      const glassy = info.fill.alpha < 0.55 && sat(info.fill) < 0.18;
      const geo = new THREE.CylinderGeometry(rx, rx * 0.97, thick, 48, 1, false);
      geo.translate(cx, cy, 0);
      const mat = glassy ? glassMaterial(info.fill.hex === '#ffffff' ? 0xeef6ff : info.fill.hex, Math.max(0.22, op))
        : solidMaterial(info.fill, op);
      g.add(makeMesh(el, mm, geo, mat, z));
    }
    if (info.stroke && info.sw > 0) {
      const geo = new THREE.TorusGeometry(rx, Math.max(1, info.sw * 0.5), 8, 48);
      geo.scale(1, ry / rx, 1);
      geo.translate(cx, cy, thick * 0.45);
      g.add(makeMesh(el, mm, geo, wireMaterial(info.stroke, info.op), z));
    }
    return g.children.length ? g : null;
  }

  function buildLine(el, info, mm, z) {
    const x1 = parseFloat(el.getAttribute('x1')) || 0;
    const y1 = parseFloat(el.getAttribute('y1')) || 0;
    const x2 = parseFloat(el.getAttribute('x2')) || 0;
    const y2 = parseFloat(el.getAttribute('y2')) || 0;
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 0.5) return null;
    const rad = Math.max(0.9, info.sw * 0.5);
    const geo = new THREE.CylinderGeometry(rad, rad, len, 10, 1, false);
    geo.translate(0, len / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, 0));
    const m4 = new THREE.Matrix4().makeRotationFromQuaternion(q);
    geo.applyMatrix4(m4);
    geo.translate(x1, y1, 0);
    const mat = info.stroke ? wireMaterial(info.stroke, info.op) : wireMaterial({ hex: '#607080' }, info.op);
    const g = new THREE.Group();
    g.add(makeMesh(el, mm, geo, mat, z));
    return g;
  }

  function buildPolygon(el, info, mm, z) {
    const ptsRaw = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number);
    if (ptsRaw.length < 6) return null;
    const vecs = [];
    for (let i = 0; i + 1 < ptsRaw.length; i += 2) vecs.push(new THREE.Vector2(ptsRaw[i], ptsRaw[i + 1]));
    const shape = new THREE.Shape(vecs);
    const g = new THREE.Group();
    if (info.fill && !info.fillNone && info.fill.alpha > 0.02) {
      let geo;
      try { geo = new THREE.ExtrudeGeometry(shape, { depth: 5, bevelEnabled: false, curveSegments: 8, steps: 1 }); }
      catch (e) { geo = new THREE.ShapeGeometry(shape); }
      geo.translate(0, 0, -2.5);
      const op = Math.max(0.05, Math.min(1, info.fill.alpha * info.op));
      const mat = glassyFill(info) ? glassMaterial(info.fill.hex, Math.max(0.3, op * 1.1))
        : isGlowColor(info.fill) ? glowMaterial(info.fill, op)
        : (info.fill.alpha < 0.95 ? liquidMaterial(info.fill, op) : solidMaterial(info.fill, op));
      g.add(makeMesh(el, mm, geo, mat, z));
    }
    if (info.stroke && info.sw > 0) {
      const curve = new THREE.CatmullRomCurve3(vecs.map(p => new THREE.Vector3(p.x, p.y, 0)), true);
      try {
        const geo = new THREE.TubeGeometry(curve, 64, Math.max(0.8, info.sw * 0.5), 8, true);
        g.add(makeMesh(el, mm, geo, wireMaterial(info.stroke, info.op), z));
      } catch (e) {}
    }
    return g.children.length ? g : null;
  }

  let _haloTex = null;
  function getHaloTex() {
    if (_haloTex) return _haloTex;
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,236,170,.95)');
    g.addColorStop(0.35, 'rgba(255,186,84,.55)');
    g.addColorStop(1, 'rgba(255,150,40,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    _haloTex = new THREE.CanvasTexture(c);
    _haloTex.colorSpace = THREE.SRGBColorSpace;
    return _haloTex;
  }
  function glassyFill(info) {
    return info.fill && info.fill.alpha <= 0.28 && sat(info.fill) < 0.25;
  }

  function buildPath(el, info, mm, z) {
    const d = el.getAttribute('d');
    if (!d) return null;
    const sp = parsePathData(d);
    if (!sp) return null;
    const pts = pathPoints(sp);
    const area = bboxArea(pts);
    const g = new THREE.Group();
    const closed = /z\s*$/i.test(d.trim());

    const hasVisibleFill = !!(info.fill && !info.fillNone && info.fill.alpha > 0.02);
    let glowFlag = false;
    if (hasVisibleFill) {
      let shapes = [];
      try { shapes = SVGLoader.createShapes(sp); } catch (e) { shapes = []; }
      const glow = isGlowColor(info.fill);
      glowFlag = glow;
      const glass = glassyFill(info);
      const depth = glow ? 3 : 5;
      shapes.forEach(sh => {
        let geo;
        try {
          geo = new THREE.ExtrudeGeometry(sh, {
            depth, bevelEnabled: !glow, bevelThickness: 1, bevelSize: 1,
            bevelSegments: 2, curveSegments: 12, steps: 1
          });
        } catch (e) { return; }
        geo.translate(0, 0, -depth / 2);
        const op = Math.max(0.05, Math.min(1, info.fill.alpha * info.op));
        let mat;
        if (glow) mat = glowMaterial(info.fill, op);
        else if (glass) mat = glassMaterial(info.fill.hex === '#ffffff' ? 0xe8f4ff : info.fill.hex, Math.max(0.25, op * 1.1));
        else if (info.fill.alpha < 0.95 || /url\(/.test(info.fillRaw)) mat = liquidMaterial(info.fill, Math.max(0.4, op));
        else mat = solidMaterial(info.fill, op);
        const mesh = makeMesh(el, mm, geo, mat, z);
        mesh.castShadow = !glow && !glass;
        g.add(mesh);
      });
      if (glow && pts.length) {
        /* 火焰/发光体：叠加柔和光晕 */
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        pts.forEach(p => { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); });
        const gx = (x0 + x1) / 2, gy = (y0 + y1) / 2;
        const ax = mm.a * gx + mm.c * gy + mm.e;
        const ay = mm.b * gx + mm.d * gy + mm.f;
        const hs = Math.max(x1 - x0, y1 - y0, 24) * S * 2.4;
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: getHaloTex(), transparent: true, depthWrite: false, opacity: 0.55,
          color: 0xffb347, blending: THREE.NormalBlending, toneMapped: false
        }));
        sp.position.set((ax - CX) * S, (CY - ay) * S, z + 0.06);
        sp.scale.set(hs, hs, 1);
        sp.renderOrder = 4;
        g.add(sp);
      }
    }

    if (info.stroke && info.sw > 0) {
      const isGlassOutline = info.fillNone && closed && area > 1500;
      const mat = isGlassOutline ? glassRimMaterial(info.stroke.hex) : wireMaterial(info.stroke, Math.min(1, info.stroke.alpha * info.op));
      const radius = Math.max(isGlassOutline ? 1.3 : 0.85, info.sw * 0.5);
      sp.subPaths.forEach(sub => {
        let subPts;
        try { subPts = sub.getPoints(Math.max(24, Math.ceil(info.sw * 4))); } catch (e) { return; }
        if (!subPts || subPts.length < 2) return;
        const vec3 = subPts.map(p => new THREE.Vector3(p.x, p.y, 0));
        let geo;
        try {
          const curve = new THREE.CatmullRomCurve3(vec3, !!(sub.closed || closed));
          geo = new THREE.TubeGeometry(curve, Math.min(140, vec3.length * 2), radius, 8, !!(sub.closed || closed));
        } catch (e) { return; }
        g.add(makeMesh(el, mm, geo, mat, z));
      });
      if (isGlassOutline) {
        let shapes = [];
        try { shapes = SVGLoader.createShapes(sp); } catch (e) { shapes = []; }
        shapes.forEach(sh => {
          let geo;
          try {
            geo = new THREE.ExtrudeGeometry(sh, { depth: 5, bevelEnabled: false, curveSegments: 14, steps: 1 });
          } catch (e) { return; }
          geo.translate(0, 0, -2.5);
          g.add(makeMesh(el, mm, geo, glassMaterial(), z));
        });
      }
    }
    return g.children.length ? g : null;
  }

  function buildText(el, info, mm, z) {
    const raw = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!raw) return null;
    const cs = info.cs;
    const fs = parseFloat(cs.fontSize) || 11;
    const weight = cs.fontWeight || '500';
    const fam = cs.fontFamily || '-apple-system,"PingFang SC",sans-serif';
    const colorRaw = info.fill ? info.fill.hex : '#4c5b70';
    const scale = 6;
    const mcv = document.createElement('canvas');
    const mctx = mcv.getContext('2d');
    const font = `${weight} ${fs * scale}px ${fam}`;
    mctx.font = font;
    const tw = Math.max(8, mctx.measureText(raw).width);
    const H = Math.ceil(fs * scale * 1.5);
    mcv.width = Math.ceil(tw + scale * 4);
    mcv.height = H;
    const ctx = mcv.getContext('2d');
    ctx.font = font;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,.94)';
    ctx.lineWidth = scale * 2.4;
    ctx.strokeText(raw, scale * 2, H / 2);
    ctx.fillStyle = colorRaw;
    ctx.fillText(raw, scale * 2, H / 2);
    const tex = new THREE.CanvasTexture(mcv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    const op = Math.max(0.05, Math.min(1, info.op * (info.fill ? info.fill.alpha : 1)));
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, opacity: op });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 5;

    const tx = parseFloat(el.getAttribute('x')) || 0;
    const ty = parseFloat(el.getAttribute('y')) || 0;
    const anchor = (cs.textAnchor || el.getAttribute('text-anchor') || 'start');
    const wWorld = mcv.width / scale * S;
    const hWorld = mcv.height / scale * S;
    /* 计算锚点在 root 坐标 */
    const ax = mm.a * tx + mm.c * ty + mm.e;
    const ay = mm.b * tx + mm.d * ty + mm.f;
    let wx = (ax - CX) * S;
    const wy = (CY - ay) * S + fs * 0.34 * S;
    if (anchor === 'middle') wx -= 0;
    else if (anchor === 'end') wx -= wWorld / 2 - scale * 2 * S;
    else wx += wWorld / 2 - scale * 2 * S;
    sprite.position.set(wx, wy, 0.9 + z);
    sprite.scale.set(wWorld, hWorld, 1);
    const grp = new THREE.Group();
    grp.add(sprite);
    return grp;
  }

  const actors = new Map();        /* SVGEl -> THREE.Group */
  const actorRoot = new THREE.Group();
  scene.add(actorRoot);

  function createActor(el) {
    if (isSkipped(el)) return null;
    const tag = el.tagName.toLowerCase();
    if (!['rect', 'circle', 'ellipse', 'line', 'path', 'polygon', 'polyline', 'text'].includes(tag)) return null;
    if (tag !== 'text') {
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden') return null;
    }
    const mm = relMatrix(el);
    if (!mm) return null;
    const info = styleInfo(el);
    if (parseFloat(info.op) <= 0.01) return null;
    if (tag !== 'text' && !info.fill && !info.stroke) {
      return null;
    }
    const all = [...svgEl.querySelectorAll(VISUAL_SEL)];
    const idx = all.indexOf(el);
    const z = Math.max(0, idx) * 0.012;
    let grp = null;
    switch (tag) {
      case 'rect': grp = buildRect(el, info, mm, z); break;
      case 'circle': grp = buildCircle(el, info, mm, z); break;
      case 'ellipse': grp = buildEllipse(el, info, mm, z); break;
      case 'line': grp = buildLine(el, info, mm, z); break;
      case 'polygon': case 'polyline': grp = buildPolygon(el, info, mm, z); break;
      case 'path': grp = buildPath(el, info, mm, z); break;
      case 'text': grp = buildText(el, info, mm, z); break;
    }
    if (!grp) return null;
    grp.userData.objectId = objectIdOf(el);
    grp.userData.svgEl = el;
    /* 自动接触阴影：按几何包围盒投影到地面 */
    if (tag !== 'text') {
      let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9, mnz = 1e9, mxz = -1e9, hasMesh = false;
      grp.children.forEach(o => {
        if (o.isMesh && o.geometry) {
          o.geometry.computeBoundingBox();
          const bb = o.geometry.boundingBox;
          if (!bb) return;
          mnx = Math.min(mnx, bb.min.x); mxx = Math.max(mxx, bb.max.x);
          mny = Math.min(mny, bb.min.y); mxy = Math.max(mxy, bb.max.y);
          mnz = Math.min(mnz, bb.min.z); mxz = Math.max(mxz, bb.max.z);
          hasMesh = true;
        }
      });
      const bw = mxx - mnx, bh = mxy - mny;
      if (hasMesh && mny < 0.95 && bw > 0.08 && bw <= 2.3 && bh <= 3.0) {
        const w = Math.max(0.18, bw);
        const d = Math.max(0.2, mxz - mnz);
        const blob = new THREE.Mesh(blobGeo, blobMat);
        blob.rotation.x = -Math.PI / 2;
        blob.position.set((mnx + mxx) / 2, 0.011, (mnz + mxz) / 2 + 0.03);
        blob.scale.set(w * 1.12, Math.max(0.34, d * 1.05), 1);
        blob.userData.shared = true;
        blob.renderOrder = -2;
        grp.add(blob);
      }
    }
    return grp;
  }

  function disposeActor(obj) {
    obj.traverse(o => {
      if (o.geometry && !o.userData.shared) o.geometry.dispose();
      if (o.material && o.material.map) {
        o.material.map.dispose();
        o.material.dispose();
        matCache.delete(o.material.userData && o.material.userData.cacheKey);
      }
    });
  }

  function rebuildElement(el) {
    if (isSkipped(el)) return;
    const old = actors.get(el);
    if (old) {
      actorRoot.remove(old);
      disposeActor(old);
      actors.delete(el);
    }
    const grp = createActor(el);
    if (grp) {
      actorRoot.add(grp);
      actors.set(el, grp);
    }
  }

  function rebuildTree(node) {
    if (!(node instanceof Element)) return;
    if (node !== svgEl && node.matches && node.matches(VISUAL_SEL)) rebuildElement(node);
    if (node.querySelectorAll) node.querySelectorAll(VISUAL_SEL).forEach(el => rebuildElement(el));
  }

  function removeTree(node) {
    if (!(node instanceof Element)) return;
    if (actors.has(node)) {
      const obj = actors.get(node);
      actorRoot.remove(obj); disposeActor(obj);
      actors.delete(node);
    }
    if (node.querySelectorAll) {
      node.querySelectorAll('*').forEach(el => {
        if (actors.has(el)) {
          const obj = actors.get(el);
          actorRoot.remove(obj); disposeActor(obj);
          actors.delete(el);
        }
      });
    }
  }

  /* 初始构建 */
  svgEl.querySelectorAll(VISUAL_SEL).forEach(el => rebuildElement(el));

  /* ---------- DOM 变更 → 3D 同步 ---------- */
  const observer = new MutationObserver(records => {
    const rebuildJobs = new Set();
    for (const rec of records) {
      if (rec.type === 'attributes') {
        const t = rec.target;
        if (!(t instanceof Element) || t === svgEl) continue;
        if (rec.attributeName === 'class') continue;
        if (isSkipped(t)) continue;
        if (t.matches && t.matches(VISUAL_SEL)) rebuildJobs.add(t);
        else if (t.querySelectorAll) {
          t.querySelectorAll(VISUAL_SEL).forEach(e => rebuildJobs.add(e));
        }
      } else if (rec.type === 'childList') {
        rec.removedNodes.forEach(n => {
          if (n.nodeType === 1) removeTree(n);
          else if (n.nodeType === 3 && rec.target && rec.target.closest) {
            const host = rec.target.closest('text');
            if (host) rebuildJobs.add(host);
          }
        });
        rec.addedNodes.forEach(n => {
          if (n.nodeType === 3) {
            const host = n.parentElement && n.parentElement.closest('text');
            if (host) rebuildJobs.add(host);
            return;
          }
          if (!(n instanceof Element)) return;
          if (isSkipped(n)) return;
          if (n.matches && n.matches(VISUAL_SEL)) rebuildJobs.add(n);
          if (n.querySelectorAll) n.querySelectorAll(VISUAL_SEL).forEach(e => { if (!isSkipped(e)) rebuildJobs.add(e); });
        });
      } else if (rec.type === 'characterData') {
        const host = rec.target.parentElement && rec.target.parentElement.closest('text');
        if (host) rebuildJobs.add(host);
      }
    }
    if (rebuildJobs.size) {
      rebuildJobs.forEach(el => { if (el.isConnected) rebuildElement(el); });
    }
  });
  observer.observe(svgEl, { attributes: true, childList: true, subtree: true, characterData: true });

  /* ---------- 交互：射线拾取 ---------- */
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  let downPt = null;

  function pickObject(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((clientX - r.left) / r.width) * 2 - 1;
    mouse.y = -((clientY - r.top) / r.height) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    const hits = raycaster.intersectObjects(actorRoot.children, true);
    for (const h of hits) {
      let o = h.object;
      while (o) {
        if (o.userData && o.userData.objectId) return o.userData.objectId;
        o = o.parent;
      }
    }
    return null;
  }

  canvas.addEventListener('pointerdown', e => { downPt = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', e => {
    if (!downPt) return;
    const moved = Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y);
    downPt = null;
    if (moved > 6) return;
    const oid = pickObject(e.clientX, e.clientY);
    if (!oid) return;
    const target = svgEl.querySelector(`[data-object="${CSS.escape(oid)}"]`);
    if (target) target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  canvas.addEventListener('pointermove', e => {
    if (e.buttons) return;
    const oid = pickObject(e.clientX, e.clientY);
    canvas.style.cursor = oid ? 'pointer' : 'grab';
  });

  /* ---------- 相机：指针微移视角 + 拖拽旋转 + 滚轮缩放 ---------- */
  let camAz = -0.14, camEl = 0.13, targetAz = camAz, targetEl = camEl;
  let orbitAz = 0, orbitEl = 0, camDist = 10.4;
  const BASE_AZ = -0.14, BASE_EL = 0.13;
  function clampEl(v) { return Math.max(0.02, Math.min(0.72, v)); }
  stageEl.addEventListener('pointermove', e => {
    if (drag && e.buttons) return;
    const r = stageEl.getBoundingClientRect();
    const dx = (e.clientX - r.left) / r.width - 0.5;
    const dy = (e.clientY - r.top) / r.height - 0.5;
    targetAz = BASE_AZ + orbitAz + dx * 0.32;
    targetEl = clampEl(BASE_EL + orbitEl - dy * 0.2);
  });
  stageEl.addEventListener('pointerleave', () => {
    targetAz = BASE_AZ + orbitAz;
    targetEl = clampEl(BASE_EL + orbitEl);
  });
  stageEl.addEventListener('wheel', e => {
    camDist = Math.max(8.4, Math.min(13.5, camDist + e.deltaY * 0.008));
    e.preventDefault();
  }, { passive: false });
  let drag = null;
  canvas.addEventListener('pointerdown', e => {
    drag = { x: e.clientX, y: e.clientY, moved: 0 };
  });
  window.addEventListener('pointermove', e => {
    if (!drag || !(e.buttons & 1)) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    orbitAz = Math.max(-1.1, Math.min(1.1, orbitAz + dx * 0.007));
    orbitEl = Math.max(-0.12, Math.min(0.55, orbitEl + dy * 0.004));
    targetAz = BASE_AZ + orbitAz;
    targetEl = clampEl(BASE_EL + orbitEl);
  });
  window.addEventListener('pointerup', () => { setTimeout(() => { drag = null; }, 0); });

  /* ---------- 提示高亮光晕 ---------- */
  function makeGlowTex() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,196,92,.95)');
    gr.addColorStop(0.45, 'rgba(255,160,60,.45)');
    gr.addColorStop(1, 'rgba(255,150,50,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const glowSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTex(), transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.NormalBlending, opacity: 0.5
  }));
  glowSprite.visible = false;
  glowSprite.renderOrder = 6;
  scene.add(glowSprite);

  function updateHint(time) {
    const hintEl = svgEl.querySelector('.hit.hint');
    if (hintEl) {
      try {
        const bb = hintEl.getBBox();
        const mm = relMatrix(hintEl);
        if (mm && bb.width > 0) {
          const xs = [bb.x, bb.x + bb.width], ys = [bb.y, bb.y + bb.height];
          let minWx = 1e9, maxWx = -1e9, minWy = 1e9, maxWy = -1e9;
          xs.forEach(x => ys.forEach(y => {
            const px = (mm.a * x + mm.c * y + mm.e - CX) * S;
            const py = (CY - (mm.b * x + mm.d * y + mm.f)) * S;
            minWx = Math.min(minWx, px); maxWx = Math.max(maxWx, px);
            minWy = Math.min(minWy, py); maxWy = Math.max(maxWy, py);
          }));
          const w = maxWx - minWx, h = maxWy - minWy;
          const s = Math.max(w, h, 0.55) * 1.35;
          glowSprite.position.set((minWx + maxWx) / 2, (minWy + maxWy) / 2, 0.4);
          glowSprite.scale.set(s, s, 1);
          glowSprite.material.opacity = 0.34 + 0.2 * Math.sin(time * 0.0055);
          glowSprite.visible = true;
          return;
        }
      } catch (e) {}
    }
    glowSprite.visible = false;
  }

  /* ---------- 抖动反馈 ---------- */
  let shakeStart = 0;
  new MutationObserver(() => {
    if (stageEl.classList.contains('shake')) shakeStart = performance.now();
  }).observe(stageEl, { attributes: true, attributeFilter: ['class'] });

  /* ---------- 尺寸自适应 ---------- */
  function resize() {
    const r = stageEl.getBoundingClientRect();
    if (!r.width || !r.height) return;
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;
    camera.updateProjectionMatrix();
  }
  if (window.ResizeObserver) new ResizeObserver(resize).observe(stageEl);
  window.addEventListener('resize', resize);

  /* ---------- 渲染循环 ---------- */
  const clock = new THREE.Clock();
  let rafId = 0;
  function frame() {
    rafId = requestAnimationFrame(frame);
    const t = performance.now();
    camAz += (targetAz - camAz) * 0.08;
    camEl += (targetEl - camEl) * 0.08;
    const R = camDist;
    let camX = Math.sin(camAz) * Math.cos(camEl) * R;
    let camY = TARGET.y + Math.sin(camEl) * R;
    let camZ = Math.cos(camAz) * Math.cos(camEl) * R;
    if (shakeStart && t - shakeStart < 600) {
      const k = 1 - (t - shakeStart) / 600;
      camX += Math.sin(t * 0.06) * 0.09 * k;
      camY += Math.cos(t * 0.05) * 0.05 * k;
    }
    camera.position.set(camX, camY, camZ);
    camera.lookAt(TARGET);
    updateHint(t);
    renderer.render(scene, camera);
  }
  frame();

  /* 供调试 / 录屏脚本：把 SVG 逻辑对象投影为屏幕坐标 */
  function projectObject(oid) {
    const targetEl = svgEl.querySelector(`[data-object="${CSS.escape(oid)}"]`);
    if (!targetEl) return null;
    const box = new THREE.Box3();
    let has = false;
    actors.forEach((grp, el) => {
      if (!targetEl.contains(el)) return;
      grp.updateMatrixWorld(true);
      grp.traverse(o => {
        if (o.isMesh && !o.userData.shared && o.geometry) {
          o.geometry.computeBoundingBox();
          const bb = o.geometry.boundingBox;
          if (bb) { box.expandByPoint(new THREE.Vector3(bb.min.x, bb.min.y, bb.min.z)); box.expandByPoint(new THREE.Vector3(bb.max.x, bb.max.y, bb.max.z)); has = true; }
        }
      });
    });
    if (!has || box.isEmpty()) return null;
    const c = box.getCenter(new THREE.Vector3());
    const v = c.clone().project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height };
  }
  canvas.dataset.actors = String(actors.size);
  window.__s3d = { scene, camera, renderer, actors, project: projectObject };
  return { scene, camera, renderer, actors };
}
