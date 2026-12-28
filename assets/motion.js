/* ==========================================================================
   Xperience Aligned: motion.js
   The ONLY file that animates. Sections declare intent with data- attributes:
     data-reveal="align|rise|fade|clip"   element fades + rises into place (straight, never rotated)
     data-split="words|lines" [data-split-on="ready"]   headline word/line reveal
     data-stagger                           children rise + align in sequence
     data-draw="once|scrub" (on SVG paths with pathLength=1)   line draws itself
     data-icon-draw [data-icon-redraw]      Tabler icon strokes draw on enter (CSS)
     data-parallax="0.2"                    scroll parallax (desktop, not low-power)
     data-magnetic                          pulls toward cursor (fine pointer)
     data-tilt                              hover glow follows the pointer (no rotation)
     data-marquee [data-speed="40"]         infinite track (needs 2 copies of content)
     data-count-up="425" [data-suffix="+"]  number counts up once
     data-webgl="spine-hero|spine-finder"   lazy Three.js scene (assets/spine3d.js)
   Global: Lenis, preloader, page curtain, cursor, header states, spine progress,
   back-to-top, mobile bar, ambient pause off-screen, theme-editor re-init.
   Reduced motion: nothing moves, everything is visible at its final state.
   Lite mode (touch screens and phones, html.motion-lite): reveals are CSS transitions started by one
   shared IntersectionObserver, no SplitText / Lenis / parallax / scrubbed draws, the marquee is a CSS
   loop and the header listens to plain scroll events, so GSAP and ScrollTrigger do little work.
   ========================================================================== */
