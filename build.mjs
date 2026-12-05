// Static site generator for thefastdesigns.online — run: node build.mjs
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cpSync } from 'node:fs';
import { execSync } from 'node:child_process';
import * as SEO from './src/seo.mjs';
import { ICONS, LOGO } from './src/lib.mjs';
import { md, parseArticles } from './src/md.mjs';
import EXTRA from './src/extra.mjs';
import color from './src/tools/color.mjs';
import css from './src/tools/css.mjs';
import image from './src/tools/image.mjs';
import gen from './src/tools/gen.mjs';
import calc from './src/tools/calc.mjs';
import moreColorCss from './src/tools/more-color-css.mjs';
import moreImage from './src/tools/more-image.mjs';
import moreGenCalc from './src/tools/more-gen-calc.mjs';

const SCENES = createRequire(import.meta.url)('./scripts/scenes.cjs');
const SITE = 'https://thefastdesigns.online', BRAND = 'TheFastDesigns', OUT = 'public', EMAIL = 'elonopo@gmail.com';
const TOOLS = [...color, ...css, ...image, ...gen, ...calc, ...moreColorCss, ...moreImage, ...moreGenCalc];
const CATS = [
  { id: 'color', name: 'Color Tools', blurb: 'Convert, check, extract and generate colors and palettes.' },
  { id: 'css', name: 'CSS Generators', blurb: 'Visual editors that write clean, copy-ready CSS for you.' },
  { id: 'image', name: 'Image Tools', blurb: 'Resize, compress, convert and edit images privately in your browser.' },
  { id: 'gen', name: 'Typography & Generators', blurb: 'QR codes, type scales, text tools, textures and SVG shapes.' },
  { id: 'calc', name: 'Design Calculators', blurb: 'Ratios, units, resolution, paper sizes and grid maths for screen and print.' },
];
const catName = id => CATS.find(c => c.id === id).name;
const catUrl = id => `/${SEO.categories[id].slug}/`;
// ---------- SEO overrides ----------
const SRC = {}; [['color', color], ['css', css], ['image', image], ['gen', gen], ['calc', calc], ['more-color-css', moreColorCss], ['more-image', moreImage], ['more-gen-calc', moreGenCalc]].forEach(([f, list]) => list.forEach(t => SRC[t.slug] = `src/tools/${f}.mjs`));
for (const t of TOOLS) { const o = SEO.tools[t.slug]; if (!o) throw new Error('No SEO entry for tool ' + t.slug); Object.assign(t, { title: o.title, desc: o.desc, intro: o.intro, example: o.example, h1: o.h1 || t.name }); }
const gitDate = f => { try { return execSync(`git log -1 --format=%cs -- "${f}"`, { encoding: 'utf8' }).trim() || null; } catch { return null; } };
const toolBy = Object.fromEntries(TOOLS.map(t => [t.slug, t]));

