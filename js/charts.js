// Small hand-built SVG charts. Every chart carries its data in data-* attributes
// so one delegated pointer handler (in app.js) can show tooltips.

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Line chart for one series on a fixed 0..max scale. points: [{label, value|null}]
export function lineChart(points, { max = 10, height = 96, unit = '' } = {}) {
  const W = 320, H = height, L = 22, R = 30, T = 8, B = 16;
  const n = points.length;
  const x = i => L + (n <= 1 ? 0 : (i * (W - L - R)) / (n - 1));
  const y = v => T + (1 - v / max) * (H - T - B);
  const grid = [0, max / 2, max].map(v =>
    `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${L - 6}" y="${y(v) + 3.5}" text-anchor="end">${v}</text>`).join('');
  // Break the line where days are missing.
  const segs = [];
  let cur = [];
  points.forEach((p, i) => {
    if (p.value == null) { if (cur.length) segs.push(cur); cur = []; return; }
    cur.push(`${x(i).toFixed(1)},${y(p.value).toFixed(1)}`);
  });
  if (cur.length) segs.push(cur);
  const lines = segs.map(s => s.length === 1
    ? `<circle class="dot" r="2.5" cx="${s[0].split(',')[0]}" cy="${s[0].split(',')[1]}"/>`
    : `<polyline class="line" points="${s.join(' ')}"/>`).join('');
  let lastIdx = -1;
  for (let i = n - 1; i >= 0; i--) if (points[i].value != null) { lastIdx = i; break; }
  const last = lastIdx >= 0
    ? `<circle class="end" r="4" cx="${x(lastIdx)}" cy="${y(points[lastIdx].value)}"/><text class="endlabel" x="${x(lastIdx) + 8}" y="${y(points[lastIdx].value) + 4}">${points[lastIdx].value}</text>`
    : '';
  const xl = n ? `<text class="axis" x="${L}" y="${H - 3}">${esc(points[0].label)}</text><text class="axis" x="${W - R}" y="${H - 3}" text-anchor="end">${esc(points[n - 1].label)}</text>` : '';
  const data = esc(JSON.stringify(points.map(p => [p.label, p.value])));
  return `<div class="chart" data-kind="line" data-l="${L}" data-r="${R}" data-w="${W}" data-unit="${esc(unit)}" data-points="${data}">
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="linechart" style="aspect-ratio:${W}/${H}">
      ${grid}${lines}${last}${xl}
      <line class="cross" x1="0" x2="0" y1="${T}" y2="${H - B}" style="display:none"/>
    </svg><div class="tip" hidden></div></div>`;
}

// Vertical bars, e.g. volume per session. bars: [{label, value, sub}]
export function barChart(bars, { height = 90, unit = '' } = {}) {
  const W = 320, H = height, T = 14, B = 14;
  const n = Math.max(bars.length, 1);
  const max = Math.max(1, ...bars.map(b => b.value));
  const slot = W / n, bw = Math.max(3, Math.min(18, slot - 2));
  const body = bars.map((b, i) => {
    const h = Math.max(2, (b.value / max) * (H - T - B));
    const x0 = i * slot + (slot - bw) / 2, y0 = H - B - h, r = Math.min(4, bw / 2);
    // rounded top, square base
    return `<path class="bar" d="M${x0},${H - B} V${y0 + r} Q${x0},${y0} ${x0 + r},${y0} H${x0 + bw - r} Q${x0 + bw},${y0} ${x0 + bw},${y0 + r} V${H - B} Z"/>`;
  }).join('');
  const lastB = bars[bars.length - 1];
  const lab = lastB ? `<text class="endlabel" x="${W - 2}" y="10" text-anchor="end">${lastB.value}${esc(unit)}</text>` : '';
  const xl = bars.length ? `<text class="axis" x="0" y="${H - 2}">${esc(bars[0].label)}</text><text class="axis" x="${W}" y="${H - 2}" text-anchor="end">${esc(lastB.label)}</text>` : '';
  const data = esc(JSON.stringify(bars.map(b => [b.label, b.value, b.sub || ''])));
  return `<div class="chart" data-kind="bar" data-w="${W}" data-n="${n}" data-unit="${esc(unit)}" data-points="${data}">
    <svg viewBox="0 0 ${W} ${H}" class="barchart" style="aspect-ratio:${W}/${H}">
      <line class="grid" x1="0" x2="${W}" y1="${H - B + .5}" y2="${H - B + .5}"/>${body}${lab}${xl}
    </svg><div class="tip" hidden></div></div>`;
}

// Calendar heatmap. weeks: array of 7-length arrays of {key, label, level (-1 none planned, 0..4), text}
export function heatmap(weeks) {
  const C = 15, G = 3, L = 16, T = 2;
  const W = L + weeks.length * (C + G), H = T + 7 * (C + G);
  const dayL = ['M', '', 'W', '', 'F', '', 'S'].map((d, i) => d ? `<text class="axis" x="0" y="${T + i * (C + G) + 11}">${d}</text>` : '').join('');
  const cells = weeks.map((w, wi) => w.map((d, di) => {
    if (!d) return '';
    const x = L + wi * (C + G), y = T + di * (C + G);
    return `<rect class="cell lv${d.level}${d.today ? ' today' : ''}" x="${x}" y="${y}" width="${C}" height="${C}" rx="3" data-key="${d.key}" data-tip="${esc(d.text)}"/>`;
  }).join('')).join('');
  return `<div class="chart heat" data-kind="heat"><svg viewBox="0 0 ${W} ${H}" style="width:${W}px;max-width:100%">${dayL}${cells}</svg><div class="tip" hidden></div></div>`;
}
