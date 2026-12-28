/* 麻雀观影护照 service worker：页面和 data/ 排片数据走“网络优先”（保证排片总是最新），海报、图标等静态资源走“缓存优先”，离线时也能打开上次看过的内容。 */
const CACHE = "sk-v383";
/* 部署时 tools/build-assets.js 把这里换成网站脚本与样式的内容哈希：代码一更新 sw.js 就跟着变，已装到桌面的 App 下次切回前台会装上新 service worker 并自动刷新（js/install.js 的 controllerchange），不会一直跑旧代码。缓存名 CACHE 不变，海报等缓存不会被清掉。 */
const BUILD = "dev";
/* 页面与排片数据等网络的最长时间（毫秒）：超过就先用上次缓存（见 fetch 里的 isPage 分支）。页面 2 秒，data/ 下的 JSON 1.5 秒。 */
const SLOW_NAV_MS = 2000, SLOW_DATA_MS = 1500;
const CORE = ["./", "./index.html", "./app.css", "./app.js","./manifest.webmanifest", "./fonts/display-serif.woff2?v=50c631a5f7", "./fonts/mono-num.woff2?v=a4854214e4", "./fonts/mono-num-bold.woff2?v=4ef19ff545", "./vendor/qrcode.js", "./shared/recap.js?v=20261215pw","./shared/share-poster.js","./shared/taste-report.js","./shared/taste-portrait.js?v=4","./shared/psync.js?v=20261228at", "./shared/plan-archive.js?v=2", "./shared/archive-poster.js?v=1", "./shared/annual-vote.js?v=2", "./shared/annual-poster.js?v=2", "./shared/notes-crypto.js?v=1", "./shared/ecosystem.js?v=1", "./shared/taste.js?v=2", "./shared/taste-client.js?v=2", "./shared/library.js?v=20261228stage", "./shared/recommend.js?v=2","./shared/people.js?v=5", "./shared/moods.js?v=1", "./shared/premiere.js", "./shared/aspect-ratio.js?v=2", "./shared/screenings.js?v=2", "./shared/tz.js?v=3", "./shared/planner.js?v=3", "./shared/growth.js?v=20261125", "./shared/overlap.js?v=2", "./shared/venue-board.js?v=1", "./shared/curl.js", "./shared/profile-backup.js?v=20261228at", "./shared/ticket-sketch.js?v=21", "./shared/tickets.js?v=20261227", "./shared/ticket-albums.js?v=1", "./shared/festival-print.js?v=1", "./shared/ticket-ocr.js?v=2", "./styles/tickets.css?v=35", "./styles/annual-top10.css?v=4", "./styles/companion.css?v=20261126ai3", "./brand/passport-aperture.svg", "./data/catalog.json", "./icons/icon-192.png?v=5", "./icons/apple-touch-icon.png?v=5", "./brand/sparrow-movies-sq.png", "./brand/sparrow-tribe-sq.png", "./brand/sparrow-movies-sq-dark.png", "./brand/sparrow-tribe-sq-dark.png"];

self.addEventListener("install", e => {
  /* 逐个缓存，个别文件缺失（如本地预览没有部署生成的 app.js）不影响其余文件 */
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(CORE.map(url => c.add(new Request(url, {cache:"reload"})).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => caches.open(CACHE)).then(c => c.delete(new Request("./vendor/liquid-glass/lg.js"))).catch(() => {}) /* 旧版不带 ?v 缓存下来的玻璃包，已不会再用到 */
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // 地图代理的就绪探测和鉴权请求不得进入应用离线缓存。
  if (url.pathname.startsWith('/_AMapService/')) return;
  /* app.css / app.js：部署后带内容哈希 ?v=…（缓存优先，离线时退回任意已缓存的版本）；不带 ?v（本地预览）时和页面一样走网络优先。 */
  const isApp = /\/app\.(?:css|js)$/.test(url.pathname) || /\/js\/[\w-]+\.js$/.test(url.pathname) || /\/vendor\/liquid-glass\/lg\.js$/.test(url.pathname); /* 液态玻璃包同理：部署后带 ?v 缓存优先，不带时网络优先（以前按静态资源永远用第一次下载的旧包） */ /* js/*.js 只在本地预览时逐个加载，按页面处理（网络优先） */
  if (isApp && url.searchParams.has("v")) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, {ignoreSearch:true}).then(r => r || Response.error()))));
    return;
  }
  const isPage = isApp || req.mode === "navigate" || url.pathname.endsWith("/") || url.pathname.endsWith(".html") || (url.pathname.includes("/data/") && url.pathname.endsWith(".json"));
  if (isPage) {
    const net = fetch(req, {cache:"no-cache"}).then(res => { if (res.type === "opaqueredirect") return res; /* 换域名后旧网址整站 301：把跳转交给浏览器，不要退回缓存里的旧页面 */ if (!res.ok) throw new Error("Page unavailable"); const copy = res.clone(); return caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}).then(() => res); });
    const offline = () => caches.match(req, {ignoreSearch:true}).then(r => r || (req.mode === "navigate" ? caches.match("./index.html") : Response.error()));
    /* 网络慢时不干等（2026-11-30）：页面和 data/ 排片数据仍是网络优先，但超过 SLOW_NAV_MS / SLOW_DATA_MS 还没回来、且有上次缓存时，先用缓存把页面画出来；
       网络请求继续在后台完成并更新缓存，页面几秒后核对版本（router.js），有新排片会自动更新。 */
    const slow = isApp ? 0 : (req.mode === "navigate" || !url.pathname.includes("/data/")) ? SLOW_NAV_MS : SLOW_DATA_MS;
    if (!slow) { e.respondWith(net.catch(offline)); return; }
    e.respondWith(new Promise(resolve => {
      let done = false;
      const finish = r => { if (!done) { done = true; resolve(r); } };
      const t = setTimeout(() => { caches.match(req, {ignoreSearch:true}).then(hit => { if (hit) finish(hit); }); }, slow);
      net.then(res => { clearTimeout(t); finish(res); }, () => { clearTimeout(t); if (!done) offline().then(finish); });
    }));
    e.waitUntil(net.catch(() => {}));
    return;
  }
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }))
  );
});
