'use strict';
const app = document.getElementById('app');

/* ---------- 小工具 ---------- */
const h = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
};
const cache = {};
const load = path => cache[path] ??= fetch(path, { cache: 'no-cache' }).then(r => {
  if (!r.ok) throw new Error(`${path}（${r.status}）`);
  return r.text();
});
// 欄位內不含半形逗號與引號，直接切割即可
const parseCSV = text => {
  const [head, ...rows] = text.trim().split(/\r?\n/).map(l => l.split(','));
  return rows.map(r => Object.fromEntries(head.map((k, i) => [k, r[i] || ''])));
};
const parseFM = md => {
  const m = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { fm: {}, body: md };
  const fm = {};
  for (const line of m[1].split(/\r?\n/)) {
    const k = line.match(/^([A-Za-z_]+):\s*(.*)$/);
    if (!k) continue;
    let v = k[2].trim();
    if (v.startsWith('[') && v.endsWith(']')) v = v.slice(1, -1).split(',').map(s => s.trim()).filter(Boolean);
    fm[k[1]] = v;
  }
  return { fm, body: md.slice(m[0].length) };
};
// 計算「待確認」標記（排除說明用的標記圖例那一行）
const missingCount = body => body.split('\n').filter(l => !l.includes('標記'))
  .join('\n').match(/【[^】]*待[^】]*】/g)?.length || 0;
const isPending = v => !v || /^待/.test(v);
const stClass = s => ({ 已完成: 'done', 計畫中: 'plan', 未登頂: 'turn' }[s] || '');