// ---------- blog ----------
const ARTICLES = readdirSync('src/blog').filter(f => f.endsWith('.md')).sort().flatMap(f => parseArticles(readFileSync('src/blog/' + f, 'utf8')).map(a => (a.file = 'src/blog/' + f, a)));
ARTICLES.forEach(a => { const o = SEO.articles[a.slug]; if (!o) throw new Error('No SEO entry for article ' + a.slug); [a.seoTitle, a.desc, a.keywords] = o; a.tool = toolBy[a.tool]; if (!a.tool) throw new Error('Article without valid tool: ' + a.slug); a.cat = a.tool.cat; a.words = 0; });
const blogToTool = Object.fromEntries(ARTICLES.map(a => [`/blog/${a.slug}/`, `/tools/${a.tool.slug}/`]));
ARTICLES.forEach(a => {
  a.body = a.body.replace(/\]\(\/blog\/[^)#\s]*\/\)/g, m => { const u = m.slice(2, -1); return blogToTool[u] ? `](${blogToTool[u]}#guide)` : m; })
    .replace(/\b([Oo]ur|[Tt]he) \[([^\]]+)\]\((\/tools\/[^)#\s]*\/)(#guide)?\)/g, (m, w, txt, u) => u === `/tools/${a.tool.slug}/` ? `${w[0] === w[0].toUpperCase() ? 'The' : 'the'} ${txt} above` : m)
    .replace(/\[([^\]]+)\]\((\/tools\/[^)#\s]*\/)(#guide)?\)/g, (m, txt, u) => u === `/tools/${a.tool.slug}/` ? txt : m);
  const r = md(a.body); a.html = r.html; a.toc = r.toc; a.words = a.body.split(/\s+/).filter(Boolean).length; a.mins = Math.max(3, Math.round(a.words / 220)); });
const articleFor = Object.fromEntries(ARTICLES.map(a => [a.tool.slug, a]));

// ---------- sanity checks ----------
const seen = { slug: new Set(), title: new Set(), desc: new Set() };
for (const x of [...TOOLS, ...ARTICLES]) for (const k of ['slug', 'title', 'desc']) { if (seen[k].has(x[k])) throw new Error(`Duplicate ${k}: ${x[k]}`); seen[k].add(x[k]); }
for (const t of TOOLS) { if (t.title.length > 60) console.warn(`! tool title ${t.title.length} chars: ${t.slug}`); if (t.desc.length > 160) console.warn(`! tool desc ${t.desc.length} chars: ${t.slug}`); }
for (const a of ARTICLES) { if (a.seoTitle.length > 60) console.warn(`! article title ${a.seoTitle.length} chars: ${a.slug}`); if (a.desc.length > 160) console.warn(`! article desc ${a.desc.length} chars: ${a.slug}`); }
for (const t of TOOLS) if (String(t.js).includes('</script') || String(t.pre || '').includes('</script')) throw new Error('Script tag inside tool JS: ' + t.slug);
const validPaths = new Set(['/', ...CATS.map(c => catUrl(c.id)), '/about/', '/author/sam-arden/', '/privacy/', '/terms/', '/disclaimer/', '/contact/', ...TOOLS.map(t => `/tools/${t.slug}/`)]);
for (const a of ARTICLES) { for (const [, u] of a.body.matchAll(/\]\((\/[^)#\s]*)/g)) if (!validPaths.has(u)) console.warn(`! broken link in ${a.slug}: ${u}`); }

// ---------- assets ----------
rmSync(OUT, { recursive: true, force: true });
mkdirSync(`${OUT}/assets`, { recursive: true });
const minCss = readFileSync('src/assets/style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '').replace(/\s*([{}:;,>])\s*/g, '$1').replace(/;}/g, '}');
const appJs = readFileSync('src/assets/app.js', 'utf8').replace(/^\s*\/\*[^\n]*\*\/\s*$/gm, '').replace(/^\s+/gm, '').replace(/\n{2,}/g, '\n');
const hash = s => createHash('sha1').update(s).digest('hex').slice(0, 8);
writeFileSync(`${OUT}/assets/style.css`, minCss);
writeFileSync(`${OUT}/assets/app.js`, appJs);
const V = { css: hash(minCss), js: hash(appJs) };
const faviconSvg = LOGO.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace(' aria-hidden="true"', '');
writeFileSync(`${OUT}/favicon.svg`, faviconSvg);
writeFileSync(`${OUT}/assets/logo.svg`, faviconSvg);
if (existsSync('src/images')) cpSync('src/images', `${OUT}/images`, { recursive: true });
for (const f of ['apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'og-image.png']) if (existsSync(`src/assets/${f}`)) copyFileSync(`src/assets/${f}`, `${OUT}/${f}`);

// ---------- templates ----------
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ld = o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const imgV = f => existsSync(f) ? '?v=' + hash(readFileSync(f)) : '';
const iu = (dir, name) => `/images/${dir}/${name}${imgV(`src/images/${dir}/${name}`)}`;
const alt = key => esc(SCENES[key] ? SCENES[key].alt : '');
const pic = (dir, key, { sizes = '(max-width: 860px) 100vw, 760px', eager = false, cls = '' } = {}) => existsSync(`src/images/${dir}/${key}.webp`) ? `<img${cls ? ` class="${cls}"` : ''} src="${iu(dir, key + '.webp')}" srcset="${iu(dir, key + '-640.webp')} 640w, ${iu(dir, key + '.webp')} 1200w" sizes="${sizes}" width="1200" height="630" alt="${alt(key)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">` : '';
const thumb = (key, { sizes = '(max-width: 700px) calc(100vw - 40px), 380px', eager = 0 } = {}) => existsSync(`src/images/blog/${key}-640.webp`) ? `<img src="${iu('blog', key + '-640.webp')}" srcset="${iu('blog', key + '-400.webp')} 400w, ${iu('blog', key + '-640.webp')} 640w" sizes="${sizes}" width="640" height="336" alt="${alt(key)}" ${eager ? (eager === 2 ? 'fetchpriority="high"' : 'loading="eager"') : 'loading="lazy"'} decoding="async">` : '';
const ogFor = key => existsSync(`src/images/blog/${key}-og.jpg`) ? `${SITE}/images/blog/${key}-og.jpg` : null;
const fullTitle = t => (t.length + BRAND.length + 3 <= 60 ? `${t} | ${BRAND}` : t);
const fmtDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

function head({ title, desc, path, kw = [], schema = [], type = 'website', image = null }) {
  const url = SITE + path;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">${kw.length ? `\n<meta name="keywords" content="${esc(kw.join(', '))}">` : ''}
<link rel="canonical" href="${url}"><meta name="robots" content="index,follow,max-image-preview:large">
<meta property="og:type" content="${type}"><meta property="og:site_name" content="${BRAND}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${image || SITE + '/og-image.png'}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${image || SITE + '/og-image.png'}">
<meta name="google-site-verification" content="3ewXG5aBPXLl4D3pGwPa8qpDPNNecMub9y9tapAzQB4"><meta name="theme-color" content="#141414"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/site.webmanifest">
<style>${minCss}</style>
${schema.map(ld).join('\n')}
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8593027639241511" crossorigin="anonymous"></script>
</head><body><a class="skip" href="#main">Skip to content</a>`;
}
const NAV = [[catUrl('color'), 'Color'], [catUrl('css'), 'CSS'], [catUrl('image'), 'Image'], [catUrl('gen'), 'Generators'], [catUrl('calc'), 'Calculators'], ['/about/', 'About']];
const header = () => `<header class="site"><div class="wrap nav"><a class="brand" href="/" aria-label="${BRAND} home">${LOGO}<span>TheFast<em>Designs</em></span></a>
<button class="menu-btn" aria-label="Open menu" aria-expanded="false"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
<nav aria-label="Main"><ul>${NAV.map(([h, t]) => `<li><a href="${h}">${t}</a></li>`).join('')}</ul></nav></div></header>`;
const footer = () => `<footer class="site"><div class="wrap"><div class="foot-grid"><div><a class="brand" href="/">${LOGO}<span>TheFast<em>Designs</em></span></a><p>Design tools that run in your browser. Files you open here stay on your device.</p></div>
<div><h2 class="fh">Popular tools</h2><ul>${['color-palette-generator', 'image-compressor', 'qr-code-generator', 'contrast-checker', 'css-gradient-generator', 'image-resizer', 'favicon-generator'].map(s => toolBy[s]).map(t => `<li><a href="/tools/${t.slug}/">${t.name}</a></li>`).join('')}</ul></div>
<div><h2 class="fh">Categories</h2><ul>${CATS.map(c => `<li><a href="${catUrl(c.id)}">${c.name}</a></li>`).join('')}</ul></div>
<div><h2 class="fh">${BRAND}</h2><ul><li><a href="/about/">About</a></li><li><a href="/contact/">Contact</a></li><li><a href="/privacy/">Privacy policy</a></li><li><a href="/terms/">Terms &amp; conditions</a></li><li><a href="/disclaimer/">Disclaimer</a></li><li><a href="/sitemap.xml">Sitemap</a></li></ul></div></div>
<div class="foot-bottom"><span>© ${new Date().getFullYear()} ${BRAND} · All tools are free to use.</span><span><a href="mailto:${EMAIL}">${EMAIL}</a></span></div></div></footer>
<script src="/assets/app.js?v=${V.js}" defer></script>`;

const card = t => `<a class="tool-card" href="/tools/${t.slug}/" data-k="${esc([t.name, t.short, ...t.kw].join(' ').toLowerCase())}"><span class="ic">${ICONS[t.cat]}</span><h3>${t.name}</h3><p>${t.short}</p><span class="go">Use tool →</span></a>`;
const postCard = (a, i = 99, eagerN = 0) => `<a class="post-card" href="/blog/${a.slug}/" data-cat="${a.cat}">${thumb(a.slug, { eager: i < eagerN ? (i === 0 ? 2 : 1) : 0 })}<span class="post-cat">${catName(a.cat)}</span><h3>${esc(a.title)}</h3><p>${esc(a.desc)}</p><span class="post-meta">${a.mins} min read</span></a>`;
const faqHtml = list => list.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('');
const faqLd = list => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: list.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
const crumbLd = items => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + item })) });
const write = (path, html) => { const dir = OUT + path; mkdirSync(dir, { recursive: true }); writeFileSync(dir + 'index.html', html.replace(/\n\s*\n/g, '\n')); };
const sideList = (title, list) => `<div class="side-box"><h2 class="fh2">${title}</h2><ul>${list.map(r => `<li><a href="/tools/${r.slug}/"><span class="ic">${ICONS[r.cat]}</span>${r.name}</a></li>`).join('')}</ul></div>`;

// ---------- tool pages ----------
// Each tool page carries its own long-form guide (merged from the old blog), so no two pages share body text.
const demote = h => h.replace(/<(\/?)h4/g, '<$1h5').replace(/<(\/?)h3/g, '<$1h4').replace(/<(\/?)h2/g, '<$1h3');
for (const t of TOOLS) {
  const path = `/tools/${t.slug}/`, same = TOOLS.filter(x => x.cat === t.cat && x !== t), k = TOOLS.indexOf(t);
  const related = same.slice(k % Math.max(1, same.length - 5), k % Math.max(1, same.length - 5) + 6);
  const art = articleFor[t.slug];
  const schema = [
    { '@context': 'https://schema.org', '@type': 'WebApplication', name: t.name, url: SITE + path, description: t.desc, applicationCategory: 'DesignApplication', operatingSystem: 'Any (web browser)', browserRequirements: 'Requires JavaScript', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, publisher: { '@type': 'Organization', name: BRAND, url: SITE } },
    crumbLd([['Home', '/'], [catName(t.cat), catUrl(t.cat)], [t.name, path]]),
  ];
  let guide = '';
  if (art) {
    const body = demote(art.html), cut = body.indexOf('</p>') + 4;
    guide = `<h2 id="guide">${esc(art.title)}</h2>${body.slice(0, cut)}${pic('blog', art.slug, { cls: 'hero-img' })}${body.slice(cut)}`;
  }
  const toc = art && art.toc.length > 3 ? `<div class="side-box"><h2 class="fh2">On this page</h2><ul class="toc-list">${art.toc.map(h => `<li><a href="#${h.id}">${esc(h.text)}</a></li>`).join('')}</ul></div>` : '';
  write(path, `${head({ title: fullTitle(t.title), desc: t.desc, path, kw: t.kw, schema, image: art ? ogFor(art.slug) : null })}${header()}
<main id="main" class="wrap"><nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <a href="${catUrl(t.cat)}">${catName(t.cat)}</a> › <span>${t.name}</span></nav>
<div class="tool-head"><h1>${t.h1}</h1><p>${t.intro}</p></div>
<section class="tool-box" aria-label="${esc(t.name)}">${t.html.replace(/<h3(\s|>)/g, '<h2 class="ph"$1').replace(/<\/h3>/g, '</h2>')}</section>
<div class="content"><article class="prose">${guide}</article>
<aside class="side">${toc}${sideList(`Other ${catName(t.cat).toLowerCase()}`, related)}</aside></div></main>
${footer()}<script>document.addEventListener('DOMContentLoaded',()=>{${t.pre || ''}(${t.js.toString()})();});</script></body></html>`);
}

// Old blog URLs now live inside the tool pages: the Worker 301-redirects them using this map.
writeFileSync('src/redirects.js', '// Generated by build.mjs: old blog URLs → the tool pages that now hold those guides.\nexport default ' + JSON.stringify(Object.fromEntries([['/blog/', '/'], ...ARTICLES.map(a => [`/blog/${a.slug}/`, `/tools/${a.tool.slug}/#guide`])]), null, 1) + ';\n');

// ---------- category pages ----------
for (const c of CATS) {
  const m = SEO.categories[c.id], path = catUrl(c.id), list = TOOLS.filter(t => t.cat === c.id), guides = ARTICLES.filter(a => a.cat === c.id);
  const schema = [crumbLd([['Home', '/'], [c.name, path]]), { '@context': 'https://schema.org', '@type': 'CollectionPage', name: m.h1, url: SITE + path, description: m.desc, mainEntity: { '@type': 'ItemList', itemListElement: list.map((t, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/tools/${t.slug}/`, name: t.name })) } }];
  write(path, `${head({ title: m.title, desc: m.desc, path, schema })}${header()}
<main id="main" class="wrap"><nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <span>${c.name}</span></nav>
<div class="tool-head"><span class="eyebrow">${list.length} free tools</span><h1>${m.h1}</h1>${m.intro}</div>
<h2 style="font-size:1.35rem;margin:0 0 16px">All ${c.name.toLowerCase()}</h2><div class="tool-grid" style="margin-bottom:56px">${list.map(card).join('')}</div></main>
${footer()}</body></html>`);
}

// ---------- home ----------
const homeDesc = `${TOOLS.length} free design tools that run in your browser: QR codes, color palettes, contrast checker, CSS generators, image resizer and compressor. No sign-up.`;
write('/', `${head({
  title: 'Free Online Design Tools & Generators | TheFastDesigns', desc: homeDesc, path: '/', kw: ['free design tools', 'online design tools', 'color palette generator', 'css generator', 'image tools', 'design calculators'],
  schema: [{ '@context': 'https://schema.org', '@type': 'WebSite', name: BRAND, url: SITE + '/', description: homeDesc }, { '@context': 'https://schema.org', '@type': 'Organization', name: BRAND, url: SITE, logo: SITE + '/assets/logo.svg', email: EMAIL }],
})}${header()}
<main id="main"><section class="hero hero-plain"><div class="wrap">
<h1>Free design tools that run in your browser</h1>
<p class="lead">Color, CSS, image and print tools for the small jobs that come up every day: squeezing a photo under an upload limit, checking whether grey text passes contrast, getting a gradient right. Nothing you open here is uploaded anywhere.</p>
<div class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input type="search" id="toolSearch" placeholder="Search ${TOOLS.length} tools: gradient, compress, QR…" aria-label="Search design tools" autocomplete="off"></div>
</div></section>
<section class="block" id="tools" style="border-top:0;padding-top:8px"><div class="wrap"><p id="noResults" class="note" style="text-align:center;font-size:16px" hidden>Nothing matches that. Try “color”, “image” or “css”.</p>
${CATS.map(c => `<div class="cat-section" id="${c.id}"><div class="cat-title"><span class="ic">${ICONS[c.id]}</span><div><h2><a href="${catUrl(c.id)}">${c.name}</a></h2><p>${c.blurb}</p></div><a class="btn-sm" style="margin-left:auto" href="${catUrl(c.id)}">View all</a></div><div class="tool-grid">${TOOLS.filter(t => t.cat === c.id).map(card).join('')}</div></div>`).join('')}
</div></section>
<section class="block" id="notes"><div class="wrap split"><div class="prose">
<h2>What “runs in your browser” means here</h2>
<p>When you drop a photo into the <a href="/tools/image-compressor/">image compressor</a>, the browser decodes it, draws it onto a canvas element and re-encodes it with its own built-in JPEG or WebP encoder. The file never leaves the tab. That is why there is no upload progress bar, no queue and no file-size cap other than your device’s memory.</p>
<p>It also has side effects worth knowing about. The same image and quality setting can give a slightly different file size in Chrome, Firefox and Safari, because each ships its own encoder. AVIF output is missing for a reason: most browsers can decode AVIF but can’t yet encode it from a canvas. And very large images, like 50-megapixel camera RAW exports, can hit a browser’s canvas size limit, especially on phones.</p>
<h2>Each tool comes with notes</h2>
<p>Below every tool is a written explanation of the thing it works on: how the WCAG contrast formula is calculated, why mixing blue and yellow on screen gives grey instead of green, what a QR code’s error correction level actually costs, where the 72 DPI myth came from. If something there is wrong or out of date, <a href="/contact/">tell us</a> and it gets fixed.</p>
</div><div>${pic('pages', 'home-toolbox', { sizes: '(max-width: 820px) 100vw, 560px', cls: 'hero-img' })}</div></div></section></main>
${footer()}</body></html>`);

// ---------- static pages ----------
const page = (path, title, desc, body, extra = '', more = []) => write(path, `${head({ title, desc, path, schema: [crumbLd([['Home', '/'], [title.split(' –')[0], path]]), ...more] })}${header()}<main id="main" class="wrap" style="max-width:820px;padding-top:48px;padding-bottom:64px"><article class="prose">${body}</article></main>${footer()}${extra}</body></html>`);
const updated = 'November 28, 2026';
page('/about/', 'About TheFastDesigns – How the Tools Are Built', 'How TheFastDesigns tools work, how they are tested, what they deliberately leave out, and how to report a mistake in a tool or its notes.',
  `<h1>About TheFastDesigns</h1>${pic('pages', 'about-studio', { eager: true, cls: 'hero-img' })}
<p>This site started as a folder of single-purpose utilities: a contrast checker, a px-to-rem table, a script to shrink screenshots before attaching them to tickets. Each one was faster than opening a full design app, and none of them needed a server. ${BRAND} is that folder cleaned up and put online.</p>
<h2>How the tools work</h2>
<p>Every tool is a plain HTML page with a small amount of JavaScript. There is no framework, no account system and no backend that receives files. Image tools use the browser’s canvas to decode, edit and re-encode pictures. Color tools use the browser’s own CSS color parser, so a value that works here works in your stylesheet. The QR code generator includes its own encoder written for this site, so it doesn’t call a third-party QR service either.</p>
<h2>How they’re checked</h2>
<p>Before a change goes live, an automated browser opens every page and checks for script errors, broken links and layout overflow on a phone-sized screen. The file tools are run against real files: images are resized, compressed and converted and the output is opened again to confirm it decodes. QR codes are scanned back with an independent decoder, and the EXIF remover is tested on a photo with GPS data to confirm the location is gone afterwards.</p>
<h2>What the tools leave out on purpose</h2>
<ul><li>No AI features. Everything here is deterministic: the same input gives the same output.</li><li>No uploads, so there are no “batch on our servers” or cloud export options.</li><li>No AVIF export, because browsers can’t encode it from a canvas yet.</li><li>No tracking of what you type, paste or open in a tool.</li></ul>
<h2>The written notes</h2>
<p>Each tool page has notes underneath that explain the format or standard involved, with sources such as the WCAG 2.1 specification, the CSS specifications and ISO 216 for paper sizes. If you find an error, a number that has changed or a browser-support note that is out of date, email <a href="mailto:${EMAIL}">${EMAIL}</a>. Corrections are made on the page itself. The notes are written by <a href="/author/sam-arden/">Sam Arden</a>, who also builds the tools.</p>
<h2>Contact</h2><p>Bug reports and tool requests go to the same address: <a href="mailto:${EMAIL}">${EMAIL}</a>. There is also a <a href="/contact/">contact form</a> that opens your email app with the details filled in.</p>`);
page('/contact/', 'Contact TheFastDesigns – Feedback and Tool Requests', 'Contact TheFastDesigns by email for feedback, bug reports, tool suggestions or partnership questions. We read every message.',
  `<span class="eyebrow">Contact</span><h1>Contact us</h1><p>Found a bug, have an idea for a new tool, or want to suggest an improvement to a guide? Email us and we’ll get back to you.</p>
<div class="guide-box" style="margin:24px 0"><span class="post-cat">Email</span><p style="font-size:1.25rem;font-weight:700;margin:8px 0"><a href="mailto:${EMAIL}">${EMAIL}</a></p><p>Best for bug reports, tool requests, corrections and general questions.</p><button type="button" class="btn-alt" data-copy="${EMAIL}">Copy email address</button></div>
<h2>Write your message</h2><p class="note">This form opens your own email app with the message filled in. Nothing is sent through our servers.</p>
<form id="cf" class="tool-box" style="box-shadow:none;padding:20px"><label class="f"><span>Your name</span><input type="text" id="cfN" required autocomplete="name"></label><label class="f"><span>Topic</span><select id="cfT"><option>Bug report</option><option>Tool suggestion</option><option>Feedback</option><option>Content correction</option><option>Other</option></select></label><label class="f"><span>Message</span><textarea id="cfM" class="prose" rows="6" required></textarea></label><button class="btn" type="submit">Open in email app</button></form>
<h2>When reporting a bug</h2><ul><li>Tell us which tool and what you expected to happen.</li><li>Include your browser and device. The <a href="/tools/screen-resolution-checker/">screen resolution checker</a> can copy these details for you.</li><li>If a file caused the problem, describe it (format and size). Please don’t send private images.</li></ul>`,
  `<script>document.getElementById('cf').addEventListener('submit',e=>{e.preventDefault();const n=document.getElementById('cfN').value,t=document.getElementById('cfT').value,m=document.getElementById('cfM').value;location.href='mailto:${EMAIL}?subject='+encodeURIComponent('[${BRAND}] '+t)+'&body='+encodeURIComponent(m+'\\n\\n— '+n)})</script>`);
page('/privacy/', 'Privacy Policy – TheFastDesigns', 'Read the TheFastDesigns privacy policy. Our design tools run entirely in your browser: we do not upload, collect or store your images, files or personal data.',
  `<span class="eyebrow">Privacy</span><h1>Privacy policy</h1><p class="note">Last updated: ${updated}</p><p>This policy explains what information ${BRAND} (${SITE.replace('https://', '')}) handles when you use the website. The short version: our tools run on your device, and we don’t collect personal data through them.</p>
<h2>1. Files and data you use in the tools</h2><p>All tools process images, colors, text and other input locally in your web browser using JavaScript. Files you select, drop or paste are never uploaded to our servers or sent to any third party. When you close or reload the page, that data is gone. Files you download are created by your browser on your device.</p>
<h2>2. Information we do not collect</h2><p>We do not require an account, and we do not ask for or collect names, email addresses, phone numbers, payment details or similar personal information through the tools. We do not use social media pixels.</p>
<h2>3. Advertising</h2><p>We use Google AdSense to show ads. Google and its partners use cookies to serve ads based on your previous visits to this and other websites. Google’s use of advertising cookies lets it and its partners serve ads to you based on those visits. You can opt out of personalised advertising in <a href="https://adssettings.google.com" rel="noopener" target="_blank">Google Ads Settings</a>, or opt out of some third-party vendors’ cookies at <a href="https://www.aboutads.info/choices/" rel="noopener" target="_blank">aboutads.info</a>. Google explains how it uses data from sites that show its ads at <a href="https://policies.google.com/technologies/partner-sites" rel="noopener" target="_blank">policies.google.com/technologies/partner-sites</a>. Ads never receive the files or text you use in the tools, because those stay on your device.</p>
<h2>4. Server logs</h2><p>Like every website, our pages are delivered by a hosting provider (Cloudflare). To deliver pages securely and protect against abuse, the provider may automatically process technical data such as IP address, browser type, requested page and time of the request. This data is handled under Cloudflare’s own privacy policy, and we do not use it to identify individual visitors.</p>
<h2>5. Cookies and local storage</h2><p>Apart from the advertising cookies described above, the website does not set cookies for tracking. The tools don’t store your work in your browser. Your hosting provider may set strictly necessary security cookies.</p>
<h2>6. Emails you send us</h2><p>If you email us at <a href="mailto:${EMAIL}">${EMAIL}</a>, we receive your email address and the content of your message. We use it only to reply to you and to improve the website, we don’t add you to any mailing list, and we delete correspondence when it’s no longer needed. You can ask us to delete your messages at any time.</p>
<h2>7. External links</h2><p>Some pages link to other websites (for example a map link in the EXIF viewer, which you choose to open). Those sites have their own privacy policies, which we don’t control.</p>
<h2>8. Children</h2><p>The website is a general design resource and does not knowingly collect any information from children.</p>
<h2>9. Your rights</h2><p>Because we don’t collect personal data through the tools, there is normally nothing to access, correct or delete. If you have emailed us, you can request a copy or deletion of that correspondence by writing to <a href="mailto:${EMAIL}">${EMAIL}</a>.</p>
<h2>10. Changes to this policy</h2><p>If we change how the website handles information, we’ll update this page and the “last updated” date above.</p>
<h2>11. Contact</h2><p>Questions about this policy: <a href="mailto:${EMAIL}">${EMAIL}</a>.</p>`);
page('/terms/', 'Terms and Conditions – TheFastDesigns', 'Terms and conditions for using TheFastDesigns free design tools and guides, including acceptable use, ownership of your output and liability.',
  `<span class="eyebrow">Terms</span><h1>Terms and conditions</h1><p class="note">Last updated: ${updated}</p><p>By using ${BRAND} (${SITE.replace('https://', '')}), you agree to these terms. If you don’t agree, please don’t use the website.</p>
<h2>1. The service</h2><p>${BRAND} provides free, browser-based design tools and the written notes that accompany them. The tools run on your device; we don’t host, store or review the files you process.</p>
<h2>2. Your content and output</h2><p>You keep all rights to the files and data you use with the tools. Everything you create with the tools (for example images, CSS code, palettes, QR codes and SVG files) belongs to you, and you may use it for personal and commercial purposes without attribution.</p>
<h2>3. Acceptable use</h2><p>You agree to use the tools lawfully. You are responsible for having the right to use any images or content you process, and for how you use the results. Don’t attempt to disrupt, overload or attack the website or its hosting infrastructure, or to copy and republish the website’s tools or articles as your own.</p>
<h2>4. Our content</h2><p>The website design, code, logo, tool interfaces and written content are owned by ${BRAND}. You may quote short excerpts of our written content with a link to the source. Republishing whole pages or copying the site requires written permission.</p>
<h2>5. No warranty</h2><p>The tools and articles are provided “as is” and “as available”, free of charge. We work hard to make them accurate, but we don’t guarantee that results are error-free or suitable for a specific purpose. Always check critical output, such as print dimensions, color values for print production, accessibility results or QR codes, before relying on it. Articles are general information, not professional advice.</p>
<h2>6. Limitation of liability</h2><p>To the extent permitted by law, ${BRAND} is not liable for any indirect, incidental or consequential damages, or for loss of data, profits or business, arising from your use of the website. Because files are processed on your device, keep your own backups of original files.</p>
<h2>7. Third-party links</h2><p>Pages may link to other websites for reference. We aren’t responsible for their content or practices.</p>
<h2>8. Changes</h2><p>We may add, change or remove tools and update these terms. The current version is always published on this page with its “last updated” date.</p>
<h2>9. Contact</h2><p>Questions about these terms: <a href="mailto:${EMAIL}">${EMAIL}</a>.</p>`);
const AUTHOR = { name: 'Sam Arden', slug: 'sam-arden' };
page(`/author/${AUTHOR.slug}/`, `${AUTHOR.name} – Writer of the TheFastDesigns Tool Notes`, `${AUTHOR.name} builds the tools on TheFastDesigns and writes the notes under them: how color formats, image compression, CSS layout and print sizes actually work.`,
  `<h1>${AUTHOR.name}</h1>
<p class="lead">I build the tools on this site and write the notes underneath them.</p>
<p>My work sits in the gap between design and front-end code: the part where a color in a Figma file has to become a CSS value, a photo has to fit under an upload limit, and a layout that looked fine at 1440px has to survive a 360px phone. Most of the tools here started as scripts I wrote for myself because opening a full design app for a thirty-second job felt silly.</p>
<h2>What I write about</h2>
<p>The notes under each tool are the explanations I wish I’d had earlier: why mixing blue and yellow on a screen gives grey, how the WCAG contrast formula is calculated, why a 72 DPI setting changes nothing on the web, what a QR code’s error correction actually costs in size. Where I can, I test things rather than repeat them. The image compressor and resizer pages include real file sizes from photos run through the browser encoders the tools use, and the QR page lists the code sizes the generator produced for real links.</p>
<h2>How I work</h2>
<ul><li>I check numbers against the primary source: the WCAG and CSS specifications, ISO 216 for paper, the QR code standard’s capacity tables.</li><li>If a browser behaves differently from the spec, I say so and name the browser.</li><li>I don’t add a feature to a tool unless it can run entirely in your browser.</li><li>When I get something wrong, I fix it on the page rather than adding a correction elsewhere.</li></ul>
<h2>Outside the screen</h2>
<p>I like printed matter: old railway timetables, seed packets, anything with a tight grid and too little space. It’s where my soft spot for type scales and baseline grids comes from, and why the print calculators on this site exist at all.</p>
<h2>Get in touch</h2>
<p>Corrections, questions and tool ideas are welcome at <a href="mailto:${EMAIL}">${EMAIL}</a>. You can also read more <a href="/about/">about the site</a>.</p>`, '', [{ '@context': 'https://schema.org', '@type': 'ProfilePage', url: `${SITE}/author/${AUTHOR.slug}/`, mainEntity: { '@type': 'Person', name: AUTHOR.name, url: `${SITE}/author/${AUTHOR.slug}/`, description: 'Builds the tools on TheFastDesigns and writes the notes under them.', worksFor: { '@type': 'Organization', name: BRAND, url: SITE } } }]);
page('/disclaimer/', 'Disclaimer – TheFastDesigns', 'The TheFastDesigns disclaimer: how accurate the tools and notes are, what they are not a substitute for, advertising, external links and trademarks.',
  `<span class="eyebrow">Disclaimer</span><h1>Disclaimer</h1><p class="note">Last updated: ${updated}</p>
<p>The tools and written notes on ${BRAND} (${SITE.replace('https://', '')}) are provided for general information and everyday design work. Please read this page before relying on them for anything important.</p>
<h2>Accuracy of results</h2><p>The tools calculate results in your browser using published formulas and the browser’s own encoders. Some results are approximations by nature. CMYK values from the color converter are a mathematical estimate that does not account for paper, ink or a printer’s color profile. File sizes from the image tools vary between browsers, because Chrome, Firefox and Safari ship different encoders. Print sizes assume the DPI you enter. Check anything that will be printed, published or handed to a client before you commit to it.</p>
<h2>Not professional advice</h2><p>The notes explain standards such as WCAG contrast requirements, but they are not legal advice about accessibility compliance, and they are not a replacement for a professional audit, a print proof from your printer, or advice from a qualified expert where one is needed.</p>
<h2>Files and data</h2><p>Files you open in the tools are processed on your device and are not uploaded. Edited files download as new copies, but keep your original somewhere safe in case you save over it by mistake.</p>
<h2>Advertising</h2><p>The site shows ads served by Google AdSense, which helps keep the tools free. Ads are selected by Google, not by us, and showing an ad is not an endorsement of the product or company behind it. See the <a href="/privacy/">privacy policy</a> for how advertising cookies work.</p>
<h2>External links</h2><p>Notes sometimes link to specifications, browser documentation and other websites. We don’t control those sites and aren’t responsible for their content or availability.</p>
<h2>Trademarks</h2><p>Product and company names mentioned on the site, such as Instagram, YouTube, Figma, Photoshop, Chrome and Safari, are trademarks of their respective owners. ${BRAND} is not affiliated with or endorsed by any of them.</p>
<h2>Contact</h2><p>If you spot an error, email <a href="mailto:${EMAIL}">${EMAIL}</a> and it will be corrected.</p>`);
writeFileSync(`${OUT}/404.html`, `${head({ title: 'Page Not Found – TheFastDesigns', desc: 'The page you are looking for could not be found. Browse our free online design tools instead.', path: '/404' }).replace('index,follow', 'noindex')}${header()}<main id="main" class="wrap" style="text-align:center;padding:90px 20px"><span class="eyebrow">404</span><h1>Page not found</h1><p class="muted">The page you’re looking for doesn’t exist or has moved.</p><p><a class="btn" href="/">Go to all design tools</a></p></main>${footer()}</body></html>`);

// ---------- seo files ----------
const today = new Date().toISOString().slice(0, 10);
const urls = [...validPaths];
const newest = ds => ds.filter(Boolean).sort().pop() || today;
const lastmod = u => { if (u.startsWith('/tools/')) { const t = toolBy[u.split('/')[2]]; const a = articleFor[t.slug]; return newest([gitDate(SRC[t.slug]), gitDate('src/seo.mjs'), gitDate('build.mjs'), a && gitDate(a.file)]); }
  const a = ARTICLES.find(x => u === `/blog/${x.slug}/`); if (a) return newest([gitDate(a.file), gitDate('src/seo.mjs')]);
  return newest([gitDate('build.mjs'), gitDate('src/seo.mjs')]); };
writeFileSync(`${OUT}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${SITE}${u}</loc><lastmod>${lastmod(u)}</lastmod><priority>${u === '/' ? '1.0' : u.startsWith('/tools/') ? '0.8' : '0.4'}</priority></url>`).join('\n')}\n</urlset>\n`);
writeFileSync(`${OUT}/ads.txt`, 'google.com, pub-5208810213442520, DIRECT, f08c47fec0942fa0\ngoogle.com, pub-8593027639241511, DIRECT, f08c47fec0942fa0\n');
writeFileSync(`${OUT}/robots.txt`, `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
writeFileSync(`${OUT}/site.webmanifest`, JSON.stringify({ name: BRAND, short_name: BRAND, start_url: '/', display: 'standalone', background_color: '#FAF7F2', theme_color: '#141414', icons: [{ src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' }, { src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }] }, null, 2));
writeFileSync(`${OUT}/_headers`, `/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n\n/images/*\n  Cache-Control: public, max-age=31536000, immutable\n\n/*\n  Strict-Transport-Security: max-age=31536000; includeSubDomains\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: SAMEORIGIN\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n`);

const totalWords = ARTICLES.reduce((s, a) => s + a.words, 0);
console.log(`Built ${TOOLS.length} tools, ${ARTICLES.length} articles (${totalWords} words) → ${urls.length} pages in ./${OUT}`);
