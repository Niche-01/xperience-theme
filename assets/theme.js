/* ==========================================================================
   Xperience Aligned: theme.js (behaviour, not animation; motion lives in motion.js)
   Overlays (focus trap + scroll lock), mega menu, mobile menu, accordions, tabs,
   posture popup, video modal, live hours, forms, carousels,
   zone maps (spine / body / head), team flip cards.
   ========================================================================== */
(function () {
  'use strict';
  var XP = window.XP = window.XP || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var M = function () { return XP.motion || {}; };
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ---------- Overlay controller (dialog semantics, focus trap, scroll lock) ---------- */
  var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select, textarea, iframe, [tabindex]:not([tabindex="-1"])';
  var openStack = [];
  function trap(e) {
    var top = openStack[openStack.length - 1]; if (!top) return;
    if (e.key === 'Escape') { e.preventDefault(); top.close(); return; }
    if (e.key !== 'Tab') return;
    var f = $$(FOCUSABLE, top.el).filter(function (n) { return n.offsetParent !== null || n === document.activeElement; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  document.addEventListener('keydown', trap);
  function Overlay(el, opts) {
    var self = this; opts = opts || {};
    this.el = el; this.isOpen = false; this.returnTo = null;
    this.open = function (from) {
      if (self.isOpen) return; self.isOpen = true; self.returnTo = from || document.activeElement;
      if (el.hidden) el.hidden = false;
      el.setAttribute('aria-hidden', 'false');
      requestAnimationFrame(function () { el.classList.add('is-open'); });
      document.body.classList.add('is-locked'); if (M().stop) M().stop();
      openStack.push(self);
      setTimeout(function () { var t = $(opts.focus || '[role="dialog"]', el) || el; t.focus({ preventScroll: true }); }, 60);
      if (opts.onOpen) opts.onOpen();
    };
    this.close = function () {
      if (!self.isOpen) return; self.isOpen = false;
      el.classList.remove('is-open'); el.setAttribute('aria-hidden', 'true');
      openStack = openStack.filter(function (o) { return o !== self; });
      if (!openStack.length) { document.body.classList.remove('is-locked'); if (M().start) M().start(); }
      if (opts.onClose) opts.onClose();
      if (opts.hideAfter) setTimeout(function () { if (!self.isOpen) el.hidden = true; }, 700);
      if (self.returnTo && self.returnTo.focus) self.returnTo.focus({ preventScroll: true });
    };
  }
  XP.Overlay = Overlay;

  /* ---------- Mega menu (desktop) ---------- */
  function initMega() {
    $$('[data-mega]').forEach(function (item) {
      var btn = $('.nav__trigger', item), panel = $('[data-mega-panel]', item), t;
      var set = function (open) {
        btn.setAttribute('aria-expanded', open); item.classList.toggle('is-open', open);
        if (open) { panel.hidden = false; requestAnimationFrame(function () { panel.classList.add('is-open'); $$('[data-icon-draw]', panel).forEach(function (i) { i.classList.add('is-drawn'); }); }); }
        else { panel.classList.remove('is-open'); setTimeout(function () { if (btn.getAttribute('aria-expanded') === 'false') panel.hidden = true; }, 450); }
      };
      btn.addEventListener('click', function () { set(btn.getAttribute('aria-expanded') !== 'true'); });
      if (finePointer) {
        item.addEventListener('pointerenter', function () { clearTimeout(t); set(true); });
        item.addEventListener('pointerleave', function () { t = setTimeout(function () { set(false); }, 180); });
      }
      item.addEventListener('keydown', function (e) { if (e.key === 'Escape') { set(false); btn.focus(); } });
      item.addEventListener('focusout', function (e) { if (!item.contains(e.relatedTarget)) set(false); });
    });
  }

  /* ---------- Mobile menu ---------- */
  function initMobileMenu() {
    var menu = $('[data-mobile-menu]'), openBtn = $('[data-menu-open]'); if (!menu || !openBtn) return;
    var html = document.documentElement;
    var ov = new Overlay(menu, {
      focus: '[data-menu-close]', hideAfter: true,
      onOpen: function () {
        html.classList.add('menu-open'); openBtn.setAttribute('aria-expanded', 'true'); openBtn.setAttribute('aria-label', openBtn.getAttribute('data-label-close') || 'Close menu');
        if (window.gsap && M().enabled) window.gsap.fromTo($$('.mobile-menu__item, .mobile-menu__foot > *', menu), { y: 40, opacity: 0, rotation: -3 }, { y: 0, opacity: 1, rotation: 0, duration: 0.9, ease: 'expo.out', stagger: 0.06, delay: 0.15 });
      },
      onClose: function () { html.classList.remove('menu-open'); openBtn.setAttribute('aria-expanded', 'false'); openBtn.setAttribute('aria-label', openBtn.getAttribute('data-label-open') || 'Open menu'); }
    });
    openBtn.addEventListener('click', function () { ov.open(openBtn); });
    $$('[data-menu-close]', menu).forEach(function (b) { b.addEventListener('click', ov.close); });
    $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { ov.close(); }); });
    window.matchMedia('(min-width: 990px)').addEventListener('change', function (e) { if (e.matches) ov.close(); });
    XP.mobileMenu = ov;
  }

  /* ---------- Accordions + tabs ---------- */
  function initAccordions(root) {
    $$('[data-accordion-trigger]', root).forEach(function (btn) {
      if (btn._acc) return; btn._acc = true;
      var panel = document.getElementById(btn.getAttribute('aria-controls')); if (!panel) return;
      btn.addEventListener('click', function () {
        var open = btn.getAttribute('aria-expanded') !== 'true';
        btn.setAttribute('aria-expanded', open); panel.hidden = !open;
        if (open && window.gsap && M().enabled) window.gsap.fromTo(panel.children, { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, ease: 'expo.out', stagger: 0.04 });
      });
    });
  }
  function initTabs(root) {
    $$('[data-tabs]', root).forEach(function (wrap) {
      if (wrap._tabs) return; wrap._tabs = true;
      var tabs = $$('[role="tab"]', wrap);
      var select = function (tab, focus) {
        tabs.forEach(function (t) { var on = t === tab; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; var p = document.getElementById(t.getAttribute('aria-controls')); if (p) p.hidden = !on; });
        if (focus) tab.focus();
      };
      tabs.forEach(function (t, i) {
        t.addEventListener('click', function () { select(t); });
        t.addEventListener('keydown', function (e) {
          var n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
          if (n === null) return; e.preventDefault(); select(tabs[(n + tabs.length) % tabs.length], true);
        });
      });
    });
  }

  /* ---------- Live hours (clinic time zone) ---------- */
  function initHours() {
    var day;
    try { var wd = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Edmonton', weekday: 'short' }).format(new Date()); day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(wd); } catch (e) { day = new Date().getDay(); }
    $$('[data-hours] [data-day="' + day + '"]').forEach(function (r) { r.classList.add('is-today'); r.setAttribute('aria-current', 'date'); });
  }

  /* ---------- Posture popup ---------- */
  function initPopup() {
    var p = $('[data-popup]'); if (!p || !XP.settings.popup) return;
    var KEY = 'xp-popup-seen'; try { if (sessionStorage.getItem(KEY)) return; } catch (e) {}
    // audit UX-07: never on the contact page, and never once the visitor has clicked a Book link
    // (it would cover the booking bar for someone who is already booking)
    if (document.body.classList.contains('template-contact')) return;
    var bookHost = ''; try { bookHost = new URL(XP.settings.booking, location.href).host; } catch (e) {}
    var isBook = function (a) { try { return !!bookHost && new URL(a.href, location.href).host === bookHost; } catch (e) { return false; } };
    var ov = new Overlay(p, { focus: '.popup__card', onOpen: function () {
      try { sessionStorage.setItem(KEY, '1'); } catch (e) {}
      var spine = $('.posture-fig__spine', p);
      if (spine && window.gsap && M().enabled) window.gsap.fromTo(spine, { attr: { d: 'M60 18 C 52 50, 70 80, 58 110 S 62 140, 60 150' } }, { attr: { d: 'M60 18 C 60 50, 60 80, 60 110 S 60 140, 60 150' }, duration: 1.8, ease: 'expo.inOut', delay: 0.5 });
    } });
    $$('[data-popup-close]', p).forEach(function (b) { b.addEventListener('click', ov.close); });
    var fired = false;
    var st = null, ST = M().ST, pct = XP.settings.popupScroll || 50;
    var onScroll = function () { var max = document.documentElement.scrollHeight - window.innerHeight; if (max > 0 && window.scrollY / max * 100 >= pct) fire(); };
    var fire = function () { if (fired || document.body.classList.contains('is-locked')) return; fired = true; ov.open(); if (st) st.kill(); window.removeEventListener('scroll', onScroll); };
    var timer = setTimeout(fire, (XP.settings.popupDelay || 20) * 1000);
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]'); if (!a || !isBook(a)) return;
      fired = true; clearTimeout(timer); if (st) st.kill(); window.removeEventListener('scroll', onScroll);
      try { sessionStorage.setItem(KEY, '1'); } catch (er) {}
    }, true);
    // ScrollTrigger when motion.js keeps it (desktop); a plain passive listener on phones (lite motion)
    if (ST) st = ST.create({ start: 0, end: 'max', onUpdate: function (self) { if (self.progress * 100 >= pct) fire(); } });
    else window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ---------- Video modal (YouTube, nocookie, created on open) ---------- */
  function initVideo() {
    var m = $('[data-video-modal]'); if (!m) return;
    var frame = $('[data-video-frame]', m);
    var ov = new Overlay(m, { focus: '.video-modal__close', onClose: function () { setTimeout(function () { frame.innerHTML = ''; }, 300); } });
    $$('[data-video-close]', m).forEach(function (b) { b.addEventListener('click', ov.close); });
    document.addEventListener('click', function (e) {
      var t = e.target.closest('[data-video-open]'); if (!t) return;
      e.preventDefault();
      var id = t.getAttribute('data-video-open');
      frame.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?autoplay=1&rel=0&modestbranding=1" title="' + (t.getAttribute('data-video-title') || 'Video').replace(/"/g, '&quot;') + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>';
      ov.open(t);
    });
  }

  /* ---------- Forms: floating label validation + contact success state ---------- */
  function initForms(root) {
    // contact success state (after Shopify's reload): bring the thank-you panel into view and focus
    $$('[data-success]', root).forEach(function (el) { el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); });
    $$('form[data-validate]', root).forEach(function (form) {
      if (form._val) return; form._val = true;
      var started = Date.now();
      var check = function (field) {
        var input = $('.field__input', field); if (!input) return true;
        var ok = input.checkValidity();
        if (ok && input.type === 'tel' && input.value) ok = /^[+()\d\s.-]{7,}$/.test(input.value);
        field.classList.toggle('is-invalid', !ok); field.classList.toggle('is-valid', ok && !!input.value);
        input.setAttribute('aria-invalid', !ok);
        var err = $('.field__error span', field);
        if (err && !ok) err.textContent = input.validity.valueMissing ? form.getAttribute('data-msg-required') : input.type === 'email' ? form.getAttribute('data-msg-email') : form.getAttribute('data-msg-phone');
        return ok;
      };
      $$('.field', form).forEach(function (f) { var i = $('.field__input', f); if (i) i.addEventListener('blur', function () { if (i.value || f.classList.contains('is-invalid')) check(f); }); });
      form.addEventListener('submit', function (e) {
        var hp = $('.hp-field input', form);
        if ((hp && hp.value) || Date.now() - started < 2500) { e.preventDefault(); return; } // honeypot + timing trap
        var bad = $$('.field', form).filter(function (f) { return !check(f); });
        if (bad.length) { e.preventDefault(); var first = $('.field__input', bad[0]); if (first) first.focus(); var st = $('[data-form-summary]', form); if (st) st.hidden = false; return; }
        var btn = $('[type="submit"]', form); if (btn) { btn.setAttribute('aria-busy', 'true'); btn.classList.add('is-sending'); }
      });
    });
  }

  /* ---------- Draggable carousels (native scroll-snap + mouse drag) ---------- */
  function initCarousels(root) {
    $$('[data-carousel]', root).forEach(function (c) {
      if (c._car) return; c._car = true;
      var track = $('[data-carousel-track]', c); if (!track) return;
      var step = function (dir) { var card = track.children[0]; var w = card ? card.getBoundingClientRect().width + 24 : track.clientWidth * 0.8; track.scrollBy({ left: dir * w, behavior: M().reduced ? 'auto' : 'smooth' }); };
      var prev = $('[data-carousel-prev]', c), next = $('[data-carousel-next]', c);
      if (prev) prev.addEventListener('click', function () { step(-1); });
      if (next) next.addEventListener('click', function () { step(1); });
      var sync = function () { var max = track.scrollWidth - track.clientWidth - 2; if (prev) prev.disabled = track.scrollLeft <= 2; if (next) next.disabled = track.scrollLeft >= max; };
      track.addEventListener('scroll', sync, { passive: true }); sync();
      // mouse drag (touch already scrolls natively)
      var down = false, sx = 0, sl = 0, moved = false;
      // .is-dragging (cards pointer-events:none) only once a real drag starts: adding it on press made every
      // click on a card link land on the track instead, so the podcast links never opened.
      track.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse' || e.button !== 0) return; down = true; moved = false; sx = e.clientX; sl = track.scrollLeft; });
      window.addEventListener('pointermove', function (e) { if (!down) return; var dx = e.clientX - sx; if (!moved && Math.abs(dx) > 6) { moved = true; track.classList.add('is-dragging'); } if (moved) track.scrollLeft = sl - dx; });
      window.addEventListener('pointerup', function () { if (!down) return; down = false; track.classList.remove('is-dragging'); if (moved) setTimeout(function () { moved = false; }, 0); });
      track.addEventListener('click', function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
    });
  }

  /* ---------- Zone maps: spine / body / head (hover on desktop, tap everywhere, arrow keys) ---------- */
  function initZones(root) {
    $$('[data-zones]', root).forEach(function (wrap) {
      if (wrap._zones) return; wrap._zones = true;
      var btns = $$('[data-zone]', wrap);
      var select = function (z, focus) {
        wrap.setAttribute('data-active', z);
        btns.forEach(function (b) { var on = b.getAttribute('data-zone') === z; b.setAttribute('aria-pressed', on); b.classList.toggle('is-active', on); if (focus && on && b.matches('[role="tab"], button')) b.focus(); });
        $$('[data-zone-panel]', wrap).forEach(function (p) {
          var on = p.getAttribute('data-zone-panel') === z; p.hidden = !on;
          if (on && window.gsap && M().enabled) window.gsap.fromTo(p.children, { y: 26, opacity: 0, rotation: function (i) { return i % 2 ? 2 : -2; } }, { y: 0, opacity: 1, rotation: 0, duration: 0.9, ease: 'expo.out', stagger: 0.06 });
        });
        $$('[data-zone-img]', wrap).forEach(function (im) { im.classList.toggle('is-active', im.getAttribute('data-zone-img') === z); });
        wrap.dispatchEvent(new CustomEvent('xp:zone', { detail: { zone: z }, bubbles: true }));
      };
      wrap._select = select;
      btns.forEach(function (b, i) {
        var z = b.getAttribute('data-zone');
        b.addEventListener('click', function () { select(z); });
        if (finePointer && wrap.hasAttribute('data-zones-hover')) b.addEventListener('pointerenter', function () { select(z); });
        b.addEventListener('keydown', function (e) {
          var n = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? i + 1 : (e.key === 'ArrowLeft' || e.key === 'ArrowUp') ? i - 1 : null;
          if (n === null) return; e.preventDefault(); var nb = btns[(n + btns.length) % btns.length]; select(nb.getAttribute('data-zone'), true);
        });
      });
      // 3D scene can drive selection too
      wrap.addEventListener('xp:zone-pick', function (e) { select(String(e.detail.zone)); });
      var init = wrap.getAttribute('data-zone-initial'); if (init) select(init);
    });
  }

  /* ---------- Team cards: flip / expand bio ---------- */
  function initFlips(root) {
    $$('[data-flip]', root).forEach(function (btn) {
      if (btn._flip) return; btn._flip = true;
      var card = btn.closest('[data-flip-card]'); if (!card) return;
      btn.addEventListener('click', function () {
        var open = !card.classList.contains('is-flipped');
        card.classList.toggle('is-flipped', open);
        $$('[data-flip]', card).forEach(function (b) { b.setAttribute('aria-expanded', open); });
        var target = open ? $('[data-flip-back]', card) : $('[data-flip-front] [data-flip]', card);
        $('[data-flip-back]', card).setAttribute('aria-hidden', !open); $('[data-flip-back]', card).inert = !open;
        $('[data-flip-front]', card).setAttribute('aria-hidden', open); $('[data-flip-front]', card).inert = open;
        setTimeout(function () { if (target) target.focus({ preventScroll: true }); }, 350);
      });
    });
  }

  /* ---------- Device tilt permission (hero spine on iOS) ---------- */
  XP.requestTilt = function () {
    var D = window.DeviceOrientationEvent;
    if (D && typeof D.requestPermission === 'function') return D.requestPermission().then(function (s) { return s === 'granted'; }).catch(function () { return false; });
    return Promise.resolve(!!D);
  };

  /* ---------- Hero photo deck: stacked cards cycle every 4.5s; the arrow skips ahead ---------- */
  function initDecks(root) {
    $$('[data-photo-deck]', root).forEach(function (deck) {
      if (deck._deck) return; deck._deck = true;
      var cards = $$('.photo-deck__card', deck), i = 0, timer = null, visible = true, hover = false;
      if (cards.length < 2) return;
      var paint = function () { cards.forEach(function (c, k) { var d = (k - i + cards.length) % cards.length; c.classList.toggle('is-front', d === 0); c.classList.toggle('is-behind-1', d === 1); c.classList.toggle('is-behind-2', d === 2); c.setAttribute('aria-hidden', d !== 0); }); };
      // cards 4+ arrive as <template>: fill them in once the page is idle, or straight away on the first advance
      var filled = false;
      var fill = function () { if (filled) return; filled = true; $$('template[data-deferred-img]', deck).forEach(function (t) { t.replaceWith(t.content.cloneNode(true)); }); };
      var idle = function () { (window.requestIdleCallback || function (f) { setTimeout(f, 200); })(fill, { timeout: 3000 }); };
      if (document.readyState === 'complete') setTimeout(idle, 1500); else window.addEventListener('load', function () { setTimeout(idle, 1500); });
      var next = function () { fill(); i = (i + 1) % cards.length; paint(); };
      var btn = $('[data-deck-next]', deck); if (btn) btn.addEventListener('click', function () { next(); });
      paint();
      if (M().reduced) return;
      deck.addEventListener('pointerenter', function () { hover = true; }); deck.addEventListener('pointerleave', function () { hover = false; });
      if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }).observe(deck);
      timer = setInterval(function () { if (visible && !hover && !document.hidden) next(); }, 4500);
    });
  }

  /* ---------- Posture scrub: spine figure straightens from slouched to aligned with scroll ----------
     t = 0 pelvis … 1 top of the neck. Slouched: rounded upper back (behind the plumb line) and the
     head drifting forward and down. Aligned: a gentle natural S on the plumb line. */
  function initPostureScrub(root) {
    $$('[data-posture-scrub]', root).forEach(function (fig) {
      if (fig._ps) return; fig._ps = true;
      var NS = 'http://www.w3.org/2000/svg', N = 18;
      var bonesG = fig.querySelector('[data-ps-bones]'), cord = fig.querySelector('[data-ps-cord]'), head = fig.querySelector('[data-ps-head]');
      var bones = [];
      for (var i = 0; i < N; i++) { var c = document.createElementNS(NS, 'circle'); c.setAttribute('class', 'pscrub__bone'); bonesG.appendChild(c); bones.push(c); }
      var aligned = function (t) { return { x: 150 + 8 * Math.sin(3 * Math.PI * t), y: 380 - 270 * t }; };
      var slouched = function (t) { return { x: 150 - 30 * Math.sin(Math.PI * Math.min(t / 0.8, 1)) + 70 * Math.pow(Math.max(0, (t - 0.55) / 0.45), 2), y: 380 - 255 * t }; };
      var draw = function (p) {
        var pts = [];
        for (var i = 0; i < N; i++) {
          var t = i / (N - 1), a = aligned(t), b = slouched(t);
          var x = b.x + (a.x - b.x) * p, y = b.y + (a.y - b.y) * p, r = 11 - 4.5 * t;
          bones[i].setAttribute('cx', x.toFixed(1)); bones[i].setAttribute('cy', y.toFixed(1)); bones[i].setAttribute('r', r.toFixed(1));
          pts.push([x, y]);
        }
        var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
        for (var k = 1; k < pts.length - 1; k++) { var mx = (pts[k][0] + pts[k + 1][0]) / 2, my = (pts[k][1] + pts[k + 1][1]) / 2; d += ' Q' + pts[k][0].toFixed(1) + ' ' + pts[k][1].toFixed(1) + ' ' + mx.toFixed(1) + ' ' + my.toFixed(1); }
        cord.setAttribute('d', d);
        var top = pts[N - 1], hx = top[0] + 5 + 18 * (1 - p), hy = top[1] - 27 + 8 * (1 - p);
        head.setAttribute('cx', hx.toFixed(1)); head.setAttribute('cy', hy.toFixed(1));
        fig.classList.toggle('is-aligned', p > 0.97);
      };
      var ST = M().ST || (M().lite ? null : window.ScrollTrigger);
      if (M().reduced || !ST || !window.gsap) { draw(1); return; }
      draw(0);
      ST.create({ trigger: fig, start: 'top 85%', end: 'center 40%', scrub: 0.6, onUpdate: function (self) { draw(self.progress); } });
    });
  }

  /* ---------- Inline video (page hero): poster + play button, loads only on click ---------- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-inline-play]'); if (!b) return;
    var w = b.closest('[data-inline-video]'), v = w && w.querySelector('video'); if (!v) return;
    w.classList.add('is-playing'); v.controls = true; v.focus({ preventScroll: true });
    var p = v.play(); if (p && p.catch) p.catch(function () {});
  });

  /* ---------- WebGL fallback: show the pre-rendered loop (or just the poster under reduced motion) ---------- */
  document.addEventListener('xp:webgl-fallback', function (e) {
    var v = e.target.querySelector && e.target.querySelector('video[data-src]'); if (!v) return;
    if (M().reduced) return; // poster only
    if (!v.src) { v.src = v.getAttribute('data-src'); }
    var p = v.play(); if (p && p.catch) p.catch(function () {});
  });

  /* ---------- Expandable text (podcast descriptions, long testimonials) ---------- */
  function initMore(root) {
    $$('[data-pod-more]', root).forEach(function (b) {
      if (b._more) return; b._more = true;
      var t = document.getElementById(b.getAttribute('aria-controls')); if (!t) return;
      var less = b.getAttribute('data-less') || 'Show less', more = b.textContent;
      // hide the toggle when the text already fits
      requestAnimationFrame(function () { if (t.scrollHeight <= t.clientHeight + 2) b.hidden = true; });
      b.addEventListener('click', function () { var open = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', open); t.classList.toggle('is-open', open); b.textContent = open ? less : more; if (M().ST) M().ST.refresh(); });
    });
  }

  /* ---------- Podcast cards: built-in Apple Podcasts player ----------
     Listen opens Apple's episode embed inside the card (iframe made on first press, so nothing loads before);
     pressing again hides it (and drops the iframe, which stops playback). Modified clicks (ctrl/cmd/middle)
     keep the link's normal behaviour: open the episode on Apple Podcasts. */
  function initPodPlayers(root) {
    $$('[data-pod-play]', root).forEach(function (a) {
      if (a._pod) return; a._pod = true;
      var box = document.getElementById(a.getAttribute('data-player')); if (!box) return;
      var label = $('[data-pod-label]', a), listen = label ? label.textContent : '', hide = a.getAttribute('data-hide') || 'Hide Player';
      a.setAttribute('role', 'button'); a.setAttribute('aria-expanded', 'false'); a.setAttribute('aria-controls', box.id);
      a.addEventListener('click', function (e) {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0) return;
        e.preventDefault();
        var open = a.getAttribute('aria-expanded') !== 'true';
        if (open) {
          var f = document.createElement('iframe');
          f.src = a.getAttribute('data-pod-play');
          f.title = 'Apple Podcasts player: ' + (a.getAttribute('data-title') || '');
          f.height = 175; f.loading = 'lazy';
          f.setAttribute('allow', 'autoplay *; encrypted-media *; clipboard-write');
          f.setAttribute('sandbox', 'allow-forms allow-popups allow-same-origin allow-scripts allow-storage-access-by-user-activation allow-top-navigation-by-user-activation');
          box.appendChild(f);
        } else {
          box.innerHTML = '';
        }
        box.hidden = !open;
        a.setAttribute('aria-expanded', open);
        if (label) label.textContent = open ? hide : listen;
        a.closest('.pod').classList.toggle('is-playing', open);
        if (M().ST) M().ST.refresh();
      });
      // Space activates a role=button link like a button
      a.addEventListener('keydown', function (e) { if (e.key === ' ') { e.preventDefault(); a.click(); } });
    });
  }

  /* ---------- Testimonial spotlight ---------- */
  function initSpotlights(root) {
    $$('[data-spotlight]', root).forEach(function (sp) {
      if (sp._spot) return; sp._spot = true;
      var slides = $$('[data-slide]', sp), dots = $$('[data-spot-dot]', sp), i = 0, paused = false, visible = true;
      if (slides.length < 2) { $$('.spot__controls', sp).forEach(function (c) { c.hidden = true; }); return; }
      var box = slides[0].parentElement;
      var go = function (n) {
        i = (n + slides.length) % slides.length;
        var from = box.offsetHeight;
        slides.forEach(function (s, k) { var on = k === i; s.classList.toggle('is-active', on); s.setAttribute('aria-hidden', !on); s.inert = !on; });
        // glide the card height to the new quote instead of jumping
        var to = slides[i].offsetHeight;
        if (from && to && from !== to && !M().reduced) {
          box.style.height = from + 'px'; void box.offsetHeight; box.style.height = to + 'px';
          clearTimeout(box._h); box._h = setTimeout(function () { box.style.height = ''; }, 700);
        }
        dots.forEach(function (d, k) { if (k === i) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
        $$('[data-spot-n]', sp).forEach(function (n) { n.textContent = i + 1; });
      };
      $$('[data-spot-prev]', sp).forEach(function (b) { b.addEventListener('click', function () { go(i - 1); }); });
      $$('[data-spot-next]', sp).forEach(function (b) { b.addEventListener('click', function () { go(i + 1); }); });
      dots.forEach(function (d, k) { d.addEventListener('click', function () { go(k); }); });
      if (M().reduced) return;
      sp.addEventListener('pointerenter', function () { paused = true; }); sp.addEventListener('pointerleave', function () { paused = false; });
      sp.addEventListener('focusin', function () { paused = true; }); sp.addEventListener('focusout', function () { paused = false; });
      if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }).observe(sp);
      setInterval(function () { if (!paused && visible && !document.hidden) go(i + 1); }, (parseInt(sp.getAttribute('data-interval'), 10) || 8) * 1000);
    });
  }

  /* ---------- Deferred embeds: iframes with data-src load when they come within 300px ---------- */
  function initEmbeds(root) {
    $$('iframe[data-src]', root).forEach(function (f) {
      if (f._emb) return; f._emb = true;
      var go = function () {
        if (f.src && f.src !== 'about:blank') return;
        // the wrapper gets .is-loaded once the real page (not the initial about:blank) has loaded
        f.addEventListener('load', function () { if (f.parentElement) f.parentElement.classList.add('is-loaded'); });
        f.src = f.getAttribute('data-src');
      };
      if (!('IntersectionObserver' in window)) return go();
      var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { io.disconnect(); go(); } }, { rootMargin: (f.getAttribute('data-margin') || '300px') + ' 0px' });
      io.observe(f);
    });
  }

  function initSection(root) { initSpotlights(root); initMore(root); initPodPlayers(root); initAccordions(root); initTabs(root); initForms(root); initCarousels(root); initZones(root); initFlips(root); initDecks(root); initPostureScrub(root); initEmbeds(root); }
  XP.initSection = initSection;

  function boot() {
    initMega(); initMobileMenu(); initHours(); initPopup(); initVideo();
    initSection(document);
    document.addEventListener('shopify:section:load', function (e) { initSection(e.target); initHours(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