/* ---------- 等高線背景 ---------- */
// 單一山頭：每圈用同一個波形放大，圈與圈不會交叉
(function contours() {
  const svg = document.getElementById('contours');
  const NS = 'http://www.w3.org/2000/svg';
  const cx = 900, cy = 170;
  for (let i = 1; i <= 9; i++) {
    const pts = [];
    for (let a = 0; a <= Math.PI * 2 + 0.05; a += 0.08) {
      const r = i * 27 * (1 + 0.10 * Math.sin(3 * a + 0.6) + 0.05 * Math.sin(5 * a + 1.9));
      pts.push(`${(cx + r * 1.35 * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
    }
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', 'M' + pts.join('L'));
    svg.append(p);
  }
})();

/* ---------- 資料 ---------- */
let DATA;
async function getData() {
  if (DATA) return DATA;
  const [hikes, peaks, pages, refs] = await Promise.all([
    load('data/hikes.csv').then(parseCSV),
    load('data/baiyue.csv').then(parseCSV),
    load('data/pages.json').then(JSON.parse),
    load('data/refs.csv').then(parseCSV)
  ]);
  DATA = { hikes, peaks, pages, refs };
  return DATA;
}
async function docMeta(path) {
  const { fm, body } = parseFM(await load(path));
  return { path, fm, body, missing: missingCount(body) };
}

/* ---------- 元件 ---------- */
function peakField(peaks) {
  const cap = h('p', { class: 'cap', 'aria-live': 'polite' }, '把游標移到山上，或用 Tab 逐座查看。');
  const grid = h('div', { class: 'field', role: 'list' });
  const max = Math.max(...peaks.map(p => +p['高度m(依PDF)'])), min = Math.min(...peaks.map(p => +p['高度m(依PDF)']));
  for (const p of peaks) {
    const st = p['我的狀態'];
    const cls = { 已完成: 'done', 未登頂: 'turned', 待確認: 'maybe' }[st] || 'none';
    const label = `第 ${p['排名']} 高 ${p['山名']}，${p['高度m(依PDF)']} 公尺，${p['分級(依PDF)']} 級${st ? '，' + st : ''}`;
    const show = () => { cap.replaceChildren(h('strong', {}, p['山名']), `　第 ${p['排名']} 高　${p['高度m(依PDF)']}m　${p['分級(依PDF)']} 級　${st || '尚未爬'}`); };
    const b = h('button', { class: 'tri ' + cls, type: 'button', 'aria-label': label, onmouseenter: show, onfocus: show, onclick: show });
    b.style.setProperty('--s', ((+p['高度m(依PDF)'] - min) / (max - min)).toFixed(3));
    grid.append(h('div', { class: 'cell', role: 'listitem' }, b));
  }
  const legend = h('ul', { class: 'legend' },
    ...[['done', '已完成'], ['turned', '未登頂'], ['maybe', '待確認'], ['none', '尚未爬']].map(([c, t]) =>
      h('li', {}, h('span', { class: 'tri ' + c, 'aria-hidden': 'true' }), t)));
  return h('div', {}, grid, cap, legend);
}

function diffDots(n) {
  const d = +n; if (!d) return null;
  return h('span', { class: 'dots', role: 'img', 'aria-label': `難度 ${d}／5` },
    ...[1, 2, 3, 4, 5].map(i => h('i', { class: i <= d ? 'on' : '' })));
}

function hikeRow(r) {
  const st = stClass(r['狀態']);
  const chips = [
    h('span', { class: 'chip ' + st }, r['狀態']),
    h('span', { class: 'chip' }, r['名錄']),
    r['年份'] && h('span', { class: 'chip' }, r['年份']),
    r['天數'] && h('span', { class: 'chip' + (isPending(r['天數']) ? ' muted' : '') }, r['天數']),
    r['百岳分級'] && !isPending(r['百岳分級']) && h('span', { class: 'chip' }, r['百岳分級'] + ' 級'),
    r['難度1-5'] ? h('span', { class: 'chip' }, '難度', diffDots(r['難度1-5'])) : h('span', { class: 'chip muted' }, '未評級')
  ];
  return h('li', { class: 'row st-' + st },
    h('h3', {}, h('a', { href: '#/hike/' + encodeURIComponent(r['名稱']) }, r['名稱'])),
    h('div', { class: 'chips' }, chips),
    r['備註'] && h('p', { class: 'note' }, r['備註']));
}

function renderMd(body, path) {
  const SRC = { 官: 'o', 民: 'c', 領: 'l' };
  body = body.replace(/(?:\{[官民領]:[^}]*\}[ \t　]*)+/g, run => {
    const items = [...run.matchAll(/\{([官民領]):([^}]*)\}/g)];
    return items.map((m, i) => `<span class="src ${SRC[m[1]]}">${i ? '(' + m[2] + ')' : m[2]}</span>`).join(' ');
  });
  let html = marked.parse(body, { gfm: true });
  html = html.replace(/【([^】]+)】/g, (m, t) => {
    const k = /待/.test(t) ? 'todo' : /已查證/.test(t) ? 'ok' : /領隊/.test(t) ? 'lead' : '';
    return `<span class="tag ${k}">${t}</span>`;
  });
  const box = h('div', { class: 'prose' });
  box.innerHTML = html;
  box.querySelectorAll('a[href]').forEach(a => {
    const href = a.getAttribute('href');
    if (href.startsWith('#')) return;
    if (/^(https?:|mailto:)/.test(href)) { a.target = '_blank'; a.rel = 'noopener'; return; }
    if (href.endsWith('.md')) a.setAttribute('href', '#/doc/' + new URL(href, 'http://x/' + path).pathname.slice(1));
  });
  box.querySelectorAll('h2').forEach(x => { if (x.textContent.startsWith('資料來源')) { const u = x.nextElementSibling; if (u && u.tagName === 'UL') u.classList.add('sources'); } });
  box.querySelectorAll('table').forEach(t => { const w = h('div', { class: 'table-wrap' }); t.replaceWith(w); w.append(t); });
  box.querySelectorAll('input[type=checkbox]').forEach(c => { c.disabled = true; });
  return box;
}

/* ---------- 頁面 ---------- */
async function viewHome() {
  const { hikes, peaks, pages } = await getData();
  const done = peaks.filter(p => p['我的狀態'] === '已完成').length;
  const others = hikes.filter(r => r['名錄'] !== '百岳');
  const finished = others.filter(r => r['狀態'] === '已完成').length;
  const planned = hikes.filter(r => r['狀態'] === '計畫中').length;
  const plans = await Promise.all(pages.plans.map(docMeta));
  const recent = hikes.filter(r => r['狀態'] === '已完成' && r['年份'] === '2026').slice(0, 6);

  return h('div', {},
    h('h1', {}, '山行紀錄'),
    h('p', { class: 'lead' }, '百岳、郊山與海外高山的行程紀錄，以及出發前的計畫。每個三角形是一座百岳，高度依海拔排列。'),
    peakField(peaks),
    h('dl', { class: 'facts' },
      h('div', {}, h('dt', {}, '百岳'), h('dd', {}, `${done} ／ ${peaks.length} 座`)),
      h('div', {}, h('dt', {}, '郊山、古道、海外'), h('dd', {}, `${finished} 條完成`)),
      h('div', {}, h('dt', {}, '計畫中'), h('dd', {}, `${planned} 條`))),
    h('h2', {}, '正在規劃'),
    h('ul', { class: 'rows' }, ...plans.filter(p => p.fm.status !== '已完成').map(p =>
      h('li', { class: 'row st-plan' },
        h('h3', {}, h('a', { href: '#/doc/' + p.path }, p.fm.title || p.path)),
        h('div', { class: 'chips' }, h('span', { class: 'chip plan' }, p.fm.status || '規劃中'),
          p.missing ? h('span', { class: 'chip warn' }, `${p.missing} 項待確認`) : null)))),
    h('h2', {}, '今年走過的'),
    h('ul', { class: 'rows' }, ...recent.map(r => hikeRow(r))),
    h('p', {}, h('a', { href: '#/hikes' }, '看全部行程')));
}

async function viewPeaks() {
  const { peaks } = await getData();
  const grades = [...new Set(peaks.map(p => p['分級(依PDF)']))].sort();
  const stS = h('select', { 'aria-label': '依狀態篩選' }, h('option', { value: '' }, '全部狀態'),
    ...['已完成', '未登頂', '待確認'].map(v => h('option', { value: v }, v)));
  const gS = h('select', { 'aria-label': '依分級篩選' }, h('option', { value: '' }, '全部分級'),
    ...grades.map(v => h('option', { value: v }, v + ' 級')));
  const body = h('tbody');
  const render = () => {
    const rows = peaks.filter(p => (!stS.value || p['我的狀態'] === stS.value) && (!gS.value || p['分級(依PDF)'] === gS.value));
    body.replaceChildren(...rows.map(p => h('tr', {},
      h('td', {}, p['排名']), h('td', {}, p['山名']), h('td', {}, p['高度m(依PDF)'] + 'm'),
      h('td', {}, p['分級(依PDF)']), h('td', {}, p['我的狀態'] || ''))));
  };
  stS.onchange = gS.onchange = render; render();
  return h('div', {},
    h('h1', {}, '百岳'),
    h('p', { class: 'lead' }, '依海拔排名。分級、高度整理自參考 PDF（原始來源待確認），公開引用前請再核對官方資料。'),
    peakField(peaks),
    h('div', { class: 'filters' }, stS, gS),
    h('div', { class: 'table-wrap' }, h('table', {},
      h('thead', {}, h('tr', {}, ...['排名', '山名', '高度', '分級', '狀態'].map(t => h('th', {}, t)))), body)));
}

async function viewHikes() {
  const { hikes, pages } = await getData();
  const keys = ['名錄', '狀態', '難度1-5'];
  const sel = keys.map(k => {
    const s = h('select', { 'aria-label': '依' + k.replace('1-5', '') + '篩選' },
      h('option', { value: '' }, '全部' + k.replace('1-5', '')),
      ...[...new Set(hikes.map(r => r[k]).filter(Boolean))].sort().map(v => h('option', { value: v }, k === '難度1-5' ? '難度 ' + v : v)));
    s.dataset.k = k; return s;
  });
  const list = h('ul', { class: 'rows' });
  const render = () => {
    const rows = hikes.filter(r => sel.every(s => !s.value || r[s.dataset.k] === s.value));
    list.replaceChildren(...rows.map(r => hikeRow(r)));
    if (!rows.length) list.replaceChildren(h('li', { class: 'empty' }, '沒有符合條件的行程。調整或清除篩選看看。'));
  };
  sel.forEach(s => { s.onchange = render; }); render();
  return h('div', {}, h('h1', {}, '所有行程'), h('div', { class: 'filters' }, ...sel), list);
}


const REF_TYPES = ['遊記', 'YouTube', '健行筆記', 'GPX', '其他'];
async function viewHike(name) {
  const { hikes, pages, refs } = await getData();
  const r = hikes.find(x => x['名稱'] === name);
  if (!r) throw new Error('找不到「' + name + '」');
  const doc = pages.links[name];
  const mine = refs.filter(x => x['名稱'] === name);
  const sec = REF_TYPES.map(t => {
    const items = mine.filter(x => (REF_TYPES.includes(x['類型']) ? x['類型'] : '其他') === t);
    if (!items.length) return null;
    return h('div', { class: 'ref-group' }, h('h3', {}, t),
      h('ul', {}, ...items.map(x => h('li', {}, h('a', { href: x['網址'], target: '_blank', rel: 'noopener' }, x['標題'] || x['網址'])))));
  }).filter(Boolean);
  const have = new Set(mine.map(x => x['類型']));
  const lack = ['遊記', 'YouTube'].filter(t => !have.has(t));
  return h('article', {},
    h('a', { class: 'back', href: 'javascript:history.back()' }, '返回'),
    h('header', { class: 'doc-head' }, h('h1', {}, name), hikeRow(r).querySelector('.chips')),
    r['備註'] && h('p', { class: 'lead' }, r['備註']),
    r['天數'] !== '單攻' ? h('p', { class: 'stay' }, h('strong', {}, '住宿／山屋　'), r['住宿山屋'] || '待填') : null,
    doc ? h('p', {}, h('a', { class: 'btn', href: '#/doc/' + doc }, '完整紀錄與資料')) : h('p', { class: 'empty' }, '還沒有完整紀錄頁。'),
    h('section', { class: 'refs' }, h('h2', {}, '遊記與影片'),
      ...sec,
      lack.length ? h('p', { class: 'empty' }, '尚未補上：' + lack.join('、') + '。') : null));
}

async function viewPlans() {
  const { pages } = await getData();
  const metas = await Promise.all(pages.plans.map(docMeta));
  return h('div', {},
    h('h1', {}, '計畫'),
    h('p', { class: 'lead' }, '出發前的規劃，可分享給同行的人。標示「待確認」的項目尚未核實。'),
    h('ul', { class: 'rows' }, ...metas.map(p => h('li', { class: 'row st-plan' },
      h('h3', {}, h('a', { href: '#/doc/' + p.path }, p.fm.title || p.path)),
      h('div', { class: 'chips' }, h('span', { class: 'chip plan' }, p.fm.status || '規劃中'),
        p.missing ? h('span', { class: 'chip warn' }, `${p.missing} 項待確認`) : null)))));
}

async function viewDoc(path) {
  if (!/^[\w\-./]+\.md$/.test(path) || path.includes('..')) throw new Error('不支援的路徑');
  const { fm, body } = parseFM(await load(path));
  const chips = [
    fm.status && h('span', { class: 'chip ' + stClass(fm.status) }, fm.status),
    ...(Array.isArray(fm.category) ? fm.category : []).map(c => h('span', { class: 'chip' }, c)),
    fm.date && h('span', { class: 'chip' }, fm.date),
    fm.days && h('span', { class: 'chip' + (isPending(fm.days) ? ' muted' : '') }, fm.days),
    fm.difficulty && h('span', { class: 'chip' + (isPending(fm.difficulty) ? ' muted' : '') }, '難度 ' + fm.difficulty),
    fm.transport && h('span', { class: 'chip' }, fm.transport)
  ];
  return h('article', {},
    h('a', { class: 'back', href: 'javascript:history.back()' }, '返回'),
    h('header', { class: 'doc-head' }, h('h1', {}, fm.title || path), h('div', { class: 'chips', style: 'justify-content:flex-start;margin-top:8px' }, chips)),
    renderMd(body, path));
}

async function viewAbout() {
  const md = await load('README.md');
  return h('article', {}, h('h1', {}, '關於'), renderMd(md.replace(/^# .*\n/, ''), 'README.md'),
    h('p', {}, h('a', { href: '#/doc/DECISIONS.md' }, '分類規則與決策紀錄')));
}

/* ---------- 路由 ---------- */
async function route() {
  const hash = decodeURIComponent(location.hash.slice(1)) || '/';
  const [, name, ...rest] = hash.split('/');
  document.body.dataset.view = name || 'home';
  const views = { '': viewHome, peaks: viewPeaks, hikes: viewHikes, plans: viewPlans, about: viewAbout, doc: () => viewDoc(rest.join('/')), hike: () => viewHike(rest.join('/')) };
  document.querySelectorAll('nav a').forEach(a => {
    if (a.dataset.nav === (name || 'home')) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  try {
    const view = await (views[name || ''] || viewHome)();
    app.replaceChildren(view);
    document.title = (view.querySelector('h1')?.textContent || '山行紀錄') + (name ? '｜山行紀錄' : '');
  } catch (e) {
    app.replaceChildren(h('p', { class: 'empty' }, '資料載入失敗：' + e.message + '。請用本機伺服器開啟（python3 -m http.server 8000），或確認檔案路徑。'));
  }
  window.scrollTo(0, 0);
}
addEventListener('hashchange', route);
route();
