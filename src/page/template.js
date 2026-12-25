// The page as HTML. The whole story stands in here as plain text, for search engines and for readers without JavaScript.
const SITE = 'https://digialpha-agency-labs.github.io/git-heist/';
const COMPANY = { '@type': 'Organization', name: 'Digi Alpha (دیجی آلفا)', url: 'https://digialpha.agency' };
const POLICY = "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; font-src data:; img-src data:";

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = (text) => String(text).replace(/[&<>"]/g, (character) => ENTITIES[character]);
const safeJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c');     // no text can close its script tag

export function page({ words: w, data, file = 'index.html', otherGame, css, js, room, font }) {
  const name = file === 'index.html' ? '' : file;
  const url = `${SITE}${w.lang === 'fa' ? 'fa/' : ''}${name}`;
  const playable = data.chapters.find(({ kind }) => kind === 'robbery') ?? data.chapters.findLast(({ kind }) => kind === 'quiet') ?? data.chapters[0];
  const structured = {
    '@context': 'https://schema.org', '@type': 'SoftwareSourceCode', name: 'Git Heist', description: w.description, inLanguage: w.lang, url,
    programmingLanguage: 'JavaScript', author: { '@type': 'Person', name: w.lang === 'fa' ? 'علی حبیب‌اللهی' : 'Ali Habibolahi', worksFor: COMPANY }, publisher: COMPANY,
  };
  const face = font ? `@font-face { font-family: Vazirmatn; font-weight: 100 900; font-display: block; src: url(data:font/woff2;base64,${font}) format("woff2"); }\n` : '';
  return `<!doctype html>
<html lang="${w.lang}" dir="${w.dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
<title>${esc(w.title)}</title>
<meta name="description" content="${esc(w.description)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(w.title)}">
<meta property="og:description" content="${esc(w.description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}docs/share.png">
<meta property="og:image:width" content="1280">
<meta property="og:image:height" content="640">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="en" href="${SITE}${name}">
<link rel="alternate" hreflang="fa" href="${SITE}fa/${name}">
<style>
${face}${css}</style>
<script type="application/ld+json">${safeJson(structured)}</script>
</head>
<body>
<header>
  <p class="brand" dir="ltr">Git Heist</p>
  <a class="language" href="${w.other.href}${name || 'index.html'}" lang="${w.other.lang}" hreflang="${w.other.lang}">${esc(w.other.name)}</a>
</header>
<main>
  <div class="opening">
    <div class="cover">
      <h1>${esc(w.headline)}</h1>
      <p class="lead">${esc(w.lead)}</p>
      ${data.script || w.fairness ? `<p class="script">${esc(data.script ? w.script : w.fairness)}</p>` : ''}
      <p class="ways"><a href="#own">${esc(w.own.title)}</a>${otherGame ? ` <a href="${otherGame}">${esc(data.script ? w.toGame : w.toScript)}</a>` : ''}</p>
    </div>
    <article id="stage" class="stage"></article>
    <nav class="log" aria-label="${esc(w.logLabel)}">
      <ol>${data.chapters.map((chapter, index) => logRow(chapter, data.chapters[index - 1], w)).join('')}</ol>
      <p class="caption">${esc(w.threadLabel)}</p>
    </nav>
  </div>
  <section id="own" class="own"></section>
  <section class="judge">
    <h2>${esc(w.judge.title)}</h2>
    ${w.judge.text.map((each) => `<p>${esc(each)}</p>`).join('\n    ')}
  </section>
  <section class="terminal">
    <h2>${esc(w.terminal.title)}</h2>
    <p>${esc(w.terminal.text)}</p>
    <pre dir="ltr"><code>git log --reverse
git checkout ${playable.tag}
node replay.js</code></pre>
    <p class="limits">${esc(w.terminal.limits)}</p>
  </section>
</main>
<footer>${esc(w.made[0])} <a href="https://digialpha.agency">${esc(w.made[1])}</a>${esc(w.made[2])} <a href="${w.fits.href}">${esc(w.fits.text)}</a></footer>
<script type="text/plain" id="room">${room.replace(/<\//g, '<\\/')}</script>
<script type="application/json" id="data">${safeJson(data)}</script>
<script>
${js.replace(/<\/script/g, '<\\/script')}
</script>
</body>
</html>
`;
}

// One commit in the log. The thread beside it is the money in the vault: straight when all is there, to the side when it is gone.
function logRow({ tag, kind, author, time, title, stolen, vaultGone }, before, w) {
  const side = (gone) => 82 - Math.min(1, gone / 1200000) * 120;
  const [from, to] = [side(before?.vaultGone ?? 0), side(vaultGone)].map((x) => Math.max(8, x));
  const amount = stolen > 0 ? `<b class="loss">−${esc(w.money(stolen))}</b>` : kind === 'quiet' ? `<b class="calm">${esc(w.stamp.nothing)}</b>` : kind === 'refused' ? `<b class="refusal">${esc(w.refused)}</b>` : '';
  return `<li><a href="#${tag}" class="${kind}"><svg viewBox="0 0 90 100" preserveAspectRatio="none" aria-hidden="true">`
    + `<path d="M${from} 0 C${from} 30 ${to} 15 ${to} 50 L${to} 100" vector-effect="non-scaling-stroke"/></svg><i style="--at:${to / 90}"></i>`
    + `<span><small>${esc(w.time(time))} · ${esc(w.authors[author])}</small>${esc(title)}</span>${amount}</a></li>`;
}
