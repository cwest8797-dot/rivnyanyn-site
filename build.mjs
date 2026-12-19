// Генератор сайту «Рівнянин». Без залежностей: потрібен лише Node.js 18+.
// Запуск: node build.mjs  →  готовий сайт у папці dist/
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
const OUT = path.join(ROOT, 'dist');
const SITE = cfg.url.replace(/\/$/, '');
// Якщо сайт живе в підпапці (напр. user.github.io/rivnyanyn-site), усі внутрішні посилання отримують цей префікс.
const BASE = new URL(SITE).pathname.replace(/\/$/, '');
const NOW = new Date();

// ---------- утиліти ----------
const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmt = (opts) => new Intl.DateTimeFormat('uk-UA', { timeZone: cfg.timezone, ...opts });
const fTime = fmt({ hour: '2-digit', minute: '2-digit' });
const fDay = fmt({ day: 'numeric', month: 'long' });
const fDayShort = fmt({ day: '2-digit', month: '2-digit' });
const fToday = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const dayKey = (d) => fmt({ year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const timeLabel = (d) => (dayKey(d) === dayKey(NOW) ? fTime.format(d) : fDayShort.format(d));
const fullDate = (d) => `${fDay.format(d)}, ${fTime.format(d)}`;
const write = (rel, content) => {
  const file = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (BASE && rel.endsWith('.html')) content = content.replace(/(href|src)="\/(?!\/)/g, `$1="${BASE}/`);
  fs.writeFileSync(file, content);
};
const readJson = (rel, fallback) => {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')); } catch { return fallback; }
};
// старі коди рубрик → нові (ДТП увійшла в «Кримінал»)
const RUBRIC_ALIAS = { dtp: 'kryminal' };
const safeUrl = (u = '') => (/^(https?:\/\/|\/)/.test(u) ? u : '');

// ---------- front matter + markdown ----------
function parseFile(raw) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return null;
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z_]+):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1).replace(/\\"/g, '"');
    else if (v === 'true' || v === 'false') v = v === 'true';
    data[kv[1]] = v;
  }
  return { data, body: m[2] };
}

function inline(s) {
  let h = esc(s);
  h = h.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => {
    const url = safeUrl(u.replace(/&amp;/g, '&'));
    if (!url) return t;
    const internal = (url.startsWith('/') && !url.startsWith('//')) || url.startsWith(SITE + '/');
    return internal ? `<a href="${esc(url.startsWith(SITE) ? url.slice(SITE.length) || '/' : url)}">${t}</a>` : `<a href="${esc(url)}" rel="noopener" target="_blank">${t}</a>`;
  });
  h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return h;
}

function markdown(md) {
  return md.trim().split(/\r?\n\s*\r?\n/).map((block) => {
    const b = block.trim();
    if (!b) return '';
    if (b.startsWith('## ')) return `<h2>${inline(b.slice(3))}</h2>`;
    if (/^[-*] /.test(b)) return `<ul>${b.split(/\r?\n/).map((l) => `<li>${inline(l.replace(/^[-*] /, ''))}</li>`).join('')}</ul>`;
    return `<p>${b.split(/\r?\n/).map(inline).join('<br>')}</p>`;
  }).join('\n');
}

// ---------- новини ----------
const newsDir = path.join(ROOT, 'content/news');
const posts = [];
for (const file of fs.readdirSync(newsDir).filter((f) => f.endsWith('.md'))) {
  const parsed = parseFile(fs.readFileSync(path.join(newsDir, file), 'utf8'));
  const slug = file.replace(/\.md$/, '');
  const warn = (msg) => console.warn(`ПРОПУЩЕНО ${file}: ${msg}`);
  if (!parsed) { warn('немає блоку --- на початку'); continue; }
  const d = parsed.data;
  if (d.draft === true) continue;
  if (!/^[a-z0-9-]+$/.test(slug)) { warn('ім\'я файлу має бути латиницею: малі літери, цифри, дефіс'); continue; }
  if (!d.title) { warn('немає title'); continue; }
  const date = new Date(d.date);
  if (isNaN(date)) { warn('неправильна date'); continue; }
  if (RUBRIC_ALIAS[d.rubric]) d.rubric = RUBRIC_ALIAS[d.rubric];
  if (!cfg.rubrics[d.rubric]) { warn(`невідома rubric "${d.rubric}"`); continue; }
  posts.push({
    slug, date, title: d.title, rubric: d.rubric, lead: d.lead || '',
    image: safeUrl(d.image), imageAlt: d.imageAlt || d.title,
    imageCredit: d.imageCredit || (safeUrl(d.image) && d.source ? `Фото: ${d.source}` : ''),
    cover: safeUrl(d.image) || `/img/rubric/${d.rubric}.jpg`,
    source: d.source || '', sourceUrl: safeUrl(d.sourceUrl), author: d.author || 'Редакція',
    important: d.important === true, html: markdown(parsed.body),
    url: `/news/${slug}/`,
  });
}
posts.sort((a, b) => b.date - a.date);

const status = readJson('data/status.json', null);
const outages = readJson('data/outages.json', null);

// ---------- шаблон ----------
function layout({ title, description, canonical, current = '', body, og = {}, jsonld = '', noindex = false, prev = '', next = '' }) {
  const fullTitle = title ? `${title} — ${cfg.name}` : `${cfg.name} — ${cfg.tagline}`;
  const ogImage = og.image ? (og.image.startsWith('http') ? og.image : SITE + og.image) : `${SITE}/img/og-default.jpg`;
  const nav = Object.entries(cfg.rubrics).map(([k, v]) =>
    `<a href="/rubryka/${k}/"${current === k ? ' aria-current="page"' : ''}>${esc(v)}</a>`).join('');
  return `<!doctype html>
<html lang="${cfg.language}">
<head>
<meta charset="utf-8">
${cfg.gtm ? `<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${cfg.gtm}');</script>
<script>document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href*="t.me/"]');if(a){window.dataLayer=window.dataLayer||[];window.dataLayer.push({event:'telegram_click',link_url:a.href,link_text:(a.textContent||'').trim()});}});</script>` : ''}
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description || cfg.tagline)}">
<link rel="canonical" href="${SITE}${canonical}">
<meta property="og:site_name" content="${esc(cfg.name)}">
<meta property="og:type" content="${og.type || 'website'}">
<meta property="og:title" content="${esc(title || cfg.name)}">
<meta property="og:description" content="${esc(description || cfg.tagline)}">
<meta property="og:url" content="${SITE}${canonical}">
<meta property="og:image" content="${esc(ogImage)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="robots" content="${noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1'}">
<meta property="og:locale" content="uk_UA">
${og.published ? `<meta property="article:published_time" content="${og.published}">\n<meta property="article:section" content="${esc(og.section || '')}">` : ''}
${prev ? `<link rel="prev" href="${SITE}${prev}">` : ''}${next ? `<link rel="next" href="${SITE}${next}">` : ''}
<link rel="icon" href="/img/logo-128.png">
<link rel="apple-touch-icon" href="/img/logo-512.png">
<link rel="alternate" type="application/rss+xml" title="${esc(cfg.name)}" href="/rss.xml">
<link rel="preload" href="/fonts/inter-Regular.woff" as="font" type="font/woff" crossorigin>
<link rel="preload" href="/fonts/montserrat-italic.woff" as="font" type="font/woff" crossorigin>
<link rel="stylesheet" href="/style.css">
${jsonld}
</head>
<body>
${cfg.gtm ? `<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${cfg.gtm}" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>` : ''}
<header class="site-header"><div class="wrap">
  <a class="logo" href="/"><img src="/img/logo-128.png" alt="" width="52" height="52"><span>${esc(cfg.name)}</span></a>
  <span class="today">${esc(cap(fToday.format(NOW)))}</span>
  <nav class="nav" aria-label="Рубрики"><a href="/"${current === 'home' ? ' aria-current="page"' : ''}>Головне</a>${nav}</nav>
  <a class="btn" href="${esc(cfg.telegramChannel)}" target="_blank" rel="noopener"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 4 3 11l6 2 2 6 3-4 5 4z"/><path d="m9 13 8-6"/></svg>Telegram</a>
</div></header>
${alertStrip()}
${body}
<footer class="site-footer"><div class="wrap">
  <div style="flex:1 1 280px">
    <a class="logo" href="/"><img src="/img/logo-128.png" alt="" width="56" height="56"><span>${esc(cfg.name)}</span></a>
    <p>${esc(cfg.tagline)}.${cfg.telegramBot ? ` Бачили щось важливе? <a href="${esc(cfg.telegramBot)}">Надішліть нам</a>.` : ` Читайте нас у <a href="${esc(cfg.telegramChannel)}" target="_blank" rel="noopener">Telegram</a>${cfg.threads ? ` і <a href="${esc(cfg.threads)}" target="_blank" rel="noopener">Threads</a>` : ''}.`}</p>
  </div>
  <div class="foot-links">
    <a href="/novyny/">Усі новини</a>
    <a href="/grafik-vidkliuchen-svitla/">Графік відключень</a>
    <a href="/pohoda/">Погода</a>
    <a href="/dovidnyk/">Довідник</a>
    <a href="/hromady/">Громади</a>
    <a href="/pro-nas/">Про нас</a>
    <a href="/rss.xml">RSS</a>
  </div>
</div></footer>
</body>
</html>`;
}

function alertStrip() {
  if (!status || !status.text) return '';
  const t = status.time ? new Date(status.time) : null;
  const when = t && !isNaN(t) ? ` · ${timeLabel(t)}` : '';
  return `<div class="alert${status.active ? ' on' : ''}" role="status"><div class="wrap">
  <b><span class="dot"></span>${esc(status.text)}</b><span>${esc(status.area || '')}${when}</span>
  <a href="/rubryka/tryvogy/" style="color:#fff;margin-left:auto;font-weight:600;text-decoration:underline">Усі тривоги</a>
</div></div>`;
}

// Розміри JPEG (для width/height — щоб сторінка не «стрибала» під час завантаження).
const sizeCache = new Map();
function jpegSize(file) {
  if (sizeCache.has(file)) return sizeCache.get(file);
  let r = null;
  try {
    const b = fs.readFileSync(file);
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xFF) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xC0 && m <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(m)) { r = { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) }; break; }
      i += 2 + b.readUInt16BE(i + 2);
    }
  } catch (e) { r = null; }
  sizeCache.set(file, r);
  return r;
}
// Справжнє фото або фірмова обкладинка рубрики, якщо фото немає. WebP-версії робить tools/webp.sh.
const img = (p, cls = '', eager = false) => {
  const src = p.image || p.cover;
  if (!src) return '';
  const alt = p.image ? (p.imageAlt || p.title) : `${cfg.rubrics[p.rubric]} — ${p.title}`;
  let dims = '';
  let picture = '';
  if (src.startsWith('/img/') && src.endsWith('.jpg')) {
    const file = path.join(ROOT, 'public', src);
    const sz = jpegSize(file);
    if (sz) dims = ` width="${sz.w}" height="${sz.h}"`;
    const base = src.slice(0, -4);
    if (sz && fs.existsSync(path.join(ROOT, 'public', base + '.webp')) && fs.existsSync(path.join(ROOT, 'public', base + '-480.webp'))) {
      picture = `<source type="image/webp" srcset="${esc(base)}-480.webp 480w, ${esc(base)}.webp ${sz.w}w" sizes="(max-width: 700px) 100vw, 640px">`;
    }
  }
  const tag = `<img class="${cls}" src="${esc(src)}" alt="${esc(alt)}"${dims} ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
  return picture ? `<picture>${picture}${tag}</picture>` : tag;
};
const ldJson = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const ORG = {
  '@type': 'NewsMediaOrganization', '@id': `${SITE}/#org`, name: cfg.name, url: `${SITE}/`,
  logo: { '@type': 'ImageObject', url: `${SITE}/img/logo-512.png`, width: 512, height: 512 },
  sameAs: [cfg.telegramChannel, cfg.threads].filter(Boolean),
  areaServed: { '@type': 'AdministrativeArea', name: 'Рівненська область' },
  ...(cfg.email ? { email: cfg.email, contactPoint: { '@type': 'ContactPoint', contactType: 'editorial', email: cfg.email, availableLanguage: 'uk' } } : {}),
};
const crumbsLd = (items) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + url })) });
const PER_PAGE = 40;
function pager(base, page, pages) {
  if (pages < 2) return '';
  const href = (n) => (n === 1 ? base : `${base}page/${n}/`);
  return `<nav class="pager" aria-label="Сторінки">${page > 1 ? `<a href="${href(page - 1)}">← Новіші</a>` : '<span></span>'}<span>Сторінка ${page} з ${pages}</span>${page < pages ? `<a href="${href(page + 1)}">Старіші →</a>` : '<span></span>'}</nav>`;
}
function paginate(items, base, render) {
  const pages = Math.max(1, Math.ceil(items.length / PER_PAGE));
  for (let n = 1; n <= pages; n++) {
    const chunk = items.slice((n - 1) * PER_PAGE, n * PER_PAGE);
    const href = (k) => (k === 1 ? base : `${base}page/${k}/`);
    render({ chunk, n, pages, canonical: href(n), file: `${href(n).slice(1)}index.html`,
      prev: n > 1 ? href(n - 1) : '', next: n < pages ? href(n + 1) : '', nav: pager(base, n, pages) });
  }
  return pages;
}

