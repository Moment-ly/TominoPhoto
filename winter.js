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
    '.wcap{position:absolute;pointer-events:none;z-index:6;height:30px;' +
    'filter:drop-shadow(0 2px 2px rgba(47,93,98,.22));animation:wcapIn 1.1s cubic-bezier(.2,.8,.2,1) both}' +
    '.wcap svg{display:block;width:100%;height:100%;overflow:visible}' +
    '@keyframes wcapIn{from{opacity:0;transform:translateY(-10px) scaleY(.4);transform-origin:50% 100%}to{opacity:1;transform:none}}' +
    '#snowfall{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:90}' +
    '@media (prefers-reduced-motion: reduce){.wcap{animation:none}}';
  document.head.appendChild(css);

  /* ---------- Sníh na horních hranách skleněných prvků ---------- */
  var SEL = ['#nav', 'nav', '.svc-card', '.pkg-card', '.rev-card', '.proc-step',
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

  function pathFor(w, rand) {
    var d = 'M0,20 ';
    var x = 0, seg;
    while (x < w) {
      seg = 30 + rand() * 34;
      if (x + seg > w) seg = w - x;
      var peak = 2 + rand() * 7;
      var val = 14 + rand() * 4;
      d += 'Q' + (x + seg / 2).toFixed(1) + ',' + (peak - 4).toFixed(1) + ' ' + (x + seg).toFixed(1) + ',' + val.toFixed(1) + ' ';
      x += seg;
    }
    d += 'L' + w.toFixed(1) + ',20 ';
    x = w;
    while (x > 0) {
      seg = 14 + rand() * 18;
      if (x - seg < 0) seg = x;
      var depth = 3 + rand() * 7;
      d += 'Q' + (x - seg / 2).toFixed(1) + ',' + (20 + depth * 2).toFixed(1) + ' ' + (x - seg).toFixed(1) + ',20 ';
      x -= seg;
    }
    return d + 'Z';
  }

  var gid = 0;
  function build(el, i) {
    var cs = getComputedStyle(el);
    var r = parseFloat(cs.borderTopLeftRadius) || 0;
    var w0 = el.offsetWidth;
    if (!w0) return;
    var inset = Math.min(r * 0.5, w0 * 0.28) + 2;
    var w = Math.max(30, w0 - inset * 2);
    var clipped = cs.overflow !== 'visible' || el.matches('.rev-card');
    var host = el;
    var left = inset, top = clipped ? -1 : -16;
    if (el.matches('.hero-frame')) { host = el.parentElement; left = el.offsetLeft + inset; top = el.offsetTop - 16; clipped = false; }
    if (host !== el) { /* host už je pozicovaný (hero-tilt) */ }
    else if (cs.position === 'static') el.style.position = 'relative';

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
      '<svg viewBox="0 0 ' + w.toFixed(1) + ' 30" preserveAspectRatio="none">' +
      '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#f4f9fc"/><stop offset="1" stop-color="#cfe1ea"/></linearGradient></defs>' +
      '<path d="' + pathFor(w, rng(i * 7919 + 13)) + '" fill="url(#' + id + ')" stroke="rgba(110,160,180,.55)" stroke-width="1"/></svg>';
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
