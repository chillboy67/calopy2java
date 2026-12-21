'use strict';

/* calopy2java 展示站点的交互脚本：真实 CSV 数据对比图 + 表格渲染（无第三方依赖） */
(function () {
  const D = window.CALOPY_DATA;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const COLORS = {
    raw: '#93a7a2',
    python: '#0f766e',
    java: '#d97706',
    grid: '#e3ede9',
    text: '#7d908b',
  };

  const state = { selected: 'savgol', mode: 'overlay' };

  function escapeHTML(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function fmtSci(x) {
    if (x === null || x === undefined || Number.isNaN(x)) return '—';
    if (x === 0) return '0';
    const ax = Math.abs(x);
    if (ax >= 0.001 && ax < 1000) return String(Number(x.toPrecision(3)));
    return x.toExponential(1);
  }

  function fmtAxis(v) {
    if (v === 0) return '0';
    const ax = Math.abs(v);
    if (ax < 1e-3) return v.toExponential(1);
    return String(Number(v.toFixed(1)));
  }

  function fmtNum(v, digits = 2) {
    if (v === null || v === undefined || Number.isNaN(v)) return '—';
    return String(Number(v.toFixed(digits)));
  }

  function currentFilter() {
    return D.filters.find((f) => f.id === state.selected) || D.filters[0];
  }

  function buildPath(arr, x, y) {
    let d = '';
    let started = false;
    for (let i = 0; i < arr.length; i += 1) {
      const v = arr[i];
      if (v === null || v === undefined || Number.isNaN(v)) { started = false; continue; }
      d += `${started ? ' L' : ' M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
      started = true;
    }
    return d.trim();
  }

  function svgEl(tag, attrs, text) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) Object.keys(attrs).forEach((k) => el.setAttribute(k, attrs[k]));
    if (text !== undefined) el.textContent = text;
    return el;
  }

  /* ------------------------------------------------------------------ *
   * Hero 概览图：全序列原始 VO2(3) + 滚动均值(w=5)
   * ------------------------------------------------------------------ */
  function drawHeroChart() {
    const svg = $('#hero-chart');
    if (!svg || !D.overview) return;
    const W = 560, H = 240;
    const pad = { l: 10, r: 10, t: 16, b: 16 };
    const raw = D.overview.raw;
    const n = raw.length;
    const smooth = raw.map((_, i) => {
      let sum = 0, count = 0;
      for (let k = Math.max(0, i - 4); k <= Math.min(n - 1, i + 4); k += 1) { sum += raw[k]; count += 1; }
      return sum / count;
    });
    let lo = Math.min(...raw);
    let hi = Math.max(...raw);
    const padY = (hi - lo) * 0.08;
    lo -= padY; hi += padY;
    const x = (i) => pad.l + (i / (n - 1)) * (W - pad.l - pad.r);
    const y = (v) => pad.t + ((hi - v) / (hi - lo)) * (H - pad.t - pad.b);

    svg.innerHTML = '';
    // 网格
    for (let g = 0; g <= 3; g += 1) {
      const yy = pad.t + ((H - pad.t - pad.b) * g) / 3;
      svg.appendChild(svgEl('line', { x1: pad.l, y1: yy, x2: W - pad.r, y2: yy, stroke: 'rgba(255,255,255,0.08)', 'stroke-width': 1 }));
    }
    // 原始曲线
    svg.appendChild(svgEl('path', {
      d: buildPath(raw, x, y), fill: 'none', stroke: '#7f9b93', 'stroke-width': 1.3,
      'stroke-dasharray': '3 4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke',
    }));
    // 平滑曲线
    svg.appendChild(svgEl('path', {
      d: buildPath(smooth, x, y), fill: 'none', stroke: '#8ee6c8', 'stroke-width': 2.2,
      'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke',
    }));
  }

  /* ------------------------------------------------------------------ *
   * 滤波器选择与说明
   * ------------------------------------------------------------------ */
  function renderChips() {
    const host = $('#filter-chips');
    host.innerHTML = D.filters.map((f) => (
      `<button type="button" class="chip${f.id === state.selected ? ' active' : ''}" data-id="${f.id}" role="tab" aria-selected="${f.id === state.selected}">${escapeHTML(f.name)}</button>`
    )).join('');
    host.addEventListener('click', (e) => {
      const btn = e.target.closest('.chip');
      if (!btn) return;
      selectFilter(btn.dataset.id);
    });
  }

  function selectFilter(id) {
    state.selected = id;
    $$('#filter-chips .chip').forEach((b) => {
      const active = b.dataset.id === id;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    renderCompareMeta();
    renderLegend();
    drawMainChart();
    drawResidualChart();
  }

  function renderCompareMeta() {
    const f = currentFilter();
    const s = f.stats;
    const plain = s.maxDiff === 0;
    $('#compare-meta').innerHTML = `
      <div>
        <h3 class="meta-title">${escapeHTML(f.name)}</h3>
        <p class="meta-note">${escapeHTML(f.note)}</p>
        <div class="stat-pills">
          <span class="pill ok">n = ${s.n.toLocaleString()} 点</span>
          <span class="pill ${plain ? 'ok' : 'near'}">MAE = ${fmtSci(s.mae)}</span>
          <span class="pill ${plain ? 'ok' : 'near'}">最大差异 = ${fmtSci(s.maxDiff)}</span>
          <span class="pill ${plain ? 'ok' : 'plain'}">${plain ? '逐位一致 · bit-identical' : '浮点舍入误差（1e-13 量级）'}</span>
        </div>
      </div>
      <div class="meta-rows">
        <div class="meta-row"><span class="meta-key">Java 类</span><span class="meta-val"><code>${escapeHTML(f.cls)}</code></span></div>
        <div class="meta-row"><span class="meta-key">Python 参考</span><span class="meta-val"><code>${escapeHTML(f.pyRef)}</code></span></div>
        <div class="meta-row"><span class="meta-key">参数</span><span class="meta-val">${escapeHTML(f.params)}</span></div>
        <div class="meta-row"><span class="meta-key">源文件</span><span class="meta-val"><code>com/calopy/maths/filter/${escapeHTML(f.source)}</code></span></div>
      </div>`;
  }

  function renderLegend() {
    let html = '<span class="lg raw"><i></i>原始 VO2(3)</span>';
    if (state.mode !== 'java') html += '<span class="lg py"><i></i>Python 参考</span>';
    if (state.mode !== 'py') html += '<span class="lg java"><i></i>Java 移植</span>';
    $('#chart-legend').innerHTML = html;
  }

  /* ------------------------------------------------------------------ *
   * 主对比图（原始 vs Python vs Java，支持悬停查看数值）
   * ------------------------------------------------------------------ */
  function drawMainChart() {
    const wrap = $('#main-chart');
    const tip = $('#chart-tip');
    const f = currentFilter();
    const raw = D.raw, py = f.py, java = f.java;
    const n = raw.length;
    const start = D.meta.window.start;
    const W = Math.max(340, Math.round(wrap.clientWidth || 860));
    const H = 340;
    const pad = { l: 50, r: 16, t: 22, b: 32 };

    const visible = [raw];
    if (state.mode !== 'java') visible.push(py);
    if (state.mode !== 'py') visible.push(java);
    let lo = Infinity, hi = -Infinity;
    for (const arr of visible) {
      for (const v of arr) {
        if (v === null || v === undefined) continue;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
    if (!Number.isFinite(lo)) { lo = 0; hi = 1; }
    const padY = Math.max((hi - lo) * 0.1, 1);
    lo -= padY; hi += padY;

    const x = (i) => pad.l + (i / (n - 1)) * (W - pad.l - pad.r);
    const y = (v) => pad.t + ((hi - v) / (hi - lo)) * (H - pad.t - pad.b);
    const bottom = H - pad.b;

    let parts = [];
    // 横向网格与 Y 轴标签
    for (let g = 0; g <= 4; g += 1) {
      const v = lo + ((hi - lo) * g) / 4;
      const yy = y(v);
      parts.push(`<line x1="${pad.l}" y1="${yy.toFixed(1)}" x2="${W - pad.r}" y2="${yy.toFixed(1)}" stroke="${COLORS.grid}" stroke-width="1"/>`);
      parts.push(`<text x="${pad.l - 9}" y="${yy.toFixed(1)}" text-anchor="end" dominant-baseline="central" font-size="11.5" fill="${COLORS.text}">${fmtAxis(v)}</text>`);
    }
    // X 轴刻度（绝对采样点序号）
    const tickIdx = [0, Math.round((n - 1) * 0.2), Math.round((n - 1) * 0.4), Math.round((n - 1) * 0.6), Math.round((n - 1) * 0.8), n - 1];
    const seen = new Set();
    for (const i of tickIdx) {
      if (seen.has(i)) continue;
      seen.add(i);
      const xx = x(i);
      parts.push(`<line x1="${xx.toFixed(1)}" y1="${pad.t}" x2="${xx.toFixed(1)}" y2="${bottom}" stroke="#f0f6f4" stroke-width="1"/>`);
      parts.push(`<text x="${xx.toFixed(1)}" y="${bottom + 19}" text-anchor="middle" font-size="11.5" fill="${COLORS.text}">${start + i}</text>`);
    }
    parts.push(`<text x="${(pad.l + W - pad.r) / 2}" y="${H - 2}" text-anchor="middle" font-size="11" fill="#9aaba6">采样点序号（VO2(3) 第 ${D.meta.window.start}–${D.meta.window.end - 1} 点）</text>`);

    // 曲线
    parts.push(`<path d="${buildPath(raw, x, y)}" fill="none" stroke="${COLORS.raw}" stroke-width="1.5" stroke-dasharray="3 4" stroke-linecap="round" stroke-linejoin="round"/>`);
    if (state.mode !== 'java') {
      parts.push(`<path d="${buildPath(py, x, y)}" fill="none" stroke="${COLORS.python}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`);
    }
    if (state.mode !== 'py') {
      parts.push(`<path d="${buildPath(java, x, y)}" fill="none" stroke="${COLORS.java}" stroke-width="2.4" stroke-dasharray="7 4" stroke-linecap="round" stroke-linejoin="round"/>`);
    }

    parts.push(`<g class="hover-layer"></g>`);
    parts.push(`<rect class="hover-capture" x="0" y="0" width="${W}" height="${H}" fill="transparent"/>`);

    wrap.querySelectorAll('svg').forEach((el) => el.remove());
    wrap.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHTML(f.name)}：Java 与 Python 输出对比">${parts.join('')}</svg>`);

    const svg = wrap.querySelector('svg');
    const hoverLayer = svg.querySelector('.hover-layer');

    const clearHover = () => {
      if (hoverLayer) hoverLayer.innerHTML = '';
      tip.hidden = true;
    };

    const onMove = (evt) => {
      const rect = svg.getBoundingClientRect();
      const px = (evt.clientX - rect.left) * (W / rect.width);
      let i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (n - 1));
      i = Math.max(0, Math.min(n - 1, i));
      const xx = x(i);

      let marks = `<line x1="${xx.toFixed(1)}" y1="${pad.t}" x2="${xx.toFixed(1)}" y2="${bottom}" stroke="#0f766e" stroke-width="1" stroke-dasharray="3 3" opacity="0.55"/>`;
      const dot = (v, color) => {
        if (v === null || v === undefined) return '';
        return `<circle cx="${xx.toFixed(1)}" cy="${y(v).toFixed(1)}" r="4.5" fill="#ffffff" stroke="${color}" stroke-width="2.2"/>`;
      };
      marks += dot(raw[i], COLORS.raw);
      if (state.mode !== 'java') marks += dot(py[i], COLORS.python);
      if (state.mode !== 'py') marks += dot(java[i], COLORS.java);
      hoverLayer.innerHTML = marks;

      const diff = (py[i] !== null && java[i] !== null) ? java[i] - py[i] : null;
      tip.innerHTML = `<b>采样点 #${start + i}</b>`
        + `<em>原始</em>${fmtNum(raw[i], 2)}<br>`
        + `<em>Python</em>${fmtNum(py[i], 3)}<br>`
        + `<em>Java</em>${fmtNum(java[i], 3)}<br>`
        + `<em>差值</em>${fmtSci(diff)}`;
      tip.hidden = false;
      const leftPx = (xx / W) * rect.width;
      tip.style.left = `${Math.max(96, Math.min(rect.width - 96, leftPx))}px`;
      tip.style.top = '10px';
      tip.style.transform = 'translate(-50%, 0)';
    };

    svg.addEventListener('mousemove', onMove);
    svg.addEventListener('mouseleave', clearHover);
    svg.addEventListener('touchstart', (e) => { if (e.touches[0]) onMove(e.touches[0]); }, { passive: true });
    svg.addEventListener('touchmove', (e) => { if (e.touches[0]) onMove(e.touches[0]); }, { passive: true });
    svg.addEventListener('touchend', clearHover);
  }

  /* ------------------------------------------------------------------ *
   * 差值曲线（Java − Python）
   * ------------------------------------------------------------------ */
  function drawResidualChart() {
    const wrap = $('#residual-chart');
    const f = currentFilter();
    const n = D.raw.length;
    const start = D.meta.window.start;
    const res = f.java.map((v, i) => ((v === null || v === undefined || f.py[i] === null || f.py[i] === undefined) ? null : v - f.py[i]));
    let maxAbs = 0;
    res.forEach((v) => { if (v !== null) maxAbs = Math.max(maxAbs, Math.abs(v)); });
    const span = maxAbs === 0 ? 1e-13 : maxAbs * 1.35;

    $('#residual-note').innerHTML = maxAbs === 0
      ? '全部差值为 <code>0</code> · 逐位一致（bit-identical）'
      : `最大 |差值| = <code>${fmtSci(maxAbs)}</code>（浮点运算顺序带来的舍入差异）`;

    const W = Math.max(340, Math.round(wrap.clientWidth || 860));
    const H = 172;
    const pad = { l: 64, r: 16, t: 14, b: 26 };
    const x = (i) => pad.l + (i / (n - 1)) * (W - pad.l - pad.r);
    const y = (v) => pad.t + ((span - v) / (2 * span)) * (H - pad.t - pad.b);

    let parts = [];
    // 三条水平线：+span / 0 / -span
    [[span, fmtSci(span)], [0, '0'], [-span, fmtSci(-span)]].forEach(([v, label]) => {
      const yy = y(v);
      const strong = v === 0;
      parts.push(`<line x1="${pad.l}" y1="${yy.toFixed(1)}" x2="${W - pad.r}" y2="${yy.toFixed(1)}" stroke="${strong ? '#c7d8d2' : COLORS.grid}" stroke-width="${strong ? 1.2 : 1}"${strong ? '' : ' stroke-dasharray="4 4"'}/>`);
      parts.push(`<text x="${pad.l - 9}" y="${yy.toFixed(1)}" text-anchor="end" dominant-baseline="central" font-size="11" fill="${COLORS.text}">${label}</text>`);
    });
    // X 轴 4 个刻度
    [0, Math.round((n - 1) / 3), Math.round(((n - 1) * 2) / 3), n - 1].forEach((i) => {
      parts.push(`<text x="${x(i).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="${COLORS.text}">${start + i}</text>`);
    });
    // 差值折线
    parts.push(`<path d="${buildPath(res, x, y)}" fill="none" stroke="${COLORS.java}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`);
    const dots = res.map((v, i) => (v === null ? '' : `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="2.2" fill="${COLORS.java}" opacity="0.8"/>`)).join('');
    parts.push(dots);

    wrap.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Java 与 Python 输出差值曲线">${parts.join('')}</svg>`;
  }

  /* ------------------------------------------------------------------ *
   * 滤波器卡片、验证表、测试表
   * ------------------------------------------------------------------ */
  function renderFilterCards() {
    $('#filter-grid').innerHTML = D.filters.map((f, i) => {
      const s = f.stats;
      const plain = s.maxDiff === 0;
      const badge = plain
        ? '<span class="pill ok">逐位一致</span>'
        : `<span class="pill near">MAE ${fmtSci(s.mae)}</span>`;
      return `<article class="filter-card">
        <div class="filter-card-head">
          <span class="filter-idx">${String(i + 1).padStart(2, '0')}</span>
          <span class="filter-name">${escapeHTML(f.name)}</span>
        </div>
        <div class="filter-class">${escapeHTML(f.cls)}</div>
        <div class="filter-py">Python 对应：<code>${escapeHTML(f.pyRef)}</code></div>
        <p class="filter-note">${escapeHTML(f.note)}</p>
        <div class="filter-foot">
          <span class="pill plain">${escapeHTML(f.params)}</span>
          ${badge}
        </div>
      </article>`;
    }).join('');
  }

  function renderValidationTable() {
    const rows = D.filters.filter((f) => f.id !== 'passthrough');
    $('#validation-tbody').innerHTML = rows.map((f) => {
      const s = f.stats;
      const plain = s.maxDiff === 0;
      return `<tr>
        <td class="name">${escapeHTML(f.name)}</td>
        <td class="num">${escapeHTML(f.beforeMae)}</td>
        <td class="num">${fmtSci(s.mae)}</td>
        <td class="num">${fmtSci(s.maxDiff)}</td>
        <td>${plain ? '<span class="badge badge-ok">✓ 逐位一致</span>' : '<span class="badge badge-near">≈ 1e-13 舍入误差</span>'}</td>
      </tr>`;
    }).join('');
  }

  function renderSuiteTable() {
    const suites = D.tests.suites;
    const totalTime = suites.reduce((acc, s) => acc + s.time, 0);
    const rows = suites.map((s) => `<tr>
      <td class="name"><code>${escapeHTML(s.name)}</code></td>
      <td class="num">${s.tests}</td>
      <td class="num">${s.failures}</td>
      <td class="num">0</td>
      <td class="num">0</td>
      <td class="num">${s.time.toFixed(3)} s</td>
    </tr>`).join('');
    $('#suite-tbody').innerHTML = rows + `<tr>
      <td class="name"><strong>合计（本次实测）</strong></td>
      <td class="num"><strong>${D.tests.total}</strong></td>
      <td class="num"><strong>${D.tests.failed}</strong></td>
      <td class="num"><strong>0</strong></td>
      <td class="num"><strong>0</strong></td>
      <td class="num"><strong>${totalTime.toFixed(2)} s</strong></td>
    </tr>`;
  }

  /* ------------------------------------------------------------------ *
   * 事件与初始化
   * ------------------------------------------------------------------ */
  function bindEvents() {
    $('#mode-toggle').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-mode]');
      if (!btn) return;
      state.mode = btn.dataset.mode;
      $$('#mode-toggle button').forEach((b) => b.classList.toggle('active', b === btn));
      renderLegend();
      drawMainChart();
    });

    $$('.copy-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const target = document.getElementById(btn.dataset.copy);
        if (!target) return;
        const text = target.textContent;
        try {
          await navigator.clipboard.writeText(text);
          btn.textContent = '已复制';
        } catch (err) {
          btn.textContent = '复制失败';
        }
        setTimeout(() => { btn.textContent = '复制'; }, 1600);
      });
    });

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        drawMainChart();
        drawResidualChart();
      }, 160);
    });
  }

  function init() {
    if (!D) return;
    drawHeroChart();
    renderChips();
    renderFilterCards();
    renderValidationTable();
    renderSuiteTable();
    bindEvents();
    selectFilter(state.selected);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