(function main() {
  'use strict';
  // injected with async=false (layout/theme.liquid), so this can run before the body is parsed
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', main); return; }
  var html = document.documentElement;
  var XP = window.XP = window.XP || {};
  var S = XP.settings || {};
  var mq = function (q) { return window.matchMedia(q).matches; };
  var reduced = mq('(prefers-reduced-motion: reduce)');
  var isMobile = mq('(max-width: 768px)');
  var lowPower = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  var finePointer = mq('(hover: hover) and (pointer: fine)');
  var lite = isMobile || !finePointer;
  var gsap = window.gsap, ST = window.ScrollTrigger;
  // lite motion does not load ScrollTrigger (layout/theme.liquid) and does not need it
  var enabled = !reduced && !!gsap && (!!ST || lite);
  var M = XP.motion = { reduced: reduced, isMobile: isMobile, lowPower: lowPower, finePointer: finePointer, lite: lite, enabled: enabled, lenis: null };
  window.XP_MOTION_READY = true;
  if (!enabled) html.classList.remove('motion');
  else if (lite) html.classList.add('motion-lite');
  if (gsap && ST) {
    gsap.registerPlugin(ST);
    if (window.SplitText && !lite) gsap.registerPlugin(window.SplitText);
  }
  // Lite: ScrollTrigger keeps a requestAnimationFrame loop running for as long as it is enabled
  // (its internal _rafBugFix), which forces a main-thread frame every vsync. Phones only need it for
  // the posture spine scrub, so it is switched off everywhere else.
  if (ST && lite && !document.querySelector('[data-posture-scrub]')) { ST.disable(); ST = null; }
  M.ST = ST;
  var EASE = 'expo.out';
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var rand = function (a, b) { return a + Math.random() * (b - a); };

  /* ---------- ready (preloader handshake) ---------- */
  var readyFired = false, readyQueue = [];
  M.onReady = function (cb) { readyFired ? cb() : readyQueue.push(cb); };
  function fireReady() {
    if (readyFired) return; readyFired = true;
    html.classList.add('is-ready');
    readyQueue.forEach(function (cb) { try { cb(); } catch (e) { console.error(e); } });
    document.dispatchEvent(new CustomEvent('xp:ready'));
  }

  /* ---------- Lenis smooth scroll ---------- */
  if (enabled && S.smooth && window.Lenis && !lite) { // touch screens and phones scroll natively
    var lenis = new window.Lenis({ lerp: 0.09, smoothWheel: true, wheelMultiplier: 1 });
    M.lenis = lenis;
    lenis.on('scroll', ST.update);
    gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
    gsap.ticker.lagSmoothing(0);
  }
  M.scrollTo = function (target, opts) {
    if (M.lenis) M.lenis.scrollTo(target, Object.assign({ duration: 1.4 }, opts || {}));
    else if (typeof target === 'number') window.scrollTo({ top: target, behavior: reduced ? 'auto' : 'smooth' });
    else if (target && target.scrollIntoView) target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
  };
  M.stop = function () { if (M.lenis) M.lenis.stop(); };
  M.start = function () { if (M.lenis) M.lenis.start(); };

  /* ---------- Section init (runs on load and on theme-editor section load) ---------- */
  var io = 'IntersectionObserver' in window;
  // Reveal roots reach far above the viewport: a fast flick (or a busy frame) can carry an element from
  // below the screen to above it between two observer checks, and an observer only reports changes,
  // so it would stay hidden. With this margin anything already scrolled past counts as in view.
  var PASSED = '100000px';
  // One shared observer per root margin (not one per element): callbacks queue on the element and
  // run once, the first time it enters.
  var observers = {};
  function onEnter(el, cb, opts) {
    if (!io) { cb(); return; }
    var margin = (opts && opts.rootMargin) || (PASSED + ' 0px -12% 0px');
    if (!observers[margin]) observers[margin] = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var t = en.target, cbs = t._xpEnter && t._xpEnter[margin];
        observers[margin].unobserve(t);
        if (!cbs) return; delete t._xpEnter[margin];
        cbs.forEach(function (f) { try { f(); } catch (e) { console.error(e); } });
      });
    }, { rootMargin: margin });
    el._xpEnter = el._xpEnter || {};
    (el._xpEnter[margin] = el._xpEnter[margin] || []).push(cb);
    observers[margin].observe(el);
  }

  // Lite reveal: drop the CSS pre-state; .is-revealing carries the transition only while it runs,
  // so the element's own hover transitions are untouched afterwards.
  function cssReveal(el, delay) {
    if (delay) el.style.setProperty('--rd', delay + 's');
    el.classList.add('is-revealing', 'is-in');
    setTimeout(function () { el.classList.remove('is-revealing'); el.style.removeProperty('--rd'); }, 1300 + (delay || 0) * 1000);
  }

  function initReveals(root) {
    $$('[data-reveal]', root).forEach(function (el, i) {
      if (el._xpRev) return; el._xpRev = true;
      if (!enabled) return;
      var type = el.getAttribute('data-reveal');
      var delay = parseFloat(el.getAttribute('data-delay') || 0);
      var painted = el.hasAttribute('data-painted');
      // lite: above-the-fold copy has no reveal at all; it is final from the first paint (audit PERF-03)
      if (lite && painted) { el.classList.add('is-in'); return; }
      if (lite) { onEnter(el, function () { cssReveal(el, Math.min(delay, 0.3)); }); return; }
      onEnter(el, function () {
        if (type === 'clip') {
          gsap.set(el, { clipPath: 'inset(0 0 100% 0 round 20px)' }); el.classList.add('is-in');
          gsap.to(el, { clipPath: 'inset(0 0 0% 0 round 20px)', duration: 1.4, ease: 'expo.inOut', delay: delay, onComplete: function () { el.style.clipPath = 'none'; } });
          return;
        }
        // explicit start values + .is-in: when the inline styles are cleared nothing pulls the element back
        var y0 = type === 'rise' ? 40 : type === 'align' ? 24 : 0;
        el.classList.add('is-in');
        // painted (above the fold): transform only, opacity stays 1 so the LCP is not held back
        gsap.fromTo(el, { opacity: painted ? 1 : 0, y: painted ? 12 : y0 }, { opacity: 1, y: 0, duration: type === 'fade' ? 1 : 1.3, ease: EASE, delay: delay, clearProps: 'opacity,transform' });
      });
    });
    $$('[data-stagger]', root).forEach(function (wrap) {
      if (wrap._xpStag) return; wrap._xpStag = true;
      if (!enabled) return;
      var kids = Array.prototype.slice.call(wrap.children);
      if (lite) {
        var step = Math.min(parseFloat(wrap.getAttribute('data-stagger')) || 0.1, 0.08);
        onEnter(wrap, function () { kids.forEach(function (k, i) { cssReveal(k, Math.min(i, 6) * step); }); });
        return;
      }
      onEnter(wrap, function () {
        kids.forEach(function (k) { k.classList.add('is-in'); });
        gsap.fromTo(kids, { opacity: 0, y: 28 }, { opacity: 1, y: 0, duration: 1.2, ease: EASE, stagger: parseFloat(wrap.getAttribute('data-stagger')) || 0.1, clearProps: 'opacity,transform' });
      });
    });
  }

  // Gradient accents (<em> with background-clip:text) cannot paint through split, transformed words:
  // give each word its own slice of the phrase's gradient while it animates, then sweep once at the end.
  function paintGradientWords(el, split) {
    $$('em', el).forEach(function (em) {
      var er = em.getBoundingClientRect();
      split.words.forEach(function (w) {
        if (!em.contains(w)) return;
        var wr = w.getBoundingClientRect();
        w.classList.add('split-word--grad');
        w.style.backgroundSize = er.width + 'px ' + wr.height + 'px';
        w.style.backgroundPosition = (er.left - wr.left) + 'px 0';
      });
    });
  }
  function sweepGradients(el) {
    $$('em', el).forEach(function (em) { em.classList.remove('em-sweep'); void em.offsetWidth; em.classList.add('em-sweep'); });
  }

  function initSplits(root) {
    $$('[data-split]', root).forEach(function (el) {
      if (el._xpSplit) return; el._xpSplit = true;
      // lite (SplitText is not even downloaded): no word split; the LCP headline paints straight away,
      // others fade up as one block
      if (enabled && lite) { if (el.getAttribute('data-split-on') !== 'ready') onEnter(el, function () { cssReveal(el, 0); }); return; }
      if (!enabled || !window.SplitText) { el.style.opacity = 1; return; }
      var type = el.getAttribute('data-split') || 'words';
      var run = function () {
        var split = window.SplitText.create(el, { type: type === 'lines' ? 'lines,words' : 'words', wordsClass: 'split-word', linesClass: 'split-line', aria: 'auto' });
        paintGradientWords(el, split);
        gsap.set(el, { opacity: 1 });
        gsap.from(split.words, {
          yPercent: 70, opacity: 0,
          duration: 1.25, ease: EASE, stagger: type === 'lines' ? 0.025 : 0.07,
          onComplete: function () { split.revert(); sweepGradients(el); }
        });
      };
      if (el.getAttribute('data-split-on') === 'ready') {
        // LCP headline: split now and paint it slightly lowered at full opacity (audit PERF-03: the LCP is
        // never held back by a fade), then the words rise into place when the page is ready (transform only)
        var split = window.SplitText.create(el, { type: type === 'lines' ? 'lines,words' : 'words', wordsClass: 'split-word', linesClass: 'split-line', aria: 'auto' });
        paintGradientWords(el, split);
        gsap.set(split.words, { yPercent: 35 });
        M.onReady(function () {
          gsap.to(split.words, { yPercent: 0, duration: 1.25, ease: EASE, stagger: 0.07, delay: parseFloat(el.getAttribute('data-delay') || 0), onComplete: function () { split.revert(); sweepGradients(el); } });
        });
      } else onEnter(el, run);
    });
  }

  function initDraws(root) {
    $$('[data-draw]', root).forEach(function (p) {
      if (p._xpDraw) return; p._xpDraw = true;
      if (!enabled) { p.style.strokeDashoffset = 0; return; }
      if (p.getAttribute('data-draw') === 'scrub' && !lite) {
        gsap.to(p, { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: p.closest('section') || p, start: 'top 75%', end: 'bottom 60%', scrub: 0.6 } });
      } else onEnter(p, function () { gsap.to(p, { strokeDashoffset: 0, duration: 2, ease: 'power2.inOut' }); });
    });
    $$('[data-icon-draw]', root).forEach(function (el) {
      if (el._xpIcon) return; el._xpIcon = true;
      if (!enabled) { el.classList.add('is-drawn'); return; }
      onEnter(el, function () { el.classList.add('is-drawn'); }, { rootMargin: '0px 0px -8% 0px' });
    });
  }

  function initParallax(root) {
    if (!enabled || lite || lowPower) return;
    $$('[data-parallax]', root).forEach(function (el) {
      if (el._xpPar) return; el._xpPar = true;
      var f = parseFloat(el.getAttribute('data-parallax')) || 0.15;
      gsap.fromTo(el, { y: function () { return -f * 220; } }, { y: function () { return f * 220; }, ease: 'none', scrollTrigger: { trigger: el.closest('section') || el, start: 'top bottom', end: 'bottom top', scrub: true, invalidateOnRefresh: true } });
    });
  }

  function initPointer(root) {
    // liquid fill position on every primary button
    $$('.btn--primary', root).forEach(function (b) {
      if (b._xpLiq) return; b._xpLiq = true;
      b.addEventListener('pointermove', function (e) { var r = b.getBoundingClientRect(); b.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%'); b.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%'); });
    });
    if (!enabled || !finePointer) return;
    $$('[data-magnetic]', root).forEach(function (el) {
      if (el._xpMag) return; el._xpMag = true;
      var xTo = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'power3.out' }), yTo = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'power3.out' });
      var strength = parseFloat(el.getAttribute('data-magnetic')) || 0.35;
      el.addEventListener('pointermove', function (e) { var r = el.getBoundingClientRect(); xTo((e.clientX - r.left - r.width / 2) * strength); yTo((e.clientY - r.top - r.height / 2) * strength); });
      el.addEventListener('pointerleave', function () { xTo(0); yTo(0); });
    });
    $$('[data-tilt]', root).forEach(function (el) {
      if (el._xpTilt) return; el._xpTilt = true;
      // content stays level: the pointer only steers the hover glow (no 3D rotation)
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        el.style.setProperty('--gx', (px * 100).toFixed(1) + '%'); el.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
      });
    });
  }

  function initMarquees(root) {
    $$('[data-marquee]', root).forEach(function (wrap) {
      if (wrap._xpMq) return; wrap._xpMq = true;
      var track = wrap.querySelector('[data-marquee-track]');
      if (!track || !enabled) { wrap.classList.add('is-static'); return; }
      var dur = parseFloat(wrap.getAttribute('data-speed')) || 60;
      // lite: a CSS loop (paused off screen by .is-offscreen-section), no per-frame JS
      if (lite) { track.style.setProperty('--mq-dur', dur + 's'); wrap.classList.add('is-css'); return; }
      var tw = gsap.to(track, { xPercent: -50, duration: dur, ease: 'none', repeat: -1, paused: true });
      var slow = function (v) { gsap.to(tw, { timeScale: v, duration: 0.8, ease: 'power2.out' }); };
      wrap.addEventListener('pointerenter', function () { slow(0.15); });
      wrap.addEventListener('pointerleave', function () { slow(1); });
      wrap.addEventListener('focusin', function () { slow(0); });
      wrap.addEventListener('focusout', function () { slow(1); });
      if (io) new IntersectionObserver(function (en) { en[0].isIntersecting ? tw.play() : tw.pause(); }).observe(wrap); else tw.play();
      tw.timeScale(0); tw.play(); slow(1);
    });
  }

  function initCounts(root) {
    $$('[data-count-up]', root).forEach(function (el) {
      if (el._xpCnt) return; el._xpCnt = true;
      var end = parseFloat(el.getAttribute('data-count-up')) || 0, suf = el.getAttribute('data-suffix') || '';
      el.textContent = end + suf; // the server-rendered final value stays until (and unless) the count runs
      if (!enabled || lite) return;
      var o = { v: 0 };
      onEnter(el, function () {
        // count up only when the number arrives on screen; if it was already scrolled past, leave it
        if (el.getBoundingClientRect().bottom < 0) return;
        el.textContent = '0' + suf;
        gsap.to(o, { v: end, duration: 2.4, ease: 'power3.out', onUpdate: function () { el.textContent = Math.round(o.v) + suf; } });
      }, { rootMargin: PASSED + ' 0px -30% 0px' });
    });
  }

  function initAmbient(root) {
    var many = isMobile || lowPower;
    $$('[data-ambient]', root).forEach(function (a) {
      if (a._xpAmb) return; a._xpAmb = true;
      if (many) $$('.ambient__p', a).forEach(function (p, i) { if (i >= 12) p.remove(); });
      if (io) new IntersectionObserver(function (en) { a.classList.toggle('is-offscreen', !en[0].isIntersecting); }, { rootMargin: '100px' }).observe(a);
    });
    // pause every CSS loop in a section while it is off screen (not just its background)
    if (io) $$('.section, .site-footer', root).forEach(function (s) {
      if (s._xpOff) return; s._xpOff = true;
      new IntersectionObserver(function (en) { s.classList.toggle('is-offscreen-section', !en[0].isIntersecting); }, { rootMargin: '150px 0px' }).observe(s);
    });
  }



  function init(root) {
    initAmbient(root); initReveals(root); initSplits(root); initDraws(root); initParallax(root);
    initPointer(root); initMarquees(root); initCounts(root); }
  M.init = init;

  /* ---------- Global chrome ---------- */
  function initHeader() {
    var header = document.querySelector('[data-header]');
    var toTop = document.querySelector('[data-to-top]');
    // the button steps aside while the footer's copyright row is on screen, so it never covers that text
    var atBase = false, base = document.querySelector('.site-footer__base');
    if (toTop && base && io) new IntersectionObserver(function (en) { atBase = en[0].isIntersecting; toTop.classList.toggle('is-visible', window.scrollY > 700 && !atBase); }).observe(base);
    var bar = document.querySelector('[data-mobile-bar]');
    var lastY = window.scrollY, ticking = false;
    var update = function (y, dir) {
      if (header) {
        header.classList.toggle('is-scrolled', y > 40);
        var hide = dir > 0 && y > 320 && !html.classList.contains('menu-open') && !header.matches(':focus-within');
        header.classList.toggle('is-hidden', hide);
      }
      if (toTop) { toTop.classList.toggle('is-visible', y > 700 && !atBase); var max = document.documentElement.scrollHeight - window.innerHeight; toTop.style.setProperty('--p', max > 0 ? Math.min(1, y / max).toFixed(3) : 0); }
      if (bar) bar.classList.toggle('is-visible', y > 280);
    };
    if (ST && !lite) {
      ST.create({ start: 0, end: 'max', onUpdate: function (self) { update(self.scroll(), self.direction); } });
    } else {
      window.addEventListener('scroll', function () { if (ticking) return; ticking = true; requestAnimationFrame(function () { var y = window.scrollY; update(y, y > lastY ? 1 : -1); lastY = y; ticking = false; }); }, { passive: true });
    }
    update(window.scrollY, 0);
    if (toTop) toTop.addEventListener('click', function () { M.scrollTo(0); var t = document.getElementById('MainContent'); if (t) t.focus({ preventScroll: true }); });
  }

  function initSpineProgress() {
    // the dots only show at 1600px and wider (base.css): no scroll work on smaller screens
    var el = document.querySelector('[data-spine-progress]'); if (!el || !ST || !mq('(min-width: 1600px)')) return;
    var v = $$('i', el), last = -1;
    // stays out of the hero: fades in once the first screen has scrolled away
    ST.create({ start: function () { return window.innerHeight * 0.6; }, end: 'max', toggleClass: { targets: el, className: 'is-shown' } });
    ST.create({ start: 0, end: 'max', onUpdate: function (self) {
      var n = Math.round(self.progress * v.length); if (n === last) return; last = n;
      v.forEach(function (b, i) { b.classList.toggle('is-on', i < n); });
    } });
  }

  function initCursor() {
    var c = document.querySelector('[data-cursor]');
    if (!c || !enabled || !finePointer || !S.cursor) return;
    html.classList.add('has-cursor');
    // Spine trail: each vertebra eases toward the one ahead of it, so the chain bends like a spine
    var vs = $$('.cursor__v', c), disc = c.querySelector('.cursor__disc');
    var pts = vs.map(function () { return { x: -99, y: -99 }; }), mx = -99, my = -99, dX = -99, dY = -99, running = false;
    function tick() {
      var moved = false, hover = c.classList.contains('is-hover');
      for (var i = 0; i < pts.length; i++) {
        var tx = i ? pts[i - 1].x : mx, ty = i ? pts[i - 1].y : my, k = i ? (hover ? 0.5 : 0.42) : 0.6;
        var nx = pts[i].x + (tx - pts[i].x) * k, ny = pts[i].y + (ty - pts[i].y) * k;
        if (Math.abs(nx - pts[i].x) + Math.abs(ny - pts[i].y) > 0.05) moved = true;
        pts[i].x = nx; pts[i].y = ny;
        vs[i].style.transform = 'translate3d(' + nx + 'px,' + ny + 'px,0)';
      }
      dX += (mx - dX) * 0.22; dY += (my - dY) * 0.22;
      if (Math.abs(mx - dX) + Math.abs(my - dY) > 0.05) moved = true;
      disc.style.transform = 'translate3d(' + dX + 'px,' + dY + 'px,0)';
      running = moved; if (moved) requestAnimationFrame(tick);
    }
    window.addEventListener('pointermove', function (e) {
      if (mx === -99) { pts.forEach(function (p) { p.x = e.clientX; p.y = e.clientY; }); dX = e.clientX; dY = e.clientY; }
      mx = e.clientX; my = e.clientY; c.classList.add('is-moving');
      if (!running) { running = true; requestAnimationFrame(tick); }
    }, { passive: true });
    document.addEventListener('pointerover', function (e) { c.classList.toggle('is-hover', !!e.target.closest('a, button, [role="button"], input, select, textarea, label, [data-cursor-hover]')); });
    document.addEventListener('pointerdown', function (e) {
      c.classList.add('is-down');
      var r = document.createElement('span'); r.className = 'cursor__ripple';
      r.style.transform = 'translate3d(' + e.clientX + 'px,' + e.clientY + 'px,0)';
      c.appendChild(r); r.addEventListener('animationend', function () { r.remove(); });
    });
    document.addEventListener('pointerup', function () { c.classList.remove('is-down'); });
    document.documentElement.addEventListener('pointerleave', function () { gsap.to(c, { opacity: 0, duration: 0.3 }); });
    document.documentElement.addEventListener('pointerenter', function () { gsap.to(c, { opacity: 1, duration: 0.3 }); });
  }

  function initCurtain() {
    var cur = document.querySelector('[data-curtain]');
    if (!cur || !enabled || !S.transitions) { html.classList.remove('is-arriving'); return; }
    var KEY = 'xp-curtain';
    var arrived = false; try { arrived = sessionStorage.getItem(KEY) === '1'; sessionStorage.removeItem(KEY); } catch (e) {}
    var mark = cur.querySelector('.curtain__mark');
    if (arrived) {
      gsap.set(cur, { scaleY: 1, transformOrigin: 'top' }); gsap.set(mark, { opacity: 1 });
      html.classList.remove('is-arriving'); // the real curtain now covers; drop the first-paint cover
      gsap.timeline().to(mark, { opacity: 0, duration: 0.3, delay: 0.1 }).to(cur, { scaleY: 0, duration: 0.9, ease: 'expo.inOut' }, '<');
    }
    document.addEventListener('click', function (e) {
      var a = e.target.closest('a[href]');
      if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      if (a.target && a.target !== '_self') return;
      if (a.hasAttribute('download') || a.hasAttribute('data-no-transition') || a.closest('[data-no-transition]')) return;
      var url; try { url = new URL(a.href, location.href); } catch (er) { return; }
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.hash) return;
      e.preventDefault();
      try { sessionStorage.setItem(KEY, '1'); } catch (er) {}
      gsap.set(cur, { transformOrigin: 'bottom' });
      gsap.timeline({ onComplete: function () { location.href = url.href; } })
        .to(cur, { scaleY: 1, duration: 0.7, ease: 'expo.inOut' })
        .to(mark, { opacity: 1, duration: 0.25 }, '-=0.2');
    });
    window.addEventListener('pageshow', function (ev) { if (ev.persisted) { html.classList.remove('is-arriving'); gsap.set(cur, { scaleY: 0 }); gsap.set(mark, { opacity: 0 }); } });
  }

  function initPreloader() {
    var pre = document.querySelector('[data-preloader]');
    var seen = false; try { seen = !!sessionStorage.getItem('xp-loaded'); sessionStorage.setItem('xp-loaded', '1'); } catch (e) {}
    if (!pre || !enabled || !S.preloader || seen || lite) {
      if (pre) pre.classList.add('is-skipped');
      setTimeout(fireReady, 60);
      return;
    }
    M.stop();
    var paths = $$('.x-mark path', pre), bar = pre.querySelector('.preloader__bar span');
    gsap.timeline({ onComplete: function () { pre.remove(); M.start(); } })
      // petals grow out of the X's centre, one after another
      .fromTo(paths, { opacity: 0, scale: 0.3, svgOrigin: '54 42.5' }, { opacity: 1, scale: 1, svgOrigin: '54 42.5', duration: 0.7, ease: 'back.out(1.7)', stagger: 0.14 })
      .to(bar, { scaleX: 1, duration: 1.2, ease: 'power2.inOut' }, 0)
      .to(pre.querySelector('.x-mark'), { scale: 1.15, rotation: 0, duration: 0.4, ease: 'power2.out' }, '>-0.1')
      .add(fireReady, '>-0.05')
      .to(pre, { autoAlpha: 0, duration: 0.6, ease: 'power2.out' }, '<');
  }

  /* ---------- Boot ---------- */
  function boot() {
    initPreloader();
    init(document);
    initHeader();
    initSpineProgress();
    initCursor();
    initCurtain();
    if (ST) {
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { ST.refresh(); });
      window.addEventListener('load', function () { ST.refresh(); });
    }
    // Theme editor: re-init a section when it is added or changed
    document.addEventListener('shopify:section:load', function (e) { init(e.target); if (ST) ST.refresh(); });
    document.addEventListener('shopify:section:unload', function (e) {
      if (!ST) return;
      ST.getAll().forEach(function (t) { if (t.trigger && e.target.contains(t.trigger)) t.kill(); });
      $$('[data-webgl]', e.target).forEach(function (el) { if (el._xpScene && el._xpScene.destroy) el._xpScene.destroy(); });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
