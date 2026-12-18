/* Zimní vrstva pro tominophoto.cz – sníh na skleněných kartách + jemné sněžení.
   Zapíná se automaticky od listopadu do března. Ruční přepnutí: ?winter=1 / ?winter=0 */
(function () {
  var q = new URLSearchParams(location.search);
  var on = [10, 11, 0, 1, 2].indexOf(new Date().getMonth()) !== -1;
  if (q.get('winter') === '1') on = true;
  if (q.get('winter') === '0') on = false;
  if (!on) return;

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- CSS ---------- */
  var css = document.createElement('style');
  css.textContent =
    '.wcap{position:absolute;pointer-events:none;z-index:6;height:26px;' +
    'filter:drop-shadow(0 0 .7px rgba(60,100,120,.5)) drop-shadow(0 1.5px 1.5px rgba(40,80,95,.28));animation:wcapIn 1.1s cubic-bezier(.2,.8,.2,1) both}' +
    '.wcap svg{display:block;width:100%;height:100%;overflow:visible}' +
    '@keyframes wcapIn{from{opacity:0;transform:translateY(-10px) scaleY(.4);transform-origin:50% 100%}to{opacity:1;transform:none}}' +
    '#snowfall{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:90}' +
    '.rev-scroll-wrap{padding-top:22px;margin-top:-22px}' +
    '@media(min-width:769px){nav,nav.scrolled{top:28px!important}}@media(max-width:768px){nav,nav.scrolled{top:22px!important}}' +
    '.svc-card{overflow:visible}.svc-card::before{left:24px}.svc-card:hover::before{width:calc(100% - 48px)}' +
    '@media (prefers-reduced-motion: reduce){.wcap{animation:none}}';
  document.head.appendChild(css);

  /* ---------- Sníh na horních hranách skleněných prvků ---------- */
  var SEL = ['#nav', 'nav', '.svc-card', '.pkg-card:not(.best)', '.pkg-badge', '.rev-card', '.proc-step',
             '.float-badge', '.glass-frame', '.hero-dock', '.pkg-note', '.hero-frame'];
  var targets = [];
  var seen = new Set();
  SEL.forEach(function (s) {
    document.querySelectorAll(s).forEach(function (el) {
      if (!seen.has(el)) { seen.add(el); targets.push(el); }
    });
  });

  function rng(seed) {            // stabilní náhoda, ať se čepice při resize nemění
    var t = seed >>> 0;
    return function () {
      t += 0x6D2B79F5;
      var r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  // hladká křivka přes body (Catmull-Rom -> bezier)
  function smooth(pts) {
    var d = 'M' + pts[0][0].toFixed(1) + ',' + pts[0][1].toFixed(1);
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      d += ' C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ',' + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) +
           ' ' + (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ',' + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) +
           ' ' + p2[0].toFixed(1) + ',' + p2[1].toFixed(1);
    }
    return d;
  }

  var BASE = 19, VH = 26;   // spodní hrana sněhu (leží na hraně skla) a výška plátna
  function pathFor(w, T, rand) {
    // měkká „závěj“: tlustší uprostřed, na koncích se zužuje do ztracena
    var ph1 = rand() * 6.28, ph2 = rand() * 6.28, ph3 = rand() * 6.28;
    var f1 = 2 + rand() * 2, f2 = 5 + rand() * 3, f3 = 11 + rand() * 4;
    var clumps = [];
    for (var c = 0; c < Math.max(2, Math.round(w / 220)); c++) clumps.push([rand() * w, 22 + rand() * 40, 0.25 + rand() * 0.5]);
    var step = Math.max(8, Math.min(14, w / 24)), n = Math.max(6, Math.round(w / step));
    var top = [], bot = [];
    for (var i = 0; i <= n; i++) {
      var x = w * i / n, u = i / n;
      var env = Math.pow(Math.sin(Math.PI * u), 0.55);
      var nz = 0.55 + 0.22 * Math.sin(u * f1 * 6.28 + ph1) + 0.14 * Math.sin(u * f2 * 6.28 + ph2) + 0.06 * Math.sin(u * f3 * 6.28 + ph3);
      for (var k = 0; k < clumps.length; k++) {
        var dx = (x - clumps[k][0]) / clumps[k][1];
        nz += clumps[k][2] * Math.exp(-dx * dx);
      }
      var h = env * T * Math.max(0.35, nz);
      top.push([x, BASE - h]);
      var lip = env * (0.4 + 0.9 * (0.5 + 0.5 * Math.sin(u * 17 + ph3)));   // jemný převis přes hranu
      bot.push([x, BASE + lip]);
    }
    bot.reverse();
    return smooth(top) + ' L' + bot[0][0].toFixed(1) + ',' + bot[0][1].toFixed(1) + ' ' + smooth(bot).replace(/^M[^C]*/, '') + ' Z';
  }

  var gid = 0;
  function build(el, i) {
    var cs = getComputedStyle(el);
    var r = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, el.offsetHeight / 2);
    var w0 = el.offsetWidth;
    if (!w0) return;
    var inset = Math.min(r * 0.45, w0 * 0.22) + 3;
    var w = Math.max(30, w0 - inset * 2);
    var T = Math.max(7, Math.min(17, w * 0.055));
    if (cs.position === 'fixed') T = Math.min(T, 12, Math.max(4, (parseFloat(cs.top) || 0) - 1));          // tloušťka sněhu podle šířky prvku
    var clipped = cs.overflow !== 'visible';
    var host = el, left = inset, top = -(BASE - 2);
    if (clipped) {                       // prvek ořezává obsah -> sníh patří na rodiče
      host = el.parentElement;
      if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
      left = el.offsetLeft + inset; top = el.offsetTop - (BASE - 2);
    } else if (cs.position === 'static') el.style.position = 'relative';

    var cap = el._wcap;
    if (!cap) {
      cap = document.createElement('div');
      cap.className = 'wcap';
      cap.setAttribute('aria-hidden', 'true');
      el._wcap = cap;
      host.appendChild(cap);
      cap.style.animationDelay = (0.15 + (i % 8) * 0.09) + 's';
    }
    var id = 'wg' + (++gid);
    cap.style.left = left + 'px';
    cap.style.top = top + 'px';
    cap.style.width = w + 'px';
    cap.innerHTML =
      '<svg viewBox="0 0 ' + w.toFixed(1) + ' ' + VH + '" preserveAspectRatio="none">' +
      '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#f8fbfd"/><stop offset="1" stop-color="#dfeaf1"/></linearGradient></defs>' +
      '<path d="' + pathFor(w, T, rng(i * 7919 + 13)) + '" fill="url(#' + id + ')"/></svg>';
  }

  function buildAll() { targets.forEach(build); }

  /* ---------- Sněžení ---------- */
  function startSnow() {
    var cv = document.createElement('canvas');
    cv.id = 'snowfall';
    cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv);
    var ctx = cv.getContext('2d');
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var W = 0, H = 0;

    function size() {
      W = innerWidth; H = innerHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    size();
    addEventListener('resize', size);

    // předrenderované sprity (světlý střed, chladný okraj – aby byly vidět i na světlém pozadí)
    function sprite(r, blur) {
      var s = document.createElement('canvas');
      var pad = 4 + blur;
      s.width = s.height = (r + pad) * 2;
      var c = s.getContext('2d');
      c.translate(s.width / 2, s.height / 2);
      if (blur) c.filter = 'blur(' + blur + 'px)';
      var g = c.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.7, 'rgba(255,255,255,.95)');
      g.addColorStop(1, 'rgba(140,185,205,.55)');
      c.fillStyle = g;
      c.beginPath(); c.arc(0, 0, r, 0, 6.2832); c.fill();
      return s;
    }
    var sprites = [sprite(1.6, 0), sprite(2.6, 0), sprite(3.6, 0.4), sprite(6, 2.2)];

    var N = W < 700 ? 34 : 70;
    var flakes = [];
    for (var i = 0; i < N; i++) {
      var k = Math.random();
      var si = k < 0.45 ? 0 : k < 0.78 ? 1 : k < 0.94 ? 2 : 3;
      flakes.push({
        x: Math.random() * W, y: Math.random() * H, s: si,
        v: 0.35 + si * 0.28 + Math.random() * 0.4,
        ph: Math.random() * 6.28, sw: 0.4 + Math.random() * 0.9,
        a: si === 3 ? 0.55 : 0.75 + Math.random() * 0.25
      });
    }

    var last = performance.now(), running = true;
    document.addEventListener('visibilitychange', function () {
      running = !document.hidden;
      if (running) { last = performance.now(); requestAnimationFrame(tick); }
    });

    function tick(t) {
      if (!running) return;
      var dt = Math.min(48, t - last) / 16.67; last = t;
      ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.y += f.v * dt;
        f.ph += 0.012 * dt;
        f.x += Math.sin(f.ph) * f.sw * dt * 0.6 + 0.12 * dt;
        if (f.y > H + 12) { f.y = -12; f.x = Math.random() * W; }
        if (f.x > W + 12) f.x = -12;
        var sp = sprites[f.s];
        ctx.globalAlpha = f.a;
        ctx.drawImage(sp, f.x - sp.width / 2, f.y - sp.height / 2);
      }
      ctx.globalAlpha = 1;
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function init() {
    buildAll();
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () { buildAll(); });
      targets.forEach(function (el) { ro.observe(el); });
    } else addEventListener('resize', buildAll);
    if (!reduce) startSnow();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  addEventListener('load', buildAll);
})();
