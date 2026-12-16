/* Charts for the results page: inline SVG / DOM / canvas, no dependencies.
 * Everything that needs text or number formatting receives formatter functions from app.js. */
(function (root) {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function svg(tag, attrs) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    return e;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function reducedMotion() {
    return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* ---------- animated number ---------- */

  function countUp(node, to, format, ms) {
    if (reducedMotion() || !root.requestAnimationFrame || !ms) { node.textContent = format(to); return; }
    var t0 = null;
    function step(ts) {
      if (t0 === null) t0 = ts;
      var p = Math.min(1, (ts - t0) / ms);
      var eased = 1 - Math.pow(1 - p, 3);
      node.textContent = format(to * eased);
      if (p < 1) root.requestAnimationFrame(step); else node.textContent = format(to);
    }
    root.requestAnimationFrame(step);
  }

  /* ---------- line chart with hover / touch tooltip ----------
   * The SVG viewBox is the real pixel width of its box, so text keeps a true 11px size on every screen.
   * pts: [{date, v}]   o: {aria, fmtY(v, step), tip(pt), fmtX(date), baseline (default 0)} */
  var LABEL_PX = 6.8; // generous average width of one 11px tabular digit/symbol

  function niceStep(span, n) {
    var raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), r = raw / mag;
    return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10) * mag;
  }

  function boxWidth(box) {
    var w = box.clientWidth;
    if (!w) return 600;
    var cs = root.getComputedStyle ? root.getComputedStyle(box) : null;
    if (cs) w -= (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    return Math.max(260, Math.round(w));
  }

  function lineChart(box, pts, o) {
    if (box._ro) { box._ro.disconnect(); box._ro = null; }
    var drawnW = drawLine(box, pts, o, boxWidth(box));
    if (!root.ResizeObserver || !pts.length) return;
    box._ro = new root.ResizeObserver(function () {
      if (!box.isConnected) { box._ro.disconnect(); return; }
      var w = boxWidth(box);
      if (Math.abs(w - drawnW) > 2) drawnW = drawLine(box, pts, o, w);
    });
    box._ro.observe(box);
  }

  function drawLine(box, pts, o, W) {
    clear(box);
    if (!pts.length) return W;
    var H = Math.round(Math.min(280, Math.max(180, W * 0.48))), PR = 14, PT = 38, PB = 28;
    var xs = pts.map(function (p) { return Date.parse(p.date + 'T00:00:00Z'); });
    var t0 = xs[0], t1 = xs[xs.length - 1];
    var base = o.baseline === undefined ? 0 : o.baseline;
    var vals = pts.map(function (p) { return p.v; });
    var lo = Math.min(base, Math.min.apply(null, vals)), hi = Math.max(base, Math.max.apply(null, vals));
    if (hi === lo) hi = lo + 1;
    var step = niceStep(hi - lo, H < 220 ? 3 : 5);
    lo = Math.floor(lo / step + 1e-9) * step;
    hi = Math.ceil(hi / step - 1e-9) * step;
    var ticks = [];
    for (var v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v / step) * step);
    var labels = ticks.map(function (v) { return o.fmtY(v, step); });
    var PL = Math.max(36, Math.ceil(Math.max.apply(null, labels.map(function (l) { return l.length; })) * LABEL_PX) + 12);
    function X(i) { return t1 === t0 ? PL + (W - PL - PR) / 2 : PL + (xs[i] - t0) / (t1 - t0) * (W - PL - PR); }
    function Y(v) { return PT + (hi - v) / (hi - lo) * (H - PT - PB); }

    var s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': o.aria, 'class': 'curve-svg' });
    ticks.forEach(function (v, i) {
      s.appendChild(svg('line', { x1: PL, x2: W - PR, y1: Y(v), y2: Y(v), 'class': v === base ? 'zero-line' : 'axis' }));
      var tx = svg('text', { x: PL - 8, y: Y(v) + 4, 'text-anchor': 'end' });
      tx.textContent = labels[i];
      s.appendChild(tx);
    });
    var last = pts.length - 1;
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.v).toFixed(1); }).join(' ');
    s.appendChild(svg('path', { d: d + ' L' + X(last).toFixed(1) + ' ' + Y(base) + ' L' + X(0).toFixed(1) + ' ' + Y(base) + ' Z', 'class': 'area' }));
    var line = svg('path', { d: d, 'class': 'line' });
    s.appendChild(line);
    // first / last date: start-anchored at the plot edge and end-anchored at the right edge, so neither is cut off
    [[0, 'start', PL], [last, 'end', W - PR]].forEach(function (e) {
      if (last === 0 && e[0] !== 0) return;
      var tx = svg('text', { x: last === 0 ? (PL + W - PR) / 2 : e[2], y: H - 6, 'text-anchor': last === 0 ? 'middle' : e[1] });
      tx.textContent = o.fmtX(pts[e[0]].date);
      s.appendChild(tx);
    });

    var tip = svg('g', { 'class': 'tip', visibility: 'hidden' });
    var vline = svg('line', { y1: PT, y2: H - PB, 'class': 'vline' });
    var dot = svg('circle', { r: 5, 'class': 'dot' });
    var bg = svg('rect', { rx: 6, height: 26, 'class': 'tipbg' });
    var label = svg('text', { 'class': 'tiptext', 'text-anchor': 'start' });
    [vline, dot, bg, label].forEach(function (n) { tip.appendChild(n); });
    s.appendChild(tip);

    function show(i) {
      var x = X(i), y = Y(pts[i].v);
      vline.setAttribute('x1', x); vline.setAttribute('x2', x);
      dot.setAttribute('cx', x); dot.setAttribute('cy', y);
      label.textContent = o.tip(pts[i]);
      tip.setAttribute('visibility', 'visible');
      var w = label.getComputedTextLength ? label.getComputedTextLength() : 130;
      var bx = Math.min(Math.max(x - w / 2 - 8, 2), W - w - 18);
      bg.setAttribute('x', bx); bg.setAttribute('y', 2); bg.setAttribute('width', w + 16);
      label.setAttribute('x', bx + 8); label.setAttribute('y', 19);
    }
    function nearest(evt) {
      var r = s.getBoundingClientRect();
      var px = (evt.clientX - r.left) / r.width * W;
      var best = 0, bd = Infinity;
      for (var i = 0; i < pts.length; i++) { var dd = Math.abs(X(i) - px); if (dd < bd) { bd = dd; best = i; } }
      return best;
    }
    s.addEventListener('pointermove', function (e) { show(nearest(e)); });
    s.addEventListener('pointerdown', function (e) { show(nearest(e)); });
    s.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') tip.setAttribute('visibility', 'hidden'); });
    box.appendChild(s);

    var animate = !box._drawn;
    box._drawn = true;
    if (animate && !reducedMotion() && line.getTotalLength) {
      try {
        var len = line.getTotalLength();
        line.style.strokeDasharray = String(len);
        line.style.strokeDashoffset = String(len);
        // two frames instead of a forced layout flush, so charts do not block the first paint
        root.requestAnimationFrame(function () {
          root.requestAnimationFrame(function () {
            line.style.transition = 'stroke-dashoffset .9s ease-out';
            line.style.strokeDashoffset = '0';
          });
        });
      } catch (e) { /* ignore */ }
    }
    return W;
  }

  /* ---------- sparkline (decorative, in the hero) ---------- */
  function sparkline(box, pts, aria) {
    clear(box);
    if (pts.length < 2) return;
    var W = 300, H = 64, P = 4;
    var xs = pts.map(function (p) { return Date.parse(p.date + 'T00:00:00Z'); });
    var t0 = xs[0], t1 = xs[xs.length - 1];
    var vs = pts.map(function (p) { return p.v; });
    var lo = Math.min(0, Math.min.apply(null, vs)), hi = Math.max(0, Math.max.apply(null, vs));
    if (hi === lo) hi = lo + 1;
    function X(i) { return P + (xs[i] - t0) / ((t1 - t0) || 1) * (W - 2 * P); }
    function Y(v) { return P + (hi - v) / (hi - lo) * (H - 2 * P); }
    var s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': aria, 'class': 'spark-svg', preserveAspectRatio: 'none' });
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.v).toFixed(1); }).join(' ');
    var last = pts.length - 1;
    s.appendChild(svg('path', { d: d + ' L' + X(last).toFixed(1) + ' ' + Y(0) + ' L' + X(0).toFixed(1) + ' ' + Y(0) + ' Z', 'class': 'area' }));
    s.appendChild(svg('path', { d: d, 'class': 'line spark-line' }));
    box.appendChild(s);
  }

  /* ---------- horizontal bars (diverging around zero) ----------
   * rows: [{label, value, n, small}]  o: {fmt(v), ariaFor(row)} */
  function bars(box, rows, o) {
    clear(box);
    var list = el('ul', 'bars');
    list.setAttribute('role', 'list');
    var vals = rows.map(function (r) { return r.value; });
    var lo = Math.min(0, Math.min.apply(null, vals)), hi = Math.max(0, Math.max.apply(null, vals));
    var range = (hi - lo) || 1;
    var zero = (0 - lo) / range * 100;
    rows.forEach(function (r) {
      var li = el('li', 'bar-row' + (r.small ? ' small' : ''));
      li.appendChild(el('span', 'bar-label', r.label));
      var track = el('span', 'bar-track');
      track.setAttribute('aria-hidden', 'true');
      var z = el('span', 'bar-zero');
      z.style.left = zero + '%';
      track.appendChild(z);
      var fill = el('span', 'bar-fill ' + (r.value >= 0 ? 'pos' : 'neg'));
      var left = r.value >= 0 ? zero : (r.value - lo) / range * 100;
      fill.style.left = left + '%';
      fill.style.width = Math.max(Math.abs(r.value) / range * 100, 0.6) + '%';
      track.appendChild(fill);
      li.appendChild(track);
      var val = el('span', 'bar-val ' + (r.value > 0 ? 'pos' : (r.value < 0 ? 'neg' : 'zero')), o.fmt(r.value) + (r.small ? ' *' : ''));
      li.appendChild(val);
      li.setAttribute('title', o.ariaFor ? o.ariaFor(r) : r.label);
      list.appendChild(li);
    });
    box.appendChild(list);
  }

  /* ---------- win-rate bars with break-even tick ----------
   * rows: [{label, value (0..100), tick (0..100), n, small}] */
  function winBars(box, rows, o) {
    clear(box);
    var list = el('ul', 'bars');
    list.setAttribute('role', 'list');
    rows.forEach(function (r) {
      var li = el('li', 'bar-row' + (r.small ? ' small' : ''));
      li.appendChild(el('span', 'bar-label', r.label));
      var track = el('span', 'bar-track');
      track.setAttribute('aria-hidden', 'true');
      var fill = el('span', 'bar-fill ' + (r.value >= r.tick ? 'pos' : 'neg'));
      fill.style.left = '0%';
      fill.style.width = Math.max(r.value, 0.6) + '%';
      track.appendChild(fill);
      var tick = el('span', 'bar-tick');
      tick.style.left = r.tick + '%';
      track.appendChild(tick);
      li.appendChild(track);
      li.appendChild(el('span', 'bar-val ' + (r.value >= r.tick ? 'pos' : 'neg'), o.fmt(r.value) + ' · ' + r.n + (r.small ? ' *' : '')));
      li.setAttribute('title', o.ariaFor ? o.ariaFor(r) : r.label);
      list.appendChild(li);
    });
    box.appendChild(list);
  }

  /* ---------- calendar-year heatmap ----------
   * weeks: from SVALogic.heatGrid   o: {aria, monthShort(i0), weekday(i0), tip(cell), onSelect(date), selected} */
  function heatmap(box, weeks, o) {
    clear(box);
    var C = 11, G = 3, P = C + G, LX = 28, TY = 18;
    var W = LX + weeks.length * P, H = TY + 7 * P;
    var s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'group', 'aria-label': o.aria, 'class': 'heat-svg' });
    [0, 2, 4].forEach(function (r) {
      var tx = svg('text', { x: 0, y: TY + r * P + C - 1, 'class': 'heat-text' });
      tx.textContent = o.weekday(r);
      s.appendChild(tx);
    });
    var lastMonth = -1;
    weeks.forEach(function (col, wi) {
      var first = col.filter(function (c) { return c.date; })[0];
      if (first) {
        var m = +first.date.slice(5, 7) - 1;
        if (m !== lastMonth && (first.date.slice(8, 10) <= '07' || wi === 0)) {
          var tx = svg('text', { x: LX + wi * P, y: 11, 'class': 'heat-text' });
          tx.textContent = o.monthShort(m);
          s.appendChild(tx);
          lastMonth = m;
        }
      }
      col.forEach(function (cell, r) {
        if (!cell.date) return;
        var cls = 'hc none';
        if (cell.units !== null) {
          var u = Math.round(cell.units * 100) / 100, a = Math.abs(u);
          var lvl = a < 0.5 ? 1 : a < 1.5 ? 2 : a < 3 ? 3 : 4;
          cls = 'hc ' + (u > 0 ? 'w' + lvl : (u < 0 ? 'l' + lvl : 'z'));
        }
        if (o.selected === cell.date) cls += ' sel';
        var rect = svg('rect', { x: LX + wi * P, y: TY + r * P, width: C, height: C, rx: 2, 'class': cls });
        if (cell.units !== null) {
          var text = o.tip(cell);
          rect.setAttribute('role', 'button');
          rect.setAttribute('tabindex', '0');
          rect.setAttribute('aria-label', text);
          rect.setAttribute('data-date', cell.date);
          var title = svg('title'); title.textContent = text; rect.appendChild(title);
          rect.addEventListener('click', function () { o.onSelect(cell.date); });
          rect.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); o.onSelect(cell.date); }
          });
        }
        s.appendChild(rect);
      });
    });
    box.appendChild(s);
  }

  /* ---------- shareable month report card (canvas -> PNG blob) ----------
   * d: {brand, monthLabel, sub, unitsText, positive, stats:[[label,value,tone]], series:[v...], disclaimer, url, age} */
  var FONT = '"Inter", system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

  function wrap(ctx, text, x, y, maxW, lh) {
    var words = text.split(' '), line = '', yy = y;
    words.forEach(function (w) {
      var test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { ctx.fillText(line, x, yy); line = w; yy += lh; } else line = test;
    });
    if (line) ctx.fillText(line, x, yy);
    return yy;
  }

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function reportCard(d) {
    var fonts = root.document && root.document.fonts && root.document.fonts.load
      ? Promise.all([root.document.fonts.load('400 24px Inter'), root.document.fonts.load('600 24px Inter')]).catch(function () {})
      : Promise.resolve();
    return fonts.then(function () {
      var W = 1080, H = 1350;
      var c = document.createElement('canvas');
      c.width = W; c.height = H;
      var ctx = c.getContext('2d');
      var green = '#34d27a', red = '#ff6b6b', muted = '#98a0b0', text = '#e8ebf0';
      var tone = d.positive ? green : red;

      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0d1016'); g.addColorStop(1, '#141b26');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      var glow = ctx.createRadialGradient(W / 2, 520, 40, W / 2, 520, 620);
      glow.addColorStop(0, d.positive ? 'rgba(52,210,122,.18)' : 'rgba(255,107,107,.16)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

      // logo mark
      rr(ctx, 72, 72, 84, 84, 20); ctx.fillStyle = '#161a22'; ctx.fill();
      ctx.strokeStyle = '#2a3140'; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = green; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(92, 130); ctx.lineTo(113, 108); ctx.lineTo(128, 120); ctx.lineTo(142, 98); ctx.stroke();
      ctx.fillStyle = text; ctx.font = '600 44px ' + FONT; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      ctx.fillText(d.brand, 176, 114);
      // 18+ pill
      ctx.font = '600 30px ' + FONT; var aw = ctx.measureText(d.age).width + 40;
      rr(ctx, W - 72 - aw, 90, aw, 48, 24); ctx.strokeStyle = muted; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = muted; ctx.textAlign = 'center'; ctx.fillText(d.age, W - 72 - aw / 2, 115);

      // title
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = text; ctx.font = '600 76px ' + FONT; ctx.fillText(d.monthLabel, 72, 290);
      ctx.fillStyle = muted; ctx.font = '400 34px ' + FONT; ctx.fillText(d.sub, 72, 345);

      // big number
      ctx.shadowColor = tone; ctx.shadowBlur = 40;
      ctx.fillStyle = tone; ctx.font = '600 190px ' + FONT; ctx.textAlign = 'center';
      ctx.fillText(d.unitsText, W / 2, 580);
      ctx.shadowBlur = 0;
      ctx.fillStyle = muted; ctx.font = '400 36px ' + FONT; ctx.fillText(d.stats[0][0], W / 2, 640);

      // stat cards
      var cw = 296, gap = 24, x0 = 72, y0 = 690;
      d.stats.slice(1).forEach(function (st, i) {
        var x = x0 + i * (cw + gap);
        rr(ctx, x, y0, cw, 150, 24); ctx.fillStyle = '#161a22'; ctx.fill();
        ctx.strokeStyle = '#2a3140'; ctx.lineWidth = 2; ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = muted; ctx.font = '400 28px ' + FONT; ctx.fillText(st[0], x + cw / 2, y0 + 48);
        ctx.fillStyle = st[2] === 'pos' ? green : (st[2] === 'neg' ? red : text);
        ctx.font = '600 52px ' + FONT; ctx.fillText(st[1], x + cw / 2, y0 + 112);
      });

      // mini curve
      var cx = 72, cy = 880, cwid = W - 144, ch = 260;
      rr(ctx, cx, cy, cwid, ch, 24); ctx.fillStyle = '#161a22'; ctx.fill();
      ctx.strokeStyle = '#2a3140'; ctx.stroke();
      var s = [0].concat(d.series);
      if (s.length > 1) {
        var lo = Math.min.apply(null, s), hi = Math.max.apply(null, s);
        if (hi === lo) { hi += 1; lo -= 1; }
        var px = function (i) { return cx + 36 + i / (s.length - 1) * (cwid - 72); };
        var py = function (v) { return cy + 36 + (hi - v) / (hi - lo) * (ch - 72); };
        ctx.setLineDash([8, 8]); ctx.strokeStyle = '#4a5160'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx + 36, py(0)); ctx.lineTo(cx + cwid - 36, py(0)); ctx.stroke(); ctx.setLineDash([]);
        var area = ctx.createLinearGradient(0, cy, 0, cy + ch);
        area.addColorStop(0, d.positive ? 'rgba(52,210,122,.28)' : 'rgba(255,107,107,.25)'); area.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.beginPath(); ctx.moveTo(px(0), py(0));
        s.forEach(function (v, i) { ctx.lineTo(px(i), py(v)); });
        ctx.lineTo(px(s.length - 1), py(0)); ctx.closePath(); ctx.fillStyle = area; ctx.fill();
        ctx.beginPath(); s.forEach(function (v, i) { if (i) ctx.lineTo(px(i), py(v)); else ctx.moveTo(px(i), py(v)); });
        ctx.strokeStyle = tone; ctx.lineWidth = 6; ctx.lineJoin = 'round'; ctx.stroke();
        ctx.beginPath(); ctx.arc(px(s.length - 1), py(s[s.length - 1]), 10, 0, 6.2832); ctx.fillStyle = tone; ctx.fill();
      }

      // footer
      ctx.textAlign = 'left'; ctx.fillStyle = muted; ctx.font = '400 26px ' + FONT;
      var endY = wrap(ctx, d.disclaimer, 72, 1205, W - 144, 36);
      ctx.fillStyle = text; ctx.font = '600 30px ' + FONT; ctx.fillText(d.url, 72, Math.max(endY + 56, 1290));

      return new Promise(function (resolve, reject) {
        c.toBlob(function (b) { if (b) resolve(b); else reject(new Error('toBlob failed')); }, 'image/png');
      });
    });
  }

  root.SVACharts = { countUp: countUp, lineChart: lineChart, sparkline: sparkline, bars: bars, winBars: winBars,
    heatmap: heatmap, reportCard: reportCard, reducedMotion: reducedMotion };
})(typeof window !== 'undefined' ? window : globalThis);