function tile(p) {
  return `<article class="tile">
  <a href="${p.url}" tabindex="-1" aria-hidden="true">${img(p)}</a>
  <span class="kicker">${esc(cfg.rubrics[p.rubric])}</span>
  <h3><a href="${p.url}">${esc(p.title)}</a></h3>
  <time datetime="${p.date.toISOString()}">${esc(fullDate(p.date))}</time>
</article>`;
}

// ---------- погода (MET Norway, дані за ліцензією CC BY 4.0) ----------
// loc — місцевий відмінок для заголовків («Погода в Дубні»).
const WX_CITIES = [
  { slug: 'rivne', name: 'Рівне', loc: 'Рівному', lat: 50.62, lon: 26.25, url: '/pohoda-rivne/' },
  { slug: 'dubno', name: 'Дубно', loc: 'Дубні', lat: 50.42, lon: 25.74 },
  { slug: 'sarny', name: 'Сарни', loc: 'Сарнах', lat: 51.34, lon: 26.60 },
  { slug: 'varash', name: 'Вараш', loc: 'Вараші', lat: 51.35, lon: 25.85 },
  { slug: 'kostopil', name: 'Костопіль', loc: 'Костополі', lat: 50.88, lon: 26.45 },
  { slug: 'zdolbuniv', name: 'Здолбунів', loc: 'Здолбунові', lat: 50.51, lon: 26.25 },
  { slug: 'ostroh', name: 'Острог', loc: 'Острозі', lat: 50.33, lon: 26.52 },
  { slug: 'berezne', name: 'Березне', loc: 'Березному', lat: 51.00, lon: 26.75 },
  { slug: 'korets', name: 'Корець', loc: 'Корці', lat: 50.62, lon: 27.16 },
  { slug: 'radyvyliv', name: 'Радивилів', loc: 'Радивилові', lat: 50.13, lon: 25.26 },
  { slug: 'dubrovytsia', name: 'Дубровиця', loc: 'Дубровиці', lat: 51.57, lon: 26.57 },
  { slug: 'rokytne', name: 'Рокитне', loc: 'Рокитному', lat: 51.28, lon: 27.21 },
  { slug: 'volodymyrets', name: 'Володимирець', loc: 'Володимирці', lat: 51.42, lon: 26.15 },
  { slug: 'zarichne', name: 'Зарічне', loc: 'Зарічному', lat: 51.81, lon: 26.13 },
];
for (const c of WX_CITIES) if (!c.url) c.url = `/pohoda/${c.slug}/`;
const WX_INDEX = '/pohoda/';
const WX_PAGE = WX_CITIES[0].url;
async function wxFetch(c) {
  if (process.env.WEATHER_FILE) {
    try { return JSON.parse(fs.readFileSync(process.env.WEATHER_FILE, 'utf8')); } catch (e) { return null; }
  }
  try {
    const res = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${c.lat}&lon=${c.lon}`,
      { headers: { 'User-Agent': 'rivnyanyn.rv.ua/1.0 https://rivnyanyn.rv.ua' }, signal: AbortSignal.timeout(15000) });
    if (res.ok) return await res.json();
    console.warn(`Погода ${c.name}: HTTP ${res.status}`);
  } catch (e) { console.warn(`Погода ${c.name} недоступна:`, e.message); }
  return null;
}
const WX_SYM = {
  clearsky: ['☀️', 'ясно'], fair: ['🌤', 'мінлива хмарність'], partlycloudy: ['⛅', 'хмарно з проясненнями'], cloudy: ['☁️', 'хмарно'], fog: ['🌫', 'туман'],
  lightrain: ['🌦', 'невеликий дощ'], rain: ['🌧', 'дощ'], heavyrain: ['🌧', 'сильний дощ'],
  lightrainshowers: ['🌦', 'короткочасний дощ'], rainshowers: ['🌧', 'злива'], heavyrainshowers: ['🌧', 'сильна злива'],
  lightsleet: ['🌨', 'невеликий мокрий сніг'], sleet: ['🌨', 'мокрий сніг'], heavysleet: ['🌨', 'сильний мокрий сніг'],
  lightsleetshowers: ['🌨', 'мокрий сніг'], sleetshowers: ['🌨', 'мокрий сніг'], heavysleetshowers: ['🌨', 'сильний мокрий сніг'],
  lightsnow: ['🌨', 'невеликий сніг'], snow: ['❄️', 'сніг'], heavysnow: ['❄️', 'сильний сніг'],
  lightsnowshowers: ['🌨', 'невеликий сніг'], snowshowers: ['❄️', 'снігопад'], heavysnowshowers: ['❄️', 'сильний снігопад'],
};
function wxSym(code) {
  const c = String(code || '').replace(/_(day|night|polartwilight)$/, '');
  const thunder = c.endsWith('andthunder');
  const base = WX_SYM[c.replace('andthunder', '')] || ['🌡', ''];
  return thunder ? ['⛈', `${base[1]}, гроза`] : base;
}
const tC = (v) => { const r = Math.round(v); return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r)}°`; };
const fHour = fmt({ hour: '2-digit', minute: '2-digit' });
const fWeekday = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const fH23 = fmt({ hour: '2-digit', hourCycle: 'h23' });
function wxParse(raw) {
  const ts = raw && raw.properties && Array.isArray(raw.properties.timeseries) ? raw.properties.timeseries : [];
  if (!ts.length) return null;
  const pts = ts.map((t) => ({
    at: new Date(t.time),
    temp: t.data && t.data.instant && t.data.instant.details ? t.data.instant.details.air_temperature : null,
    wind: t.data && t.data.instant && t.data.instant.details ? t.data.instant.details.wind_speed : null,
    sym: (t.data.next_1_hours || t.data.next_6_hours || t.data.next_12_hours || { summary: {} }).summary.symbol_code,
    sym6: (t.data.next_6_hours || t.data.next_12_hours || t.data.next_1_hours || { summary: {} }).summary.symbol_code,
    pr1: t.data.next_1_hours && t.data.next_1_hours.details ? t.data.next_1_hours.details.precipitation_amount : null,
    pr6: t.data.next_6_hours && t.data.next_6_hours.details ? t.data.next_6_hours.details.precipitation_amount : null,
  })).filter((p) => typeof p.temp === 'number');
  if (!pts.length) return null;
  const cur = pts.find((p) => p.at.getTime() >= NOW.getTime() - 3600 * 1000) || pts[0];
  const hourly = pts.filter((p) => p.at >= cur.at && p.at.getTime() - cur.at.getTime() <= 24 * 3600 * 1000)
    .filter((p, i) => i % 3 === 0).slice(0, 8);
  const byDay = new Map();
  for (const p of pts) {
    const k = dayKey(p.at);
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k).push(p);
  }
  const days = [...byDay.entries()].slice(0, 7).map(([k, list]) => {
    const temps = list.map((p) => p.temp);
    const mid = list.find((p) => Number(fH23.format(p.at)) >= 11) || list[0];
    let pr = 0;
    for (const p of list) pr += p.pr1 != null ? p.pr1 : 0;
    if (pr === 0) for (const p of list) if (p.pr1 == null && p.pr6 != null) pr += p.pr6;
    return { key: k, n: list.length, date: list[0].at, min: Math.min(...temps), max: Math.max(...temps), sym: mid.sym6 || mid.sym, pr: Math.round(pr * 10) / 10 };
  }).filter((d, i) => !(i === 0 && d.n < 6)); // пізно ввечері «сьогодні» вже майже минуло — показуємо з завтра
  return { cur, hourly, days, updated: raw.properties.meta && raw.properties.meta.updated_at ? new Date(raw.properties.meta.updated_at) : NOW };
}
for (const c of WX_CITIES) c.wx = wxParse(await wxFetch(c));
const wxCities = WX_CITIES.filter((c) => c.wx);
const weather = WX_CITIES[0].wx;
const wxLbl = (d) => (d.key === dayKey(NOW) ? 'сьогодні' : d.key === dayKey(new Date(NOW.getTime() + 86400000)) ? 'завтра' : fDay.format(d.date));
const cap1 = (x) => x.charAt(0).toUpperCase() + x.slice(1);
const wxNow = (w) => { const [ico, txt] = wxSym(w.cur.sym); return `<div class="wx-now"><span class="wx-ico">${ico}</span><span class="wx-t">${tC(w.cur.temp)}</span><span class="wx-d">${esc(txt)}${w.cur.wind != null ? `<br><span class="small">вітер ${Math.round(w.cur.wind)} м/с</span>` : ''}</span></div>`; };
// Посилання на прогноз із новин про погоду (місто з заголовка або сторінка області).
const WX_NEWS = /(?<![а-яіїєґ'’])(погод[аиуі](?![а-яіїєґ])|синоптик|мороз|снігопад|ожеледиц|хуртовин|завірюх|туман|спек[аиуо]|злив[аиу]|гроз[аиу]|похолодан|потеплін|відлиг)/i;
function wxLink(p) {
  if (!wxCities.length || !WX_NEWS.test(`${p.title} ${p.lead}`)) return '';
  const stem = (n) => n.toLowerCase().slice(0, Math.max(4, n.length - 2));
  const city = wxCities.slice(1).find((c) => p.title.toLowerCase().includes(stem(c.name)));
  const href = city ? city.url : WX_INDEX;
  const label = city ? `Прогноз погоди в ${city.loc} на 5 днів` : 'Прогноз погоди в Рівному та містах області на 5 днів';
  return `<div class="card send"><p><b>${esc(label)}</b> — температура, опади й вітер, оновлюється щогодини.</p>
    <a class="btn" href="${href}">Дивитися прогноз</a></div>`;
}
function weatherCard() {
  if (!weather) return '';
  const t = weather.days[0]; const z = weather.days[1];
  const others = wxCities.slice(1, 7).map((c) => `<a href="${c.url}">${esc(c.name)} <b>${tC(c.wx.cur.temp)}</b></a>`).join('');
  return `<div class="card half wx">
  <h2 class="h" style="font-size:20px">Погода в Рівному</h2>
  ${wxNow(weather)}
  <p class="small">${t ? `${cap1(wxLbl(t))} ${tC(t.min)}…${tC(t.max)}` : ''}${z ? ` · ${wxLbl(z)} ${tC(z.min)}…${tC(z.max)}, ${esc(wxSym(z.sym)[1])}` : ''}</p>
  ${others ? `<div class="wx-towns">${others}</div>` : ''}
  <a class="more" href="${WX_INDEX}">Погода в містах області</a>
</div>`;
}
const wxTownsNav = (cur) => `<section class="related"><h2 class="h">Погода в інших містах області</h2><div class="wx-towns wx-towns-lg">${wxCities.filter((c) => c !== cur).map((c) => `<a href="${c.url}">${esc(c.name)} <b>${tC(c.wx.cur.temp)}</b> ${wxSym(c.wx.cur.sym)[0]}</a>`).join('')}</div></section>`;
function weatherCityPage(c) {
  const w = c.wx;
  const hours = w.hourly.map((h) => `<div><b>${esc(fHour.format(h.at))}</b><span class="wx-hi">${wxSym(h.sym)[0]}</span>${tC(h.temp)}</div>`).join('');
  const todayK = dayKey(NOW); const tomorrowK = dayKey(new Date(NOW.getTime() + 86400000));
  const dayName = (d) => (d.key === todayK ? 'Сьогодні' : d.key === tomorrowK ? 'Завтра' : '');
  const days = w.days.slice(0, 5).map((d) => `<tr><td><b>${dayName(d) || esc(fWeekday.format(d.date))}</b>${dayName(d) ? `<br><span class="small">${esc(fDay.format(d.date))}</span>` : ''}</td><td class="wx-hi">${wxSym(d.sym)[0]}</td><td>${tC(d.min)}…${tC(d.max)}<br><span class="small">${esc(wxSym(d.sym)[1])}${d.pr >= 0.5 ? `, опади ${d.pr} мм` : ''}</span></td></tr>`).join('');
  const t = w.days[0]; const z = w.days[1];
  const body = `<main class="wrap"><article class="article">
  <nav class="crumbs" aria-label="Навігація"><a href="/">Головна</a> / <a href="${WX_INDEX}">Погода</a></nav>
  <h1 class="h page-title">Погода в ${esc(c.loc)} на сьогодні, завтра і 5 днів</h1>
  <p class="small">Оновлено: ${esc(fullDate(w.updated))}</p>
  <div class="card wx" style="margin:16px 0">${wxNow(w)}
  ${hours ? `<div class="wx-hours">${hours}</div>` : ''}</div>
  <h2 class="h" style="font-size:22px;margin-top:20px">Прогноз на 5 днів</h2>
  <table class="sched wx-days"><tbody>${days}</tbody></table>
  <p class="small">Дані прогнозу: <a href="https://www.met.no/en" target="_blank" rel="noopener">MET Norway</a> (ліцензія CC BY 4.0). Прогноз оновлюється щогодини.</p>
  ${wxTownsNav(c)}
</article></main>`;
  write(`${c.url.replace(/^\/|\/$/g, '')}/index.html`, layout({
    title: `Погода в ${c.loc}: ${t ? `${wxLbl(t)} ${tC(t.min)}…${tC(t.max)}` : 'прогноз'}${z ? `, ${wxLbl(z)} ${tC(z.min)}…${tC(z.max)}` : ''}`,
    description: `Прогноз погоди в ${c.loc} (Рівненська область) на сьогодні, завтра і 5 днів: температура, опади, вітер. Зараз ${tC(w.cur.temp)}, ${wxSym(w.cur.sym)[1]}.`,
    canonical: c.url, current: '', body,
    jsonld: ldJson(crumbsLd([['Головна', '/'], ['Погода', WX_INDEX], [`Погода в ${c.loc}`, c.url]])),
  }));
}
function weatherPage() {
  if (!wxCities.length) return;
  for (const c of wxCities) weatherCityPage(c);
  const rows = wxCities.map((c) => {
    const tk = dayKey(new Date(NOW.getTime() + 86400000));
    const z = c.wx.days.find((x) => x.key === tk) || c.wx.days[0];
    return `<tr><td><a href="${c.url}"><b>${esc(c.name)}</b></a></td><td class="wx-hi">${wxSym(c.wx.cur.sym)[0]}</td><td><b>${tC(c.wx.cur.temp)}</b><br><span class="small">${esc(wxSym(c.wx.cur.sym)[1])}</span></td><td class="small">${z ? `${esc(cap1(wxLbl(z)))}: ${tC(z.min)}…${tC(z.max)}<br>${esc(wxSym(z.sym)[1])}` : ''}</td></tr>`;
  }).join('');
  const body = `<main class="wrap"><article class="article">
  <nav class="crumbs" aria-label="Навігація"><a href="/">Головна</a> / Погода</nav>
  <h1 class="h page-title">Погода в Рівненській області</h1>
  <p class="lead">Погода зараз і прогноз на завтра в Рівному та містах області. Натисніть на місто, щоб побачити прогноз на 5 днів.</p>
  <table class="sched wx-days"><tbody>${rows}</tbody></table>
  <p class="small">Оновлено: ${esc(fullDate(wxCities[0].wx.updated))}. Дані прогнозу: <a href="https://www.met.no/en" target="_blank" rel="noopener">MET Norway</a> (ліцензія CC BY 4.0).</p>
</article></main>`;
  write(`${WX_INDEX.replace(/^\/|\/$/g, '')}/index.html`, layout({
    title: 'Погода в Рівненській області: Рівне, Дубно, Сарни, Вараш та інші міста',
    description: 'Погода зараз і прогноз на 5 днів у Рівному, Дубні, Сарнах, Вараші, Костополі, Здолбунові, Острозі та інших містах Рівненської області.',
    canonical: WX_INDEX, current: '', body,
    jsonld: ldJson(crumbsLd([['Головна', '/'], ['Погода', WX_INDEX]])),
  }));
}

function outageCard() {
  if (!outages || !outages.date || !Array.isArray(outages.slots)) return '';
  if (outages.date < dayKey(NOW).split('.').reverse().join('-')) return '';
  const d = new Date(`${outages.date}T12:00:00`);
  const slots = outages.slots.map((s) => `<div><b>${esc(s.queues)}</b><br>${esc(s.time)}</div>`).join('');
  return `<div class="card half">
  <h2 class="h" style="font-size:20px">Відключення на ${esc(fDay.format(d))}</h2>
  ${slots ? `<div class="slots">${slots}</div>` : ''}
  ${outages.note ? `<p class="small">${esc(outages.note)}</p>` : ''}
  <a class="more" href="/grafik-vidkliuchen-svitla/">Графік за підчергами</a>
</div>`;
}

// блок на сторінці рубрики «Відключення»: веде на сторінку графіка
function outageRubricCard() {
  const actual = outages && outages.date && Array.isArray(outages.slots) && outages.date >= dayKey(NOW).split('.').reverse().join('-');
  const when = actual ? ` на ${esc(fDay.format(new Date(`${outages.date}T12:00:00`)))}` : '';
  return `<div class="card send" style="margin-bottom:24px"><p><b>Актуальний графік відключень світла в Рівному та області${when}</b> — години для кожної підчерги 1.1–6.2 за даними Рівнеобленерго, оновлюється кожні пів години.</p>
  <a class="btn" href="${OUT_URL}">Дивитися графік відключень</a>${cfg.outagesBot ? ` <a class="more" href="${esc(cfg.outagesBot)}">Графік і нагадування в Telegram</a>` : ''}</div>`;
}

// сторінка графіків відключень
const OUT_URL = '/grafik-vidkliuchen-svitla/';
function outagesPage() {
  const todayIso = dayKey(NOW).split('.').reverse().join('-');
  const tomorrowIso = dayKey(new Date(NOW.getTime() + 86400000)).split('.').reverse().join('-');
  const order = ['1.1', '1.2', '2.1', '2.2', '3.1', '3.2', '4.1', '4.2', '5.1', '5.2', '6.1', '6.2'];
  let days = outages && Array.isArray(outages.days) ? outages.days : (outages && outages.date ? [outages] : []);
  days = days.filter((x) => x && x.date && x.date >= todayIso).sort((x, y) => (x.date < y.date ? -1 : 1));
  const actual = days.length > 0;
  const label = (iso) => {
    const dd = new Date(`${iso}T12:00:00`);
    const pre = iso === todayIso ? 'Сьогодні, ' : iso === tomorrowIso ? 'Завтра, ' : '';
    return pre + fDay.format(dd);
  };
  const tableFor = (day) => {
    if (day.queues && Object.keys(day.queues).length) {
      return `<table class="sched"><thead><tr><th>Підчерга</th><th>Без світла</th></tr></thead><tbody>${order.filter((q) => day.queues[q]).map((q) => {
        const iv = day.queues[q] || [];
        return `<tr><td><b>${q}</b></td><td>${iv.length ? iv.map((x) => esc(String(x).replace('-', '–'))).join('<br>') : '<span class="ok">без відключень</span>'}</td></tr>`;
      }).join('')}</tbody></table>`;
    }
    return `<div class="slots">${(day.slots || []).map((x) => `<div><b>${esc(x.queues)}</b><br>${esc(x.time)}</div>`).join('')}</div>`;
  };
  const table = days.map((day) => `<h2 class="h" style="font-size:22px;margin-top:20px">${esc(label(day.date))}</h2>${day.note ? `<p class="small">${esc(day.note)}</p>` : ''}${tableFor(day)}`).join('');
  const d = actual ? new Date(`${days[0].date}T12:00:00`) : null;
  const outagesNote = '';
  const related = posts.filter((p) => p.rubric === 'tryvogy' && ENERGY_RE.test(`${p.title} ${p.lead}`)).slice(0, 8);
  const bot = cfg.outagesBot ? `<div class="card send"><p><b>Графік вашої підчерги — в Telegram.</b> Бот надішле години відключень для вашої підчерги на сьогодні й завтра та нагадає за 30 хвилин до вимкнення.</p>
    <a class="btn" href="${esc(cfg.outagesBot)}" target="_blank" rel="noopener">Підключити бота</a></div>` : '';
  const upd = outages && outages.updated_at ? new Date(outages.updated_at) : null;
  const updLabel = upd && !isNaN(upd) ? `Оновлено: ${fullDate(upd)}` : '';
  const FAQ = [
    ['Як дізнатися свою підчергу відключень у Рівному?',
      'Номер підчерги (від 1.1 до 6.2) Рівнеобленерго публікує у списках адрес: <a href="https://www.roe.vsei.ua/wp-content/uploads/2026/12/GPV_cherga_misto_Rivne_2.pdf" target="_blank" rel="noopener">черги для міста Рівне</a> та <a href="https://www.roe.vsei.ua/wp-content/uploads/2026/12/GPV_cherga_Rivnenska_oblast.pdf" target="_blank" rel="noopener">черги для Рівненської області</a>. Також підчергу підкажуть в особистому кабінеті споживача або в кол-центрі обленерго за номером (0362) 69-45-55. За словами обленерго, черги не змінюються — змінюються лише години відключень.'],
    ['Як часто оновлюється графік відключень?',
      'Рівнеобленерго може змінювати графік кілька разів на добу за командою НЕК «Укренерго». Ця сторінка автоматично перевіряє сайт обленерго кожні пів години й показує актуальні години для всіх підчерг на сьогодні та завтра.'],
    ['Чи може світло зникнути не за графіком?',
      'Так. Час вимкнення та увімкнення може відрізнятися від графіка до 1 години в бік збільшення через перемикання черг. Крім того, під час перевантаження мережі можливі аварійні відключення поза графіком.'],
    ['Що означають підчерги 1.1 і 1.2?',
      'Споживачі Рівненщини поділені на 6 черг, а кожна черга — на дві підчерги. Підчерги однієї черги часто вимикають одночасно, але години можуть відрізнятися, тому дивіться саме свою підчергу.'],
    ...(cfg.outagesBot ? [['Як отримувати графік відключень у Telegram?',
      `Підключіть <a href="${esc(cfg.outagesBot)}" target="_blank" rel="noopener">бот графіків відключень</a> і оберіть свою підчергу. Бот надсилатиме години відключень на сьогодні й завтра, повідомлятиме про зміни графіка та нагадуватиме за 30 хвилин до вимкнення.`]] : []),
  ];
  const faqHtml = `<section class="body faq"><h2>Питання та відповіді</h2>${FAQ.map(([q, a]) => `<h3>${esc(q)}</h3><p>${a}</p>`).join('')}</section>`;
  const body = `<main class="wrap"><article class="article">
  <nav class="crumbs" aria-label="Навігація"><a href="/">Головна</a> / <a href="/rubryka/tryvogy/">Тривоги та відключення</a></nav>
  <h1 class="h page-title">Графік відключень світла в Рівному та області на сьогодні й завтра</h1>
  ${updLabel ? `<p class="small">${esc(updLabel)} · за даними Рівнеобленерго</p>` : ''}
  ${actual ? `<p class="lead">Графіки погодинних відключень за даними Рівнеобленерго${days.length > 1 ? ' на сьогодні та завтра' : ''}. Графіки можуть змінюватися протягом доби.</p>${table}<p class="small">⚠️ Фактичний час вимкнення й увімкнення може відрізнятися від графіка — за даними Рівнеобленерго, до 1 години в бік збільшення через перемикання черг. Джерело: <a href="https://www.roe.vsei.ua/disconnections" target="_blank" rel="noopener">сайт Рівнеобленерго</a>.</p>` : '<p class="lead">Наразі графіки погодинних відключень на Рівненщині не застосовуються. Щойно Рівнеобленерго оголосить нові графіки, вони з’являться на цій сторінці.</p>'}
  ${bot}
  ${faqHtml}
  ${related.length ? `<section class="related"><h2 class="h">Новини про відключення</h2>${related.map((r) => `<a href="${r.url}">${esc(r.title)}</a>`).join('')}</section>` : ''}
</article></main>`;
  write('grafik-vidkliuchen-svitla/index.html', layout({
    title: actual ? `Графік відключень світла Рівне ${days[0].date === todayIso ? 'сьогодні, ' : ''}${fDay.format(d)}${days.length > 1 ? ` і ${fDay.format(new Date(`${days[1].date}T12:00:00`))}` : ''} — підчерги 1.1–6.2` : 'Графік відключень світла Рівне — підчерги 1.1–6.2',
    canonical: OUT_URL, current: 'tryvogy',
    description: actual ? `Актуальний графік відключень світла у Рівному та Рівненській області на ${days.map((x) => fDay.format(new Date(`${x.date}T12:00:00`))).join(' і ')}: години для кожної підчерги 1.1–6.2 за даними Рівнеобленерго. Оновлюється кожні пів години.` : 'Графік погодинних відключень світла у Рівному та Рівненській області за підчергами 1.1–6.2. Як дізнатися свою підчергу та отримувати графік у Telegram.',
    jsonld: ldJson({ '@context': 'https://schema.org', '@graph': [
      { '@type': 'WebPage', '@id': `${SITE}${OUT_URL}#page`, url: `${SITE}${OUT_URL}`, name: 'Графік відключень світла в Рівному та області', inLanguage: 'uk',
        ...(upd && !isNaN(upd) ? { dateModified: upd.toISOString() } : {}), publisher: { '@id': `${SITE}/#org` } },
      { '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a.replace(/<[^>]+>/g, '') } })) },
      ORG,
      crumbsLd([['Головна', '/'], ['Тривоги та відключення', '/rubryka/tryvogy/'], ['Графік відключень', OUT_URL]]),
    ] }),
    body,
  }));
}

const ctaCard = () => `<div class="card half cta">
  <h2 class="h">Тривоги, кримінал і графіки — першими в Telegram</h2>
  <p>Підпишіться на канал «${esc(cfg.name)}», щоб дізнаватися про події в місті раніше за всіх.</p>
  <a class="btn btn-light" style="align-self:flex-start" href="${esc(cfg.telegramChannel)}" target="_blank" rel="noopener">Підписатися</a>
</div>`;

// ---------- сторінки ----------
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'public'), OUT, { recursive: true });


// ---------- сторінки міст і районів (новини громад) ----------
const L = '\\p{L}';
const rx = (s) => new RegExp(`(?<!${L})(?:${s})(?!${L})`, 'u');
const TOWN_HUBS = [
  { slug: 'dubno', name: 'Дубно', h1: 'Новини Дубна та Дубенщини', gen: 'Дубна', wx: 'dubno', d: 'dubenskyi-raion', re: `Дубн(?:о|а|і|ом)|Дубенщин${L}*` },
  { slug: 'sarny', name: 'Сарни', h1: 'Новини Сарн і Сарненщини', gen: 'Сарн', wx: 'sarny', d: 'sarnenskyi-raion', re: `Сарн(?:и|ах|ам|ами)|Сарненськ${L}* громад${L}*|Сарненщин${L}*` },
  { slug: 'varash', name: 'Вараш', h1: 'Новини Вараша', gen: 'Вараша', wx: 'varash', d: 'varaskyi-raion', re: `Вараш(?:а|і|ем)?|Вараськ${L}* громад${L}*|Кузнецовськ${L}*` },
  { slug: 'kostopil', name: 'Костопіль', h1: 'Новини Костополя та Костопільщини', gen: 'Костополя', wx: 'kostopil', d: 'rivnenskyi-raion', re: `Костопіль|Костопол${L}*|Костопільськ${L}*|Костопільщин${L}*` },
  { slug: 'zdolbuniv', name: 'Здолбунів', h1: 'Новини Здолбунова та Здолбунівщини', gen: 'Здолбунова', wx: 'zdolbuniv', d: 'rivnenskyi-raion', re: `Здолбун${L}*` },
  { slug: 'ostroh', name: 'Острог', h1: 'Новини Острога', gen: 'Острога', wx: 'ostroh', d: 'rivnenskyi-raion', re: `Острог(?:а|ом)?|Острозі|Острозьк${L}*|Острожчин${L}*` },
  { slug: 'berezne', name: 'Березне', h1: 'Новини Березного та Березнівщини', gen: 'Березного', wx: 'berezne', d: 'rivnenskyi-raion', re: `Березне|Березного|Березному|Березнівськ${L}*|Березнівщин${L}*` },
  { slug: 'korets', name: 'Корець', h1: 'Новини Корця та Корецької громади', gen: 'Корця', wx: 'korets', d: 'rivnenskyi-raion', re: `Корець|Корц(?:я|і|ем)|Корецьк${L}*` },
  { slug: 'radyvyliv', name: 'Радивилів', h1: 'Новини Радивилова', gen: 'Радивилова', wx: 'radyvyliv', d: 'dubenskyi-raion', re: `Радивил${L}*` },
  { slug: 'dubrovytsia', name: 'Дубровиця', h1: 'Новини Дубровиці та Дубровиччини', gen: 'Дубровиці', wx: 'dubrovytsia', d: 'sarnenskyi-raion', re: `Дубровиц${L}*|Дубровиччин${L}*` },
  { slug: 'rokytne', name: 'Рокитне', h1: 'Новини Рокитного та Рокитнівщини', gen: 'Рокитного', wx: 'rokytne', d: 'sarnenskyi-raion', re: `Рокитн${L}*` },
  { slug: 'volodymyrets', name: 'Володимирець', h1: 'Новини Володимирця та Володимиреччини', gen: 'Володимирця', wx: 'volodymyrets', d: 'varaskyi-raion', re: `Володимирець|Володимирц(?:я|і|ем)|Володимирецьк${L}*|Володимиреччин${L}*` },
  { slug: 'zarichne', name: 'Зарічне', h1: 'Новини Зарічного', gen: 'Зарічного', wx: 'zarichne', d: 'varaskyi-raion', re: `Зарічн(?:е|ого|ому)|Зарічненськ${L}*|Зарічненщин${L}*` },
  { slug: 'hoshcha', name: 'Гоща', h1: 'Новини Гощі та Гощанської громади', gen: 'Гощі', d: 'rivnenskyi-raion', re: `Гощ(?:а|і|у|ею)|Гощанськ${L}*` },
  { slug: 'klevan', name: 'Клевань', h1: 'Новини Клевані', gen: 'Клевані', d: 'rivnenskyi-raion', re: `Клевань|Клевані|Клеванськ${L}*` },
];
const DISTRICT_HUBS = [
  { slug: 'rivnenskyi-raion', name: 'Рівненський район', h1: 'Новини Рівненського району', gen: 'Рівненського району',
    re: `Рівненськ${L}* район${L}*|Олександрійськ${L}* громад${L}*|Малий Любаш|Малолюбашанськ${L}*|Мізоч${L}*|Соснов(?:е|ого|ому)|Соснівськ${L}*|Квасилів${L}*|Корнин${L}*|Шпанів${L}*|Бармак${L}*|Великий Житин|Деражн${L}*|Тучин${L}*|Колоденк${L}*|Білокриниц${L}*|Великоомелянськ${L}*|Великомежиріцьк${L}*` },
  { slug: 'dubenskyi-raion', name: 'Дубенський район', h1: 'Новини Дубенського району', gen: 'Дубенського району',
    re: `Дубенськ${L}* район${L}*|Млинів(?:і|а)?|Млинівщин${L}*|Демидівк${L}*|Смиг${L}*|Мирогощ${L}*|Вербськ${L}*|Тараканів${L}*|Варкович${L}*|Острожець${L}*|Крупець${L}*|Боремел${L}*` },
  { slug: 'varaskyi-raion', name: 'Вараський район', h1: 'Новини Вараського району', gen: 'Вараського району',
    re: `Вараськ${L}* район${L}*|Рафалівк${L}*|Рафалівськ${L}*|Полиц(?:і|ях)|Полицьк${L}*|Каноничі|Каноницьк${L}*|Локниц${L}*|Морочн${L}*` },
  { slug: 'sarnenskyi-raion', name: 'Сарненський район', h1: 'Новини Сарненського району', gen: 'Сарненського району',
    re: `Сарненськ${L}* район${L}*|Клесів${L}*|Березов(?:е|ого|ому)|Висоцьк${L}*|Степан(?:ь|і)|Степанськ${L}*|Немович${L}*|Томашгород${L}*|Остк(?:и|ах)|Остківськ${L}*|Вирк(?:а|и|і)|Вирівськ${L}*|Люхч${L}*|Сохис${L}*` },
];
for (const h of [...TOWN_HUBS, ...DISTRICT_HUBS]) { h.rx = rx(h.re); h.url = `/novyny/${h.slug}/`; h.items = []; }
const plain = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
for (const p of posts) {
  p.hubs = [];
  if (/holovne-za-den/.test(p.slug)) continue; // підсумки дня не відносимо до громад
  const text = `${p.title} ${p.lead} ${plain(p.html).slice(0, 1500)}`;
  for (const h of TOWN_HUBS) if (h.rx.test(text)) { h.items.push(p); p.hubs.push(h); }
  for (const d of DISTRICT_HUBS) {
    if (d.rx.test(text) || p.hubs.some((t) => t.d === d.slug)) { d.items.push(p); p.hubs.push(d); }
  }
}
const HUB_MIN = 2;
const liveHubs = [...TOWN_HUBS, ...DISTRICT_HUBS].filter((h) => h.items.length >= HUB_MIN);
for (const p of posts) p.hubs = p.hubs.filter((h) => liveHubs.includes(h));
function hubChips(list, label) {
  const l = list.filter((h) => liveHubs.includes(h));
  if (!l.length) return '';
  return `<nav class="hub-chips" aria-label="${esc(label)}"><span class="small">${esc(label)}:</span>${l.map((h) => `<a href="${h.url}">${esc(h.name)}</a>`).join('')}</nav>`;
}
const HUBS_INDEX = '/hromady/';
function hubPages() {
  const counts = {};
  for (const h of liveHubs) {
    const district = DISTRICT_HUBS.find((d) => d.slug === h.d);
    const towns = TOWN_HUBS.filter((t) => t.d === h.slug);
    const wx = h.wx ? WX_CITIES.find((c) => c.slug === h.wx) : null;
    counts[h.slug] = paginate(h.items, h.url, ({ chunk, n, canonical, file, prev, next, nav }) => {
      const extra = n === 1 ? [
        towns.length ? hubChips(towns, 'Міста й громади району') : '',
        district && liveHubs.includes(district) ? hubChips([district], 'Район') : '',
        wx && wxCities.some((c) => c.slug === wx.slug) ? `<p class="small"><a href="${wx.url}">Погода в ${esc(wx.loc)} на 5 днів →</a></p>` : '',
      ].join('') : '';
      write(file, layout({
        title: `${h.h1} сьогодні${n > 1 ? ` — сторінка ${n}` : ''}`,
        description: `Останні новини ${h.gen}: події, ДТП, відключення світла й води, рішення влади, життя громад. Оновлюється щодня${n > 1 ? `, сторінка ${n}` : ''}.`,
        canonical, prev, next, current: 'oblast',
        jsonld: ldJson(crumbsLd([['Головна', '/'], ['Громади', HUBS_INDEX], [h.name, h.url]])),
        body: `<main class="wrap"><nav class="crumbs" aria-label="Навігація"><a href="/">Головна</a> / <a href="${HUBS_INDEX}">Громади</a></nav>
<h1 class="h page-title">${esc(h.h1)}</h1>${extra}<div class="grid">${chunk.map(tile).join('\n')}</div>${nav}</main>`,
      }));
    });
  }
  const section = (title, list) => {
    const l = list.filter((h) => liveHubs.includes(h));
    return l.length ? `<h2>${esc(title)}</h2><ul class="hub-list">${l.map((h) => `<li><a href="${h.url}">${esc(h.h1)}</a> <span class="small">(${h.items.length})</span></li>`).join('')}</ul>` : '';
  };
  write(`${HUBS_INDEX.slice(1)}index.html`, layout({
    title: 'Новини міст, громад і районів Рівненщини',
    description: 'Новини Дубна, Сарн, Вараша, Костополя, Здолбунова, Острога, Рокитного та інших громад Рівненської області за районами.',
    canonical: HUBS_INDEX, current: 'oblast',
    jsonld: ldJson(crumbsLd([['Головна', '/'], ['Громади', HUBS_INDEX]])),
    body: `<main class="wrap"><article class="article"><nav class="crumbs" aria-label="Навігація"><a href="/">Головна</a> / Громади</nav>
<h1 class="h page-title">Новини громад Рівненщини</h1>
<p class="lead">Оберіть район або місто, щоб побачити лише місцеві новини.</p>
<div class="body">${section('Райони', DISTRICT_HUBS)}${section('Міста й громади', TOWN_HUBS)}<p>Новини Рівного — у рубриці <a href="/rubryka/misto/">«Місто»</a>.</p></div></article></main>`,
  }));
  return counts;
}


// ---------- довідкові сторінки (постійно актуальні, з добіркою свіжих новин) ----------
const GUIDES = [
  {
    url: '/punkty-nezlamnosti-rivne/', short: 'Пункти незламності',
    title: 'Пункти незламності в Рівному та області: як знайти найближчий',
    h1: 'Пункти незламності в Рівному та Рівненській області',
    desc: 'Що є в пунктах незламності, як знайти найближчий у Рівному чи області через Дію, що взяти з собою під час блекауту. Свіжі новини про роботу пунктів.',
    match: /незламн/i,
    body: `<p class="lead">Пункт незламності — місце, де під час тривалого відключення світла можна зігрітися, зарядити телефон, скористатися інтернетом і зв’язком та отримати базову допомогу.</p>
<div class="body">
<h2>Як знайти найближчий пункт</h2>
<ol>
<li>Відкрийте застосунок <b>Дія</b> → <b>Сервіси</b> → <b>Пункти незламності</b>.</li>
<li>Дозвольте доступ до геолокації — Дія покаже пункти поруч і прокладе маршрут. Можна також знайти пункт вручну на мапі.</li>
<li><b>Завантажте мапу заздалегідь</b> — тоді вона працюватиме й без інтернету, коли зникне світло і зв’язок.</li>
</ol>
<p>Перелік пунктів незламності області також публікує <a href="https://www.rv.gov.ua/" target="_blank" rel="noopener">Рівненська ОВА</a>. За її даними (лютий 2026 року), в області працює близько 450 пунктів незламності. Частина пунктів у Рівному розгортається лише за потреби — під час тривалого блекауту.</p>
<h2>Що зазвичай є в пункті незламності</h2>
<ul><li>тепло й місце, де можна перечекати відключення;</li><li>електрика для зарядки телефонів, павербанків, ліхтариків;</li><li>мобільний зв’язок та інтернет;</li><li>питна вода, часто — гарячий чай;</li><li>аптечка й базова допомога.</li></ul>
<h2>Що взяти з собою</h2>
<ul><li>телефон, павербанк і зарядні кабелі;</li><li>документи (або їх копії в Дії);</li><li>теплий одяг, воду, ліки, які приймаєте постійно.</li></ul>
<p>Дізнатися, коли саме вимкнуть світло, можна на сторінці <a href="${OUT_URL}">графіка відключень</a> або в <a href="${esc(cfg.outagesBot || '')}">боті графіків</a> — він нагадає за 30 хвилин до відключення.</p>
</div>`,
  },
  {
    url: '/ukryttia-rivne/', short: 'Укриття',
    title: 'Укриття в Рівному: як знайти найближче і що робити під час тривоги',
    h1: 'Укриття в Рівному: як знайти найближче',
    desc: 'Як знайти найближче укриття чи сховище в Рівному та області через Дію, що робити під час повітряної тривоги і що взяти з собою.',
    match: /(?<![\p{L}«])укритт|(?<!водо)сховищ/iu,
    body: `<p class="lead">Під час повітряної тривоги найбезпечніше — перебувати в укритті. Знайти найближче можна заздалегідь, у кілька кліків.</p>
<div class="body">
<h2>Як знайти найближче укриття</h2>
<ol>
<li>Відкрийте застосунок <b>Дія</b> і знайдіть сервіс <b>Укриття</b>.</li>
<li>Дія покаже найближчі укриття, інформацію про них і прокладе маршрут.</li>
<li>Знайдіть укриття біля дому, роботи й школи дітей <b>до</b> тривоги — під час сирени на пошуки часу немає.</li>
</ol>
<p>Адреси укриттів у своєму будинку можна також уточнити в ОСББ чи управителя будинку, а в громадах області — у місцевій раді.</p>
<h2>Що робити, коли лунає тривога</h2>
<ul>
<li>Не ігноруйте сигнал — одразу йдіть до укриття.</li>
<li>Якщо дістатися укриття неможливо — залишайтеся в приміщенні без вікон або дотримуйтеся «правила двох стін»: між вами і вулицею мають бути щонайменше дві стіни.</li>
<li>Тримайтеся подалі від вікон і скляних конструкцій.</li>
<li>Виходьте лише після відбою тривоги.</li>
<li>Не знімайте й не публікуйте місця влучань та роботу ППО — це допомагає ворогу.</li>
</ul>
<h2>Тривожна валіза</h2>
<ul><li>документи або їх копії, гроші, банківська картка;</li><li>вода, перекус, необхідні ліки й аптечка;</li><li>телефон, павербанк, ліхтарик;</li><li>теплий одяг і плед.</li></ul>
<p>Актуальні тривоги в Рівному й області — у рубриці <a href="/rubryka/tryvogy/">«Тривоги та відключення»</a>.</p>
</div>`,
  },
  {
    url: '/korysni-telefony-rivne/', short: 'Корисні телефони',
    title: 'Корисні телефони Рівного: аварійні служби, світло, газ, вода',
    h1: 'Корисні телефони Рівного',
    desc: 'Номери аварійних служб у Рівному: поліція, швидка, рятувальники, газова служба, Рівнеобленерго, водоканал, гаряча лінія міської громади.',
    match: null,
    body: `<p class="lead">Збережіть ці номери в телефоні заздалегідь — під час відключень світла шукати їх в інтернеті може бути ніде.</p>
<div class="body">
<h2>Екстрені служби</h2>
<table class="sched phones"><tbody>
<tr><td><a href="tel:112"><b>112</b></a></td><td>Єдиний номер екстреної допомоги (працює навіть без SIM-картки)</td></tr>
<tr><td><a href="tel:101"><b>101</b></a></td><td>Рятувальники ДСНС — пожежа, надзвичайна ситуація</td></tr>
<tr><td><a href="tel:102"><b>102</b></a></td><td>Поліція</td></tr>
<tr><td><a href="tel:103"><b>103</b></a></td><td>Швидка медична допомога</td></tr>
<tr><td><a href="tel:104"><b>104</b></a></td><td>Аварійна газова служба (запах газу, витік)</td></tr>
</tbody></table>
<h2>Комунальні служби Рівного</h2>
<table class="sched phones"><tbody>
<tr><td><a href="tel:+380362694555"><b>(0362) 69-45-55</b></a></td><td>Рівнеобленерго, кол-центр — відключення й аварії світла. <a href="${OUT_URL}">Графік відключень</a></td></tr>
<tr><td><a href="tel:+380362623215"><b>62-32-15</b></a>,<br><a href="tel:+380503754070"><b>050 375 40 70</b></a></td><td>Рівнеоблводоканал, диспетчерська — аварії водопостачання, замовлення підвезення питної води (за повідомленням водоканалу, грудень 2026)</td></tr>
<tr><td><a href="tel:1553"><b>1553</b></a></td><td>Гаряча лінія Рівненської міської громади — комунальні проблеми, благоустрій, звернення до міської влади</td></tr>
</tbody></table>
<p class="small">Номери можуть змінюватися. Помітили неточність — напишіть нам${cfg.email ? `: <a href="mailto:${esc(cfg.email)}">${esc(cfg.email)}</a>` : ''}.</p>
<h2>Корисне під час відключень</h2>
<ul>
<li><a href="${OUT_URL}">Графік відключень світла в Рівному</a> — години для кожної підчерги на сьогодні й завтра.</li>
<li><a href="/vidkliuchennia-vody-rivne/">Відключення води в Рівному</a> — останні повідомлення водоканалу.</li>
<li><a href="/punkty-nezlamnosti-rivne/">Пункти незламності</a> — де зігрітися й зарядити телефон.</li>
<li><a href="/ukryttia-rivne/">Укриття</a> — як знайти найближче.</li>
</ul>
</div>`,
  },
  {
    url: '/vidkliuchennia-vody-rivne/', short: 'Відключення води',
    title: 'Відключення води в Рівному сьогодні: адреси й час',
    h1: 'Відключення води в Рівному',
    desc: 'Де і коли не буде води в Рівному: планові ремонти й аварії на водопроводі, адреси будинків, час відновлення. Оновлюється щодня.',
    match: /без води|відключ\p{L}* вод|водопостачанн|водопровід|водопровод|водоканал|тиск\p{L}* вод/iu,
    rubrics: ['tryvogy', 'misto', 'oblast'],
    body: `<p class="lead">Тут зібрані останні повідомлення про планові й аварійні відключення води в Рівному: адреси, час і контакти водоканалу.</p>
<div class="body">
<h2>Куди звертатися</h2>
<ul>
<li><b>Рівнеоблводоканал, диспетчерська:</b> 62-32-15, 050 375 40 70 — аварії, відсутність води, замовлення підвезення питної води.</li>
<li><b>Гаряча лінія Рівненської громади:</b> 1553.</li>
</ul>
<p>Під час тривалих відключень світла вода може подаватися зі зниженим тиском — особливо на верхніх поверхах. Тримайте вдома запас питної й технічної води.</p>
<p>Інші номери — на сторінці <a href="/korysni-telefony-rivne/">«Корисні телефони Рівного»</a>.</p>
</div>`,
  },
];
const GUIDE_INDEX = '/dovidnyk/';
function guidePages() {
  for (const g of GUIDES) {
    const news = g.match ? posts.filter((p) => !/holovne-za-den/.test(p.slug) && (!g.rubrics || g.rubrics.includes(p.rubric)) && g.match.test(`${p.title} ${p.lead}`)).slice(0, 8) : [];
    const others = GUIDES.filter((x) => x !== g).map((x) => `<a href="${x.url}">${esc(x.short)}</a>`).join('');
    const body = `<main class="wrap"><article class="article">
<nav class="crumbs" aria-label="Навігація"><a href="/">Головна</a> / <a href="${GUIDE_INDEX}">Довідник</a></nav>
<h1 class="h page-title">${esc(g.h1)}</h1>
${g.body}
${news.length ? `<h2 class="h section-title" style="margin-top:28px">Останні новини на тему</h2>${listPage(news)}` : ''}
<p class="small" style="margin-top:20px">Сторінку оновлено: ${esc(fullDate(NOW))}.</p>
<nav class="hub-chips" aria-label="Довідник"><span class="small">Довідник:</span>${others}<a href="${OUT_URL}">Графік відключень</a><a href="/pohoda/">Погода</a></nav>
</article></main>`;
    write(`${g.url.slice(1)}index.html`, layout({ title: g.title, description: g.desc, canonical: g.url, current: '', body,
      jsonld: ldJson({ '@context': 'https://schema.org', '@type': 'WebPage', name: g.h1, url: SITE + g.url, dateModified: NOW.toISOString(), publisher: { '@id': `${SITE}/#org` } }) + ldJson(crumbsLd([['Головна', '/'], ['Довідник', GUIDE_INDEX], [g.short, g.url]])) }));
  }
  write(`${GUIDE_INDEX.slice(1)}index.html`, layout({
    title: 'Довідник рівнянина: світло, вода, укриття, корисні телефони',
    description: 'Корисне для мешканців Рівного та області: графік відключень світла, відключення води, пункти незламності, укриття, аварійні телефони, погода, новини громад.',
    canonical: GUIDE_INDEX, current: '',
    jsonld: ldJson(crumbsLd([['Головна', '/'], ['Довідник', GUIDE_INDEX]])),
    body: `<main class="wrap"><article class="article"><nav class="crumbs" aria-label="Навігація"><a href="/">Головна</a> / Довідник</nav>
<h1 class="h page-title">Довідник рівнянина</h1><div class="body"><ul>
<li><a href="${OUT_URL}">Графік відключень світла в Рівному та області</a></li>
${GUIDES.map((g) => `<li><a href="${g.url}">${esc(g.h1)}</a></li>`).join('')}
<li><a href="/pohoda/">Погода в Рівному та містах області</a></li>
<li><a href="${HUBS_INDEX}">Новини громад і районів Рівненщини</a></li>
</ul></div></article></main>`,
  }));
}

// головна: блоки рубрик з останніми новинами
function rubricBlocks() {
  const blocks = Object.entries(cfg.rubrics).map(([key, name]) => {
    const items = posts.filter((p) => p.rubric === key).slice(0, 4);
    if (!items.length) return '';
    return `<section class="rub-block" aria-labelledby="rb-${key}">
  <div class="rub-head"><h2 class="h section-title" id="rb-${key}"><a href="/rubryka/${key}/">${esc(name)}</a></h2><a class="more" href="/rubryka/${key}/">Усі новини рубрики →</a></div>
  <div class="grid">${items.map(tile).join('\n')}</div>
</section>`;
  }).join('\n');
  return blocks;
}
// головна
{
  const pool = posts.slice(0, cfg.homepageLimit);
  const hero = pool.find((p) => p.important && p.image) || pool.find((p) => p.image) || pool[0];
  const feed = pool.slice(0, 8);
  // дві-три додаткові новини під головною, щоб заповнити колонку поруч зі стрічкою
  const subs = pool.filter((p) => p !== hero && p.image).slice(0, 2);
  const body = `<main class="wrap">
${hero ? `<section class="row">
  <article class="hero">
    <a href="${hero.url}" tabindex="-1" aria-hidden="true">${hero.image ? img(hero, 'ph', true) : '<span class="ph cover"><img src="/img/logo-512.png" alt=""></span>'}</a>
    <span class="kicker">${esc(cfg.rubrics[hero.rubric])} · ${esc(timeLabel(hero.date))}</span>
    <h1 class="h"><a href="${hero.url}">${esc(hero.title)}</a></h1>
    ${hero.lead ? `<p>${esc(hero.lead)}</p>` : ''}
    ${subs.length ? `<div class="subs">${subs.map((p) => `<a class="sub" href="${p.url}">${img(p, 'sub-ph')}<span><span class="kicker">${esc(cfg.rubrics[p.rubric])} · ${esc(timeLabel(p.date))}</span><b>${esc(p.title)}</b></span></a>`).join('')}</div>` : ''}
  </article>
  <aside class="card feed" aria-label="Стрічка новин">
    <h2 class="h">Стрічка новин</h2>
    ${feed.map((p) => `<a href="${p.url}"><time datetime="${p.date.toISOString()}">${esc(timeLabel(p.date))}</time><span${p.important ? ' class="imp"' : ''}>${esc(p.title)}</span></a>`).join('\n    ')}
    <a class="more" href="/novyny/">Усі новини</a>
  </aside>
</section>` : '<p>Новин поки немає.</p>'}
<section class="row">${outageCard()}${weatherCard()}${ctaCard()}</section>
${rubricBlocks()}
</main>`;
  write('index.html', layout({ canonical: '/', current: 'home', body,
    description: `${cfg.tagline}: тривоги, кримінал і ДТП, відключення світла, події міста — оперативно щодня.`,
    jsonld: ldJson({ '@context': 'https://schema.org', '@graph': [ORG,
      { '@type': 'WebSite', '@id': `${SITE}/#site`, url: `${SITE}/`, name: cfg.name, inLanguage: 'uk', publisher: { '@id': `${SITE}/#org` } }] }) }));
}

// усі новини
function listPage(items) {
  return `<div class="list">${items.map((p) => `<a href="${p.url}"><time datetime="${p.date.toISOString()}">${esc(fullDate(p.date))}</time><strong>${esc(p.title)}</strong></a>`).join('')}</div>`;
}
const newsPages = paginate(posts, '/novyny/', ({ chunk, n, canonical, file, prev, next, nav }) =>
  write(file, layout({
    title: n > 1 ? `Усі новини Рівного — сторінка ${n}` : 'Усі новини Рівного', canonical, prev, next,
    description: `Стрічка новин Рівного та Рівненської області${n > 1 ? `, сторінка ${n}` : ''}.`,
    body: `<main class="wrap"><h1 class="h page-title">Усі новини</h1>${listPage(chunk)}${nav}</main>`,
  })));

// рубрики
const RUBRIC_H1 = {
  misto: 'Новини Рівного',
  oblast: 'Новини Рівненської області',
  ukraina: 'Новини України та світу',
  tryvogy: 'Тривоги та відключення в Рівному й області',
  kryminal: 'Кримінал і ДТП у Рівному та області',
  sport: 'Спорт Рівного та Рівненщини',
};
const RUBRIC_DESC = {
  misto: 'Життя Рівного: міська влада, транспорт, комунальні служби, соціальні новини',
  oblast: 'Новини громад Рівненської області: Дубно, Сарни, Вараш, Костопіль, Здолбунів, Острог та інші',
  ukraina: 'Головні новини України та світу, важливі для мешканців Рівненщини',
  tryvogy: 'Повітряні тривоги, наслідки атак, відключення світла, води й газу та графіки в Рівному й Рівненській області',
  kryminal: 'Кримінальні новини, злочини, робота поліції та ДТП у Рівному й Рівненській області',
  sport: 'Спортивні новини Рівного та області: футбол, баскетбол, бокс, змагання, перемоги рівненських спортсменів',
};
const ENERGY_RE = /світл|електр|графік\p{L}* відключ|відключ\p{L}* (світла|електро)|підчерг|енерг/iu;
const rubricPages = {};
for (const [key, name] of Object.entries(cfg.rubrics)) {
  const items = posts.filter((p) => p.rubric === key);
  rubricPages[key] = paginate(items, `/rubryka/${key}/`, ({ chunk, n, canonical, file, prev, next, nav }) =>
    write(file, layout({
      title: `${RUBRIC_H1[key] || name}${n > 1 ? ` — сторінка ${n}` : ''}`,
      description: `${RUBRIC_DESC[key] || `${name}: останні новини Рівного та Рівненської області`}${n > 1 ? `, сторінка ${n}` : ''}.`,
      canonical, prev, next, current: key,
      jsonld: ldJson(crumbsLd([['Головна', '/'], [name, `/rubryka/${key}/`]])),
      body: `<main class="wrap"><h1 class="h page-title">${esc(RUBRIC_H1[key] || name)}</h1>${key === 'oblast' && n === 1 ? hubChips([...DISTRICT_HUBS, ...TOWN_HUBS], 'Новини громад') : ''}${key === 'tryvogy' && n === 1 ? outageRubricCard() : ''}${chunk.length ? `<div class="grid">${chunk.map(tile).join('\n')}</div>` : '<p>У цій рубриці поки немає новин.</p>'}${nav}</main>`,
    })));
}

// новини
for (const p of posts) {
  const related = posts.filter((x) => x !== p && x.rubric === p.rubric).slice(0, 3);
  const shareUrl = encodeURIComponent(SITE + p.url);
  const jsonld = ldJson({ '@context': 'https://schema.org', '@graph': [{
    '@type': 'NewsArticle', headline: p.title.slice(0, 110), description: p.lead,
    datePublished: p.date.toISOString(), dateModified: p.date.toISOString(),
    image: [p.cover.startsWith('http') ? p.cover : SITE + p.cover],
    author: { '@type': 'Organization', name: `Редакція «${cfg.name}»`, url: `${SITE}/` },
    publisher: { '@id': `${SITE}/#org` }, articleSection: cfg.rubrics[p.rubric], inLanguage: 'uk',
    isAccessibleForFree: true, mainEntityOfPage: SITE + p.url,
    contentLocation: { '@type': 'Place', name: 'Рівне, Рівненська область' },
  }, ORG, crumbsLd([['Головна', '/'], [cfg.rubrics[p.rubric], `/rubryka/${p.rubric}/`], [p.title, p.url]])] });
  const body = `<main class="wrap"><div class="row">
<article class="article">
  <nav class="crumbs" aria-label="Навігація"><a href="/">Головна</a> / <a href="/rubryka/${p.rubric}/">${esc(cfg.rubrics[p.rubric])}</a></nav>
  <h1 class="h">${esc(p.title)}</h1>
  <div class="meta">
    <time datetime="${p.date.toISOString()}">${esc(fullDate(p.date))}</time>
    ${p.source ? `<span>Джерело: ${p.sourceUrl ? `<a href="${esc(p.sourceUrl)}" rel="noopener" target="_blank" style="color:inherit;text-decoration:underline">${esc(p.source)}</a>` : esc(p.source)}</span>` : ''}
    <span>${esc(p.author)}</span>
  </div>
  ${p.image ? `<figure class="photo">${img(p, 'ph', true)}${p.imageCredit ? `<figcaption>${esc(p.imageCredit)}</figcaption>` : ''}</figure>` : img(p, 'ph', true)}
  ${p.lead ? `<p class="lead">${esc(p.lead)}</p>` : ''}
  <div class="body">${p.html}</div>
  ${hubChips(p.hubs || [], 'Більше новин')}
  ${wxLink(p)}
  ${p.rubric === 'tryvogy' && ENERGY_RE.test(`${p.title} ${p.lead}`) ? `<div class="card send"><p><b>Актуальний графік відключень світла в Рівному</b> — години для кожної підчерги на сьогодні й завтра.</p>
    <a class="btn" href="${OUT_URL}">Дивитися графік</a></div>` : ''}
  ${cfg.telegramBot ? `<div class="card send"><p><b>Бачили ДТП чи подію в місті?</b> Надішліть фото або відео в наш Telegram-бот.</p>
    <a class="btn" href="${esc(cfg.telegramBot)}" target="_blank" rel="noopener">Надіслати новину</a></div>` : `<div class="card send"><p><b>Новини Рівного першими.</b> Тривоги, кримінал і графіки відключень — у нашому Telegram-каналі.</p>
    <a class="btn" href="${esc(cfg.telegramChannel)}" target="_blank" rel="noopener">Підписатися</a></div>`}
  <div class="share"><span class="small">Поділитися:</span>
    <a class="btn btn-outline" href="https://t.me/share/url?url=${shareUrl}&text=${encodeURIComponent(p.title)}" target="_blank" rel="noopener">Telegram</a>
    <a class="btn btn-outline" href="https://www.facebook.com/sharer/sharer.php?u=${shareUrl}" target="_blank" rel="noopener">Facebook</a>
    <button class="btn btn-outline" type="button" onclick="navigator.clipboard.writeText(location.href).then(()=>{this.textContent='Скопійовано'})">Копіювати посилання</button>
  </div>
  ${related.length ? `<section class="related"><h2 class="h">Читайте також</h2>${related.map((r) => `<a href="${r.url}">${esc(r.title)}</a>`).join('')}</section>` : ''}
</article>
<aside class="side">
  ${ctaCard().replace('card half cta', 'card stack cta').replace('Тривоги, кримінал і графіки — першими в Telegram', 'Новини Рівного першими')}
  ${posts.length > 1 ? `<div class="card feed"><h2 class="h" style="font-size:18px">Останні новини</h2>
    ${posts.filter((x) => x !== p).slice(0, 5).map((x) => `<a href="${x.url}"><time>${esc(timeLabel(x.date))}</time><span>${esc(x.title)}</span></a>`).join('')}
  </div>` : ''}
</aside>
</div></main>`;
  write(`news/${p.slug}/index.html`, layout({
    title: p.title, description: p.lead || p.title, canonical: p.url, current: p.rubric,
    og: { type: 'article', image: p.cover, published: p.date.toISOString(), section: cfg.rubrics[p.rubric] }, jsonld, body,
  }));
}

// статичні сторінки
write('404.html', layout({
  title: 'Сторінку не знайдено', canonical: '/404.html', noindex: true,
  body: `<main class="wrap"><h1 class="h page-title">Сторінку не знайдено</h1><p><a class="more" href="/">На головну</a></p></main>`,
}));


function aboutPage() {
  const URL_ = '/pro-nas/';
  const mail = cfg.email ? `<a href="mailto:${esc(cfg.email)}">${esc(cfg.email)}</a>` : '';
  const body = `<main class="wrap"><article class="article">
  <nav class="crumbs" aria-label="Навігація"><a href="/">Головна</a> / Про нас</nav>
  <h1 class="h page-title">Про видання «${esc(cfg.name)}»</h1>
  <p class="lead">«${esc(cfg.name)}» — незалежне регіональне онлайн-видання про Рівне та Рівненську область.</p>
  <div class="body">
    <p>Ми коротко й без зайвого розповідаємо про те, що важливо мешканцям міста й області: безпеку та повітряні тривоги, ДТП, відключення світла, води й газу, роботу влади, події громад і головні новини України.</p>
    <h2>Як ми працюємо</h2>
    <ul>
      <li>Спираємося на офіційні джерела: Рівненську ОВА, міську раду, поліцію, ДСНС, Рівнеобленерго та інші державні служби.</li>
      <li>Не публікуємо подробиць, які можуть зашкодити безпеці: місць влучань, роботи ППО, пересування військових.</li>
      <li>Фото беремо лише з офіційних джерел і завжди підписуємо, або використовуємо власні ілюстрації рубрик.</li>
      <li>Помітили помилку чи неточність — напишіть нам, ми перевіримо й виправимо.</li>
    </ul>
    <h2>Корисне</h2>
    <ul>
      <li><a href="/grafik-vidkliuchen-svitla/">Графік відключень світла</a> у Рівному та області${cfg.outagesBot ? ` і <a href="${esc(cfg.outagesBot)}">бот графіків</a> з нагадуваннями` : ''}.</li>
      <li><a href="/pohoda/">Погода</a> в Рівному та містах області.</li>
    </ul>
    <h2>Контакти</h2>
    <ul>
      ${mail ? `<li>Пошта редакції: ${mail}</li>` : ''}
      ${cfg.telegramBot ? `<li>Надіслати новину, фото чи відео: <a href="${esc(cfg.telegramBot)}">Telegram-бот</a></li>` : ''}
      <li>Telegram-канал: <a href="${esc(cfg.telegramChannel)}" target="_blank" rel="noopener">«${esc(cfg.name)}»</a>${cfg.threads ? `, Threads: <a href="${esc(cfg.threads)}" target="_blank" rel="noopener">@rivnianyn1</a>` : ''}</li>
    </ul>
  </div>
</article></main>`;
  write('pro-nas/index.html', layout({
    title: `Про нас — ${cfg.name}, новини Рівного та області`,
    description: `«${cfg.name}» — незалежне онлайн-видання про Рівне та Рівненську область. Як ми працюємо і як з нами зв'язатися.`,
    canonical: URL_, current: '', body,
    jsonld: ldJson({ '@context': 'https://schema.org', '@type': 'AboutPage', url: SITE + URL_, name: `Про ${cfg.name}`, mainEntity: ORG }) + ldJson(crumbsLd([['Головна', '/'], ['Про нас', URL_]])),
  }));
}

outagesPage();
weatherPage();
aboutPage();
const hubCounts = hubPages();
guidePages();

// RSS
const rssItems = posts.slice(0, 50).map((p) => `<item><title>${esc(p.title)}</title><link>${SITE}${p.url}</link><guid>${SITE}${p.url}</guid><pubDate>${p.date.toUTCString()}</pubDate><category>${esc(cfg.rubrics[p.rubric])}</category><description>${esc(p.lead)}</description></item>`).join('\n');
write('rss.xml', `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>${esc(cfg.name)}</title><link>${SITE}/</link><description>${esc(cfg.tagline)}</description><language>uk</language><lastBuildDate>${NOW.toUTCString()}</lastBuildDate>
${rssItems}
</channel></rss>`);

// редиректи з видалених дублікатів
const redirects = readJson('data/redirects.json', {}) || {};
for (const [from, to] of Object.entries(redirects)) {
  write(`${from.replace(/^\/|\/$/g, '')}/index.html`, `<!doctype html>
<html lang="uk"><head><meta charset="utf-8"><title>Перенаправлення — ${esc(cfg.name)}</title>
<link rel="canonical" href="${SITE}${to}"><meta name="robots" content="noindex, follow">
<meta http-equiv="refresh" content="0; url=${to}"></head>
<body><p>Новину перенесено: <a href="${to}">${SITE}${to}</a></p></body></html>`);
}

// sitemap
const pageUrls = (base, n) => Array.from({ length: n }, (_, i) => (i ? `${base}page/${i + 1}/` : base));
const staticUrls = ['/', OUT_URL, '/pro-nas/', GUIDE_INDEX, ...GUIDES.map((g) => g.url), HUBS_INDEX, ...liveHubs.flatMap((h) => pageUrls(h.url, hubCounts[h.slug] || 1)), ...(wxCities.length ? [WX_INDEX, ...wxCities.map((c) => c.url)] : []), ...pageUrls('/novyny/', newsPages), 
  ...Object.keys(cfg.rubrics).flatMap((k) => pageUrls(`/rubryka/${k}/`, rubricPages[k]))];
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${staticUrls.map((u) => {
  const outUpd = u === OUT_URL && outages && outages.updated_at ? new Date(outages.updated_at) : null;
  const lm = outUpd && !isNaN(outUpd) ? outUpd.toISOString() : (posts[0] && !u.includes('page/') ? posts[0].date.toISOString() : '');
  return `<url><loc>${SITE}${u}</loc>${lm ? `<lastmod>${lm}</lastmod>` : ''}</url>`;
}).join('\n')}
${posts.map((p) => `<url><loc>${SITE}${p.url}</loc><lastmod>${p.date.toISOString()}</lastmod></url>`).join('\n')}
</urlset>`);

// Google News sitemap: лише останні 2 доби
const fresh = posts.filter((p) => NOW - p.date < 48 * 3600 * 1000);
write('news-sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${fresh.map((p) => `<url><loc>${SITE}${p.url}</loc><news:news><news:publication><news:name>${esc(cfg.name)}</news:name><news:language>uk</news:language></news:publication><news:publication_date>${p.date.toISOString()}</news:publication_date><news:title>${esc(p.title)}</news:title></news:news></url>`).join('\n')}
</urlset>`);

write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\nSitemap: ${SITE}/news-sitemap.xml\n`);

console.log(`Готово: ${posts.length} новин → ${path.relative(process.cwd(), OUT) || 'dist'}/`);
