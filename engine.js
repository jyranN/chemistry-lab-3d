/* =====================================================
   实验原型公共引擎 engine.js（v3 · APP 风格）
   布局：顶栏 → 操作提示条 → 舞台 → Tab 信息区
   报告：完成后弹窗
   ===================================================== */
(function() {
  const IS_TUTORIAL = new URLSearchParams(location.search).get('mode') === 'tutorial';

  function $(s, r=document) { return r.querySelector(s); }
  function $$(s, r=document) { return [...r.querySelectorAll(s)]; }

  /* ---------- 注入公共样式 ---------- */
  function injectCSS() {
    const css = `
      :root{--ink:#1a1a1a;--muted:#8a8d94;--line:#ececef;--soft:#f5f6f8;--accent:#4a90e2;--danger:#ff5b5b;--ok:#3d9a6b;--warm:#ff8a4c}
      *{margin:0;padding:0;box-sizing:border-box}
      body{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Helvetica Neue",Arial,sans-serif;color:var(--ink);background:linear-gradient(180deg,#dfe9f7 0%,#eef3fb 40%,#e6edf8 100%);min-height:100vh;-webkit-font-smoothing:antialiased}

      /* 顶栏 */
      .topbar{position:sticky;top:0;z-index:30;display:flex;align-items:center;gap:10px;padding:10px 14px;background:#fff;border-bottom:1px solid var(--line)}
      .back-button{display:inline-flex;align-items:center;gap:4px;padding:8px 12px;cursor:pointer;font-size:12px}
      .brand{display:flex;align-items:center;gap:7px;font-weight:700;font-size:15px;min-width:0}
      .brand .icon{width:18px;height:18px;color:var(--accent);flex-shrink:0}
      .brand .name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .badge{padding:2px 8px;background:#eaf3ff;color:var(--accent);border-radius:999px;font-size:11px;font-weight:600;flex-shrink:0}
      .spacer{flex:1}
      .btn-secondary{border:none;background:linear-gradient(160deg,#ffffff,#e9eef6);color:#4a5b78;border-radius:12px;padding:8px 14px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;font-family:inherit;box-shadow:0 3px 0 #c2cde0,0 7px 12px rgba(38,58,92,.12);transition:transform .13s,box-shadow .13s}
      .btn-secondary:active{transform:translateY(3px);box-shadow:0 0 0 #c2cde0,0 3px 6px rgba(38,58,92,.1)}
      .back-button{border:none;background:linear-gradient(160deg,#ffffff,#e9eef6);color:#4a5b78;border-radius:12px;box-shadow:0 3px 0 #c2cde0,0 7px 12px rgba(38,58,92,.12);transition:transform .13s,box-shadow .13s}
      .back-button:active{transform:translateY(3px);box-shadow:0 0 0 #c2cde0,0 3px 6px rgba(38,58,92,.1)}

      /* 主体 */
      .main{max-width:880px;margin:0 auto;padding:12px 12px 40px}

      /* 操作提示条 */
      .hintbar{display:flex;align-items:center;gap:10px;padding:11px 14px;background:linear-gradient(135deg,#eaf3ff,#f4f9ff);border:1px solid #d3e4fb;border-radius:14px;margin-bottom:12px;box-shadow:0 3px 0 #c6d8ee,0 8px 14px rgba(38,58,92,.09)}
      .hintbar .dot{flex-shrink:0;width:24px;height:24px;border-radius:50%;background:linear-gradient(160deg,#5ea2ee,#3d7fe0 60%,#2f6ccc);color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 1px 2px rgba(255,255,255,.5),0 2px 4px rgba(45,100,190,.4)}
      .hintbar .txt{flex:1;font-size:14px;line-height:1.5;color:#23405f}
      .hintbar .step{font-size:11px;color:var(--muted);flex-shrink:0;font-variant-numeric:tabular-nums}
      .hintbar.done{background:linear-gradient(135deg,#eafaf1,#f3fcf7);border-color:#c6e8d4}
      .hintbar.done .dot{background:var(--ok)}

      /* 舞台 */
      .stage-wrap{background:linear-gradient(165deg,#ffffff,#f1f5fb 80%);border-radius:16px;padding:10px;box-shadow:0 4px 0 #ccd6e5,0 14px 26px rgba(38,58,92,.13);margin-bottom:12px}
      .stage{position:relative;width:100%;aspect-ratio:3/2;background:linear-gradient(160deg,#f7faff,#eef3f9);border-radius:10px;overflow:hidden;box-shadow:inset 0 2px 5px rgba(90,120,170,.16),inset 0 -1px 3px rgba(255,255,255,.8);transition:transform .18s ease-out;will-change:transform;transform:perspective(1400px) rotateX(2.5deg) rotateY(-1deg)}
      .stage svg{width:100%;height:100%;display:block}
      .s3d-deco{pointer-events:none}
      .stage.stage3d-on{transform:none!important;background:radial-gradient(120% 95% at 50% 30%,#f4f8fd 0%,#e7f0fb 48%,#d4e2f2 100%)}
      .stage.stage3d-on::after{content:"";position:absolute;inset:0;z-index:2;pointer-events:none;border-radius:inherit;box-shadow:inset 0 0 46px rgba(34,62,104,.12),inset 0 -14px 24px rgba(34,62,104,.07);background:radial-gradient(115% 100% at 50% 44%,rgba(255,255,255,0) 58%,rgba(36,66,108,.10) 100%)}
      .stage canvas.s3d-canvas{position:absolute;inset:0;z-index:1;width:100%!important;height:100%!important;display:block;touch-action:none;cursor:grab}
      .hit{cursor:pointer;transition:filter .15s}
      .hit:hover{filter:brightness(1.08) drop-shadow(0 0 6px rgba(74,144,226,.45))}
      .hit.hint{animation:hintPulse 1.1s ease-in-out infinite}
      @keyframes hintPulse{0%,100%{filter:brightness(1.04)}50%{filter:brightness(1.22) drop-shadow(0 0 14px rgba(255,138,76,.75))}}
      .stage.shake{animation:shake .55s}
      @keyframes shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-6px)}40%{transform:translateX(6px)}60%{transform:translateX(-4px)}80%{transform:translateX(4px)}}
      .eq-line{margin-top:8px;text-align:center;font-family:ui-monospace,Menlo,monospace;font-size:12px;color:#6a7d95;word-break:break-word}

      /* Tab 区 */
      .tabs{display:flex;gap:2px;background:linear-gradient(160deg,#ffffff,#eef2f9);border-radius:14px 14px 0 0;padding:6px 6px 0;box-shadow:0 3px 0 #ccd6e5}
      .tab{flex:1;padding:9px 6px;font-size:13px;color:var(--muted);background:none;border:none;border-radius:10px 10px 0 0;cursor:pointer;position:relative;white-space:nowrap;font-family:inherit}
      .tab:hover{color:var(--ink)}
      .tab.active{color:var(--accent);font-weight:700;background:#f3f8ff;box-shadow:inset 0 2px 3px rgba(255,255,255,.9),inset 0 -1px 3px rgba(90,120,170,.14)}
      .tab.active::after{content:"";position:absolute;bottom:0;left:50%;transform:translateX(-50%);width:20px;height:2.5px;background:var(--accent);border-radius:2px;box-shadow:0 1px 3px rgba(61,127,224,.5)}
      .tabpane{background:linear-gradient(165deg,#ffffff,#f4f7fb);border-radius:0 0 14px 14px;padding:14px;min-height:110px;box-shadow:0 4px 0 #ccd6e5,0 12px 22px rgba(38,58,92,.11);margin-bottom:14px}
      .tabpane[data-pane]{display:none}
      .tabpane.active{display:block}

      /* 要点 checklist */
      .checklist{list-style:none;font-size:13.5px}
      .checklist li{padding:6px 0;display:flex;align-items:flex-start;gap:8px;line-height:1.5}
      .checklist .done{color:var(--ok)}
      .checklist .done::before{content:"✓";color:var(--ok);font-weight:700;flex-shrink:0}
      .checklist .todo{color:#4a4d52}
      .checklist .todo::before{content:"○";flex-shrink:0;color:#c0c2c8}

      /* 目的 */
      .goals-list{list-style:none;font-size:13.5px}
      .goals-list li{padding:5px 0;line-height:1.6;display:flex;gap:8px}
      .goals-list li::before{content:"•";color:var(--accent);font-weight:700;flex-shrink:0}

      /* 原理 */
      .principle{font-size:13.5px;color:#4a5a6e;line-height:1.8}
      .principle p{margin:0 0 8px}
      .principle p:last-child{margin-bottom:0}
      .principle .none{color:var(--muted);font-style:italic}

      /* 日志 */
      .log{max-height:220px;overflow-y:auto;background:linear-gradient(170deg,#f4f8fd,#eaf0f8);border-radius:12px;padding:12px;font-size:12.5px;line-height:1.7;box-shadow:inset 0 2px 5px rgba(90,120,170,.16)}
      .log .empty{color:#9ea0a6;font-style:italic}
      .log .ev{color:var(--ink)}
      .log .warn{color:var(--warm)}
      .log .danger{color:var(--danger);font-weight:600}
      .log .ok{color:var(--ok);font-weight:600}

      /* 报告弹窗 */
      .report-backdrop{position:fixed;inset:0;z-index:60;background:rgba(23,36,60,.42);display:flex;align-items:center;justify-content:center;padding:20px;opacity:0;visibility:hidden;transition:opacity .2s,visibility .2s;perspective:900px}
      .report-backdrop.active{opacity:1;visibility:visible}
      .report{width:100%;max-width:420px;max-height:85vh;overflow-y:auto;background:linear-gradient(170deg,#ffffff,#f0f4fa);border-radius:20px;padding:24px 22px;transform:rotateX(12deg) scale(.92);transition:transform .28s cubic-bezier(.2,.8,.3,1);box-shadow:0 8px 0 rgba(160,178,205,.55),0 36px 70px rgba(15,28,52,.35)}
      .report-backdrop.active .report{transform:none}
      .report.danger{border-top:4px solid var(--danger)}
      .report .rlabel{font-size:13px;color:var(--muted)}
      .report .score{font-size:56px;font-weight:900;color:var(--accent);line-height:1.05;margin:2px 0 4px}
      .report.danger .score{color:var(--danger)}
      .report .verdict{font-size:14px;color:var(--ink);margin-bottom:14px;line-height:1.5}
      .report table{width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px}
      .report td{padding:7px 0;border-bottom:1px dashed var(--line)}
      .report td:last-child{text-align:right;font-weight:600}
      .report .acts{display:flex;gap:10px}
      .btn-primary,.report .acts a,.report .acts button{flex:1;text-align:center;padding:12px;border-radius:14px;font-size:14px;font-weight:700;cursor:pointer;text-decoration:none;border:none;font-family:inherit;transition:transform .13s,box-shadow .13s}
      .report .acts a:active,.report .acts button:active,.btn-primary:active{transform:translateY(3px)}
      .btn-primary{color:#fff;background:linear-gradient(160deg,#5ea2ee,#3d7fe0 60%,#2f6ccc);box-shadow:0 4px 0 #2358a8,0 10px 16px rgba(45,100,190,.35)}
      .btn-primary:active{box-shadow:0 1px 0 #2358a8,0 4px 8px rgba(45,100,190,.3)}
      .report .acts .btn-secondary{color:#4a5b78;background:linear-gradient(160deg,#ffffff,#e9eef6);border:none;box-shadow:0 4px 0 #c2cde0,0 8px 14px rgba(38,58,92,.12)}
      .report .acts .btn-secondary:active{box-shadow:0 1px 0 #c2cde0,0 4px 8px rgba(38,58,92,.1)}

      /* Toast */
      .toast{position:fixed;top:70px;left:50%;transform:translateX(-50%);background:rgba(26,26,26,.92);color:#fff;padding:10px 18px;border-radius:10px;font-size:13px;z-index:9999;animation:toastIn .25s;pointer-events:none;max-width:80vw;text-align:center}
      @keyframes toastIn{from{opacity:0;transform:translate(-50%,-6px)}to{opacity:1;transform:translate(-50%,0)}}
      .toast.danger{background:rgba(255,91,91,.95)}
      .toast.ok{background:rgba(61,154,107,.95)}
    `;
    const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
  }

  /* ---------- 构建公共 DOM ---------- */
  function buildShell(cfg) {
    const title = cfg.title;
    const badge = IS_TUTORIAL ? '教程' : '自由';
    const phase = cfg.phases ? cfg.phases[0] : '准备中';
    const goals = cfg.goals && cfg.goals.length
      ? `<ul class="goals-list">${cfg.goals.map(g => `<li>${g}</li>`).join('')}</ul>`
      : '<div class="principle"><span class="none">暂无</span></div>';
    const principle = cfg.principle
      ? `<div class="principle">${(Array.isArray(cfg.principle) ? cfg.principle : [cfg.principle]).map(p => `<p>${p}</p>`).join('')}</div>`
      : '<div class="principle"><span class="none">暂无</span></div>';

    document.title = `${title} · 交互式实验`;
    document.body.innerHTML = `
<header class="topbar">
  <button class="back-button" id="back-home" aria-label="返回">
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M15 18L9 12l6-6M5 12h13"/></svg>
    <span>返回</span>
  </button>
  <div class="brand">
    <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 2h6l-2 8a4 4 0 1 1-2 0L9 2z"/></svg>
    <span class="name">${title}</span>
    <span class="badge">${badge}</span>
  </div>
  <div class="spacer"></div>
  <span id="phase-label" style="display:none">${phase}</span>
  <button class="btn-secondary" id="reset-top">重新开始</button>
</header>

<main class="main">
  <div class="hintbar" id="hintbar">
    <span class="dot" id="hint-dot">1</span>
    <span class="txt" id="hint-txt">点击舞台中的物体开始操作</span>
    <span class="step" id="hint-step"></span>
  </div>

  <div class="stage-wrap">
    <div class="stage" id="stage">
      <svg id="main-svg" viewBox="0 0 800 540" xmlns="http://www.w3.org/2000/svg"></svg>
    </div>
    ${cfg.eq ? `<div class="eq-line">${cfg.eq}</div>` : ''}
  </div>

  <div class="tabs" id="tabs">
    <button class="tab active" data-pane="pane-check">要点</button>
    <button class="tab" data-pane="pane-goals">实验目的</button>
    <button class="tab" data-pane="pane-principle">实验原理</button>
    <button class="tab" data-pane="pane-log">日志</button>
  </div>
  <div class="tabpane active" data-pane="pane-check">
    <ul class="checklist" id="checklist"></ul>
  </div>
  <div class="tabpane" data-pane="pane-goals">${goals}</div>
  <div class="tabpane" data-pane="pane-principle">${principle}</div>
  <div class="tabpane" data-pane="pane-log">
    <div class="log" id="log"><div class="empty">点击舞台物体开始操作</div></div>
  </div>
</main>

<div class="report-backdrop" id="report-area"></div>
    `;

    /* Tab 切换 */
    $$('.tab').forEach(tab => {
      tab.addEventListener('click', () => {
        $$('.tab').forEach(t => t.classList.remove('active'));
        $$('.tabpane').forEach(p => p.classList.remove('active'));
        tab.classList.add('active');
        const pane = $(`.tabpane[data-pane="${tab.dataset.pane}"]`);
        if (pane) pane.classList.add('active');
      });
    });
  }

  /* ---------- 公共工具 ---------- */
  function toast(msg, dur = 1800, type = '') {
    const t = document.createElement('div');
    t.className = 'toast' + (type ? ' ' + type : '');
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), dur);
  }
  function addLog(text, cls = 'ev') {
    const el = $('#log');
    if (el.querySelector('.empty')) el.innerHTML = '';
    const d = document.createElement('div');
    d.className = cls; d.textContent = text;
    el.appendChild(d);
    el.scrollTop = el.scrollHeight;
  }
  function shake() { $('#stage').classList.remove('shake'); void $('#stage').offsetWidth; $('#stage').classList.add('shake'); }

  /* ---------- 3D 场景增强：透视房间 + 器材立体化 ---------- */
  function enhanceScene3D(svgEl) {
    if (!svgEl || svgEl.querySelector('#s3d-bg')) return;
    /* 一点透视网格线：灭点 (400,340) */
    let rays = '';
    for (let i = -4; i <= 4; i++) {
      const x2 = 400 + i * 130;
      rays += `<line x1="400" y1="340" x2="${x2}" y2="540"/>`;
    }
    const rows = [436, 444, 456, 474, 500, 530].map(y =>
      `<line x1="0" y1="${y}" x2="800" y2="${y}"/>`).join('');
    const bg = `
      <defs>
        <linearGradient id="s3d-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#e9f1fc"/><stop offset="1" stop-color="#dbe6f5"/>
        </linearGradient>
        <linearGradient id="s3d-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#c7d7ee"/><stop offset="1" stop-color="#b2c8e4"/>
        </linearGradient>
        <radialGradient id="s3d-spot" cx=".5" cy=".5" r=".5">
          <stop offset="0" stop-color="rgba(255,255,255,.7)"/><stop offset="1" stop-color="rgba(255,255,255,0)"/>
        </radialGradient>
        <radialGradient id="s3d-vig" cx=".5" cy=".44" r=".75">
          <stop offset=".6" stop-color="rgba(30,50,90,0)"/><stop offset="1" stop-color="rgba(30,50,90,.16)"/>
        </radialGradient>
        <radialGradient id="s3d-contact" cx=".5" cy=".5" r=".5">
          <stop offset="0" stop-color="rgba(28,48,84,.42)"/><stop offset=".6" stop-color="rgba(28,48,84,.2)"/><stop offset="1" stop-color="rgba(28,48,84,0)"/>
        </radialGradient>
        <linearGradient id="s3d-sheen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="rgba(255,255,255,.35)"/><stop offset=".25" stop-color="rgba(255,255,255,.05)"/><stop offset=".6" stop-color="rgba(255,255,255,0)"/><stop offset="1" stop-color="rgba(255,255,255,.12)"/>
        </linearGradient>
        <filter id="s3d-shadow" x="-25%" y="-25%" width="150%" height="165%">
          <feDropShadow dx="0" dy="2.5" stdDeviation=".6" flood-color="#1f3a63" flood-opacity=".32"/>
          <feDropShadow dx="0" dy="10" stdDeviation="9" flood-color="#28406b" flood-opacity=".28"/>
        </filter>
      </defs>
      <g id="s3d-bg">
        <rect x="0" y="0" width="800" height="430" fill="url(#s3d-wall)"/>
        <rect x="0" y="430" width="800" height="110" fill="url(#s3d-floor)"/>
        <rect x="0" y="428" width="800" height="5" fill="#8fa6c8" opacity=".55"/>
        <g stroke="#93aacf" stroke-width="1" opacity=".4">${rays}</g>
        <g stroke="#93aacf" stroke-width="1" opacity=".3">${rows}</g>
        <ellipse cx="400" cy="478" rx="330" ry="46" fill="url(#s3d-spot)"/>
        <rect x="0" y="0" width="800" height="540" fill="url(#s3d-vig)"/>
      </g>
      <g id="s3d-contact-layer"></g>`;
    const apparatus = `<g id="s3d-apparatus" filter="url(#s3d-shadow)">${svgEl.innerHTML}</g>`;
    const glass = `<g id="s3d-glass" pointer-events="none">
        <rect x="0" y="0" width="800" height="540" fill="url(#s3d-sheen)"/>
        <rect x="6" y="6" width="788" height="528" rx="14" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="2"/>
      </g>`;
    svgEl.innerHTML = bg + apparatus + glass;

    /* --- 容器立体化：给玻璃容器矩形补管口椭圆 + 柱面高光 --- */
    const ap = svgEl.querySelector('#s3d-apparatus');
    const isGlassRect = (r) => {
      if (r.getAttribute('fill') !== 'none') return false;
      const w = +r.getAttribute('width'), h = +r.getAttribute('height');
      if (!(w >= 14 && h >= 20)) return false;
      const rx = +(r.getAttribute('rx') || 0);
      if (rx > Math.min(w, h) / 2 && rx > 6) return false;
      return !!r.getAttribute('stroke');
    };
    [...ap.querySelectorAll('rect')].forEach(r => {
      if (!isGlassRect(r)) return;
      const x = +r.getAttribute('x'), y = +r.getAttribute('y');
      const w = +r.getAttribute('width'), h = +r.getAttribute('height');
      const st = r.getAttribute('stroke') || '#5a7090';
      const sw = +r.getAttribute('stroke-width') || 2;
      const ns = 'http://www.w3.org/2000/svg';
      const parent = r.parentNode;
      const frag = document.createDocumentFragment();
      /* 柱面高光条 */
      const hl = document.createElementNS(ns, 'rect');
      hl.setAttribute('x', x + w * 0.16);
      hl.setAttribute('y', y + Math.min(8, h * 0.06));
      hl.setAttribute('width', Math.max(2, w * 0.16));
      hl.setAttribute('height', h - Math.min(14, h * 0.1));
      hl.setAttribute('rx', w * 0.08);
      hl.setAttribute('fill', 'rgba(255,255,255,.42)');
      hl.setAttribute('class', 's3d-deco');
      frag.appendChild(hl);
      /* 管口 / 顶面椭圆（宽容器做口沿，窄容器做管口） */
      const ell = document.createElementNS(ns, 'ellipse');
      if (w >= h * 0.8) {
        ell.setAttribute('cx', x + w / 2);
        ell.setAttribute('cy', y);
        ell.setAttribute('rx', w / 2);
        ell.setAttribute('ry', Math.min(14, w * 0.055));
        ell.setAttribute('fill', 'rgba(255,255,255,.28)');
      } else {
        ell.setAttribute('cx', x + w / 2);
        ell.setAttribute('cy', y);
        ell.setAttribute('rx', w / 2);
        ell.setAttribute('ry', Math.max(2.5, w * 0.14));
        ell.setAttribute('fill', 'rgba(220,235,255,.35)');
      }
      ell.setAttribute('stroke', st);
      ell.setAttribute('stroke-width', sw * 0.8);
      ell.setAttribute('class', 's3d-deco');
      frag.appendChild(ell);
      /* 插到 rect 紧后面 */
      parent.insertBefore(frag, r.nextSibling);
    });
  }

  /* 接触阴影：在布局完成后按实际位置投影（仅在落地物体下） */
  function enhanceContactShadows() {
    const svgEl = $('#main-svg');
    if (!svgEl) return;
    const layer = svgEl.querySelector('#s3d-contact-layer');
    if (!layer) return;
    layer.innerHTML = '';
    const sr = svgEl.getBoundingClientRect();
    if (!sr.width) return;
    const seen = new Set();
    svgEl.querySelectorAll('.hit').forEach(el => {
      if (el.closest('.hit') !== el) return; /* 只取最外层可点物体 */
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const x = (r.left - sr.left) / sr.width * 800;
      const w = r.width / sr.width * 800;
      const yBottom = (r.bottom - sr.top) / sr.height * 540;
      if (yBottom < 300 || w < 30) return;
      const key = Math.round(x) + ':' + Math.round(yBottom);
      if (seen.has(key)) return;
      seen.add(key);
      const ns = 'http://www.w3.org/2000/svg';
      const ell = document.createElementNS(ns, 'ellipse');
      ell.setAttribute('cx', (x + w / 2).toFixed(1));
      ell.setAttribute('cy', (Math.min(yBottom, 478) + 6).toFixed(1));
      ell.setAttribute('rx', Math.max(24, w * 0.45).toFixed(1));
      ell.setAttribute('ry', Math.max(5, w * 0.07).toFixed(1));
      ell.setAttribute('fill', 'url(#s3d-contact)');
      layer.appendChild(ell);
    });
  }

  /* ---------- 操作引导（教程模式强制，自由模式仅提示） ---------- */
  function Guide(cfg, state) {
    this.steps = cfg.tutorial || [];
    this.state = state;
    this.cur = 0;
    this.has = this.steps.length > 0;
    this.blocking = IS_TUTORIAL;
    this.cfg = cfg;
    this.bar = $('#hintbar');
    this.dot = $('#hint-dot');
    this.txt = $('#hint-txt');
    this.stepEl = $('#hint-step');
    this.init();
  }
  Guide.prototype = {
    init() { this.render(); },
    /* 没有 tutorial 时，从 checklist 推导「下一步」 */
    nextFromChecklist() {
      const list = this.cfg.checklist;
      if (!list || !list.length) return null;
      const total = list.length;
      for (let i = 0; i < total; i++) {
        const item = list[i];
        const ok = typeof item.key === 'string' ? !!this.state[item.key]
          : (typeof item.check === 'function' ? item.check(this.state) : false);
        if (!ok) return { text: item.text, idx: i, total };
      }
      return { text: null, idx: total, total };
    },
    render() {
      const s = this.steps[this.cur];
      $$('.hit.hint').forEach(o => o.classList.remove('hint'));

      if (this.has) {
        if (!s) {
          this.bar.classList.add('done');
          this.dot.textContent = '✓';
          this.txt.textContent = '操作步骤已全部完成';
          this.stepEl.textContent = '';
          return;
        }
        this.bar.classList.remove('done');
        this.dot.textContent = this.cur + 1;
        this.txt.textContent = s.tip;
        this.stepEl.textContent = (this.cur + 1) + ' / ' + this.steps.length;
        if (s.target) {
          const el = document.querySelector(`[data-object="${s.target}"]`);
          if (el) el.classList.add('hint');
        }
        return;
      }

      /* 无 tutorial：按 checklist 提示下一步 */
      const nx = this.nextFromChecklist();
      if (!nx) {
        this.bar.classList.remove('done');
        this.dot.textContent = '!';
        this.txt.textContent = '点击舞台中的物体开始操作';
        this.stepEl.textContent = '';
        return;
      }
      if (!nx.text) {
        this.bar.classList.add('done');
        this.dot.textContent = '✓';
        this.txt.textContent = '全部要点已完成';
        this.stepEl.textContent = '';
        return;
      }
      this.bar.classList.remove('done');
      this.dot.textContent = nx.idx + 1;
      this.txt.textContent = '下一步：' + nx.text;
      this.stepEl.textContent = (nx.idx + 1) + ' / ' + nx.total;
    },
    /* 反应/完成阶段仍可推进教程步骤（不阻塞、不弹提示） */
    progress(action) {
      if (!this.has) return;
      const s = this.steps[this.cur];
      if (!s) return;
      const ok = s.check ? s.check(action, null, this.state) : action === s.action;
      if (ok) { this.cur++; this.render(); }
    },
    /* 返回 true 表示允许执行该动作 */
    check(action, target) {
      if (!this.has) return true;
      const s = this.steps[this.cur];
      if (!s) return true;
      const ok = s.check ? s.check(action, target, this.state) : action === s.action;
      if (ok) { this.cur++; this.render(); return true; }
      if (this.blocking) { toast(`第 ${this.cur + 1} 步：${s.tip}`, 2200); return false; }
      return true;
    },
    reset() { this.cur = 0; this.render(); }
  };

  /* ---------- 报告弹窗 ---------- */
  function renderReport(cfg, state) {
    const area = $('#report-area');
    const danger = state.verdict && state.verdict.includes('失败');
    area.innerHTML = `
      <div class="report${danger ? ' danger' : ''}">
        <div class="rlabel">实验得分</div>
        <div class="score">${state.score ?? 100}</div>
        <div class="verdict">${state.verdict || '实验完成'}</div>
        ${cfg.checklistItems ? `<table>${cfg.checklistItems.map(i => `<tr><td>${typeof i === 'string' ? i : i.text}</td><td>${state[i.key] ? '✓' : (i.weight ? '未完成' : '—')}</td></tr>`).join('')}</table>` : ''}
        <div class="acts">
          <button class="btn-primary" id="rpt-retry">再做一次</button>
          <a class="btn-secondary" href="lab-index.html">回首页</a>
        </div>
      </div>`;
    area.classList.add('active');
    $('#rpt-retry').addEventListener('click', () => { area.classList.remove('active'); state.reset(); });
    area.addEventListener('click', (e) => { if (e.target === area) area.classList.remove('active'); });
  }

  /* ---------- 主入口 ---------- */
  function launch(EXP_CONFIG) {
    injectCSS();
    buildShell(EXP_CONFIG);

    /* 注入 SVG */
    $('#main-svg').innerHTML = EXP_CONFIG.svg || '';
    enhanceScene3D($('#main-svg'));

    /* 状态（initState 兼容对象或返回对象的函数） */
    const init = typeof EXP_CONFIG.initState === 'function' ? EXP_CONFIG.initState() : (EXP_CONFIG.initState || {});
    const state = Object.assign({
      phase: 'setup',
      events: [],
      score: 100,
      verdict: '实验完成',
      reset: null
    }, init);

    state.reset = () => {
      if (EXP_CONFIG.onReset) EXP_CONFIG.onReset(state);
      const fresh = typeof EXP_CONFIG.initState === 'function' ? EXP_CONFIG.initState() : (EXP_CONFIG.initState || {});
      if (fresh && typeof fresh === 'object') {
        for (const k of Object.keys(fresh)) {
          if (k === 'phase') continue;
          state[k] = fresh[k];
        }
      }
      if (EXP_CONFIG.reaction) clearInterval(state._iv);
      state.phase = 'setup';
      $('#phase-label').textContent = EXP_CONFIG.phases ? EXP_CONFIG.phases[0] : '准备中';
      $('#report-area').classList.remove('active');
      $('#log').innerHTML = '<div class="empty">点击舞台物体开始操作</div>';
      updateChecklist();
      tut.reset();
      requestAnimationFrame(enhanceContactShadows);
      toast('已重置，可以重新开始', 1200, 'ok');
    };

    const common = { $, $$, toast, addLog, shake, state };

    /* 引导 */
    const tut = new Guide(EXP_CONFIG, state);
    common.tut = tut;

    /* 检查列表 */
    function updateChecklist() {
      if (!EXP_CONFIG.checklist) return;
      $('#checklist').innerHTML = EXP_CONFIG.checklist.map(item => {
        const ok = typeof item.key === 'string' ? !!state[item.key]
          : (typeof item.check === 'function' ? item.check(state) : false);
        return `<li class="${ok ? 'done' : 'todo'}">${item.text}</li>`;
      }).join('');
    }
    updateChecklist();
    common.updateChecklist = updateChecklist;

    /* 交互 */
    if (EXP_CONFIG.actions) {
      $$('.hit').forEach(el => {
        el.addEventListener('click', () => {
          const obj = el.dataset.object;
          const act = EXP_CONFIG.actions[obj];
          if (!act) return;
          if (state.phase !== 'reaction' && state.phase !== 'done') {
            if (!tut.check(obj)) return;
          } else if (tut.progress) {
            tut.progress(obj);
          }
          act(obj, common);
          updateChecklist();
          tut.render();
        });
      });
    }

    /* 反应循环 */
    if (EXP_CONFIG.reaction) {
      const orig = EXP_CONFIG.reaction;
      state.startReaction = () => {
        state.phase = 'reaction';
        $('#phase-label').textContent = '反应进行中';
        state._iv = setInterval(() => {
          const res = orig(state, common);
          updateChecklist();
          tut.render();
          if (res === 'done' || state.phase === 'done') {
            clearInterval(state._iv);
            if (EXP_CONFIG.onDone) EXP_CONFIG.onDone(state, common);
            state.phase = 'done';
            $('#phase-label').textContent = '反应完成';
            if (EXP_CONFIG.assess) EXP_CONFIG.assess(state, common);
            updateChecklist();
            renderReport(EXP_CONFIG, state);
          }
        }, 167);
      };
      common.startReaction = state.startReaction;
    }

    /* 顶栏事件 */
    $('#reset-top').addEventListener('click', () => state.reset());
    $('#back-home').addEventListener('click', () => {
      if (window.__onBack) { window.__onBack(); return; }
      if (document.referrer && document.referrer.includes('lab-index')) history.back();
      else location.href = 'lab-index.html';
    });

    /* 舞台 3D 微透视（桌面端鼠标跟随；WebGL 3D 启用时由 3D 相机接管） */
    const wrapEl = $('.stage-wrap'), stageEl = $('#stage');
    if (wrapEl && stageEl && window.matchMedia && matchMedia('(pointer:fine)').matches) {
      wrapEl.addEventListener('pointermove', (e) => {
        if (stageEl.classList.contains('stage3d-on')) return;
        const r = wrapEl.getBoundingClientRect();
        const dx = (e.clientX - r.left) / r.width - .5;
        const dy = (e.clientY - r.top) / r.height - .5;
        stageEl.style.transform = `perspective(1200px) rotateX(${(2.5 - dy * 7.5).toFixed(2)}deg) rotateY(${(-1 + dx * 9).toFixed(2)}deg)`;
      });
      wrapEl.addEventListener('pointerleave', () => { stageEl.style.transform = ''; });
    }

    /* 初始化 */
    if (EXP_CONFIG.onInit) EXP_CONFIG.onInit(state, common);
    updateChecklist();
    tut.render();
    requestAnimationFrame(enhanceContactShadows);
    setTimeout(enhanceContactShadows, 300);

    /* WebGL 3D 场景（失败时保留 2D 舞台） */
    if (window.__stage3DMount) {
      try { window.__stage3DMount({ svgEl: $('#main-svg'), stageEl }); }
      catch (err) { console.warn('3D 场景不可用，使用 2D 舞台', err); }
    } else if (window.WebGLRenderingContext) {
      import('./stage3d.js')
        .then(m => m.mountStage3D({ svgEl: $('#main-svg'), stageEl }))
        .catch(err => { console.warn('3D 场景不可用，使用 2D 舞台', err); });
    }
  }

  window.LaunchExp = launch;
})();
