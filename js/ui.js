/* SEN TEW — ui.js : thème clair/sombre (préférence enregistrée ou système). Léger, sans dépendance. */
(function () {
  'use strict';
  var KEY = 'sen_site_theme';
  function saved() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function systemDark() {
    try { return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches; }
    catch (e) { return false; }
  }
  function apply(theme) {
    var dark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    if (document.body) {
      document.body.classList.toggle('dark-mode', dark);
      document.body.classList.toggle('light-mode', !dark);
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#1c1c1e' : '#f5f5f7');
  }
  var initial = saved();
  if (initial !== 'dark' && initial !== 'light') initial = systemDark() ? 'dark' : 'light';
  apply(initial);

  document.addEventListener('DOMContentLoaded', function () {
    var current = saved();
    apply(current === 'dark' || current === 'light' ? current : (systemDark() ? 'dark' : 'light'));
  });

  try {
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      var onChange = function () {
        var s = saved();
        if (s !== 'dark' && s !== 'light') apply(mq.matches ? 'dark' : 'light');
      };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
  } catch (e) {}

  /* ---- Filet de lisibilité du mode sombre ----
     Corrige à l'exécution ce que les feuilles de page laissent en clair :
     1) surfaces claires -> surface sombre (teinte conservée pour les encadrés colorés) ;
     2) texte dont le contraste contre son fond réel est sous 4.5:1 (3:1 en grand texte)
        -> éclairci ou assombri dans sa propre teinte jusqu'au seuil lisible.
     Ne s'applique qu'en thème sombre ; tout est restauré en thème clair. */
  var darkFix = (function () {
    var active = false, scheduled = false, observer = null;
    function parse(c) {
      if (!c) return null;
      var m = String(c).match(/rgba?\(([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s\/]+([\d.]+))?\)/);
      if (!m) return null;
      return [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]), m[4] === undefined ? 1 : parseFloat(m[4])];
    }
    function blend(fg, bg) {
      var a = fg[3];
      return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a), 1];
    }
    function lum(c) {
      function f(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
    }
    function ratio(a, b) {
      var l1 = lum(a), l2 = lum(b);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }
    function toHsl(c) {
      var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
      var mx = Math.max(r, g, b), mn = Math.min(r, g, b), h = 0, s = 0, l = (mx + mn) / 2;
      if (mx !== mn) {
        var d = mx - mn;
        s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
        if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
        else if (mx === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
        h /= 6;
      }
      return { h: h, s: s, l: l };
    }
    function fromHsl(h, s, l) {
      function hue(p, q, t) {
        if (t < 0) t += 1; if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
      }
      var r, g, b;
      if (s === 0) { r = g = b = l; }
      else {
        var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        var p = 2 * l - q;
        r = hue(p, q, h + 1 / 3); g = hue(p, q, h); b = hue(p, q, h - 1 / 3);
      }
      return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
    }
    function rgb(c) { return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')'; }
    function visible(el) {
      var cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
      var r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }
    function remember(el, prop) {
      if (!el.__uiDark) el.__uiDark = {};
      if (!(prop in el.__uiDark)) el.__uiDark[prop] = { v: el.style.getPropertyValue(prop), p: el.style.getPropertyPriority(prop) };
      el.setAttribute('data-ui-darkbaked', '1');
    }
    function effectiveBg(el) {
      var layers = [], cur = el;
      while (cur && cur.nodeType === 1) {
        var cs = getComputedStyle(cur);
        var bg = parse(cs.backgroundColor);
        if (bg && bg[3] > 0) { layers.push(bg); if (bg[3] >= 0.999) break; }
        cur = cur.parentElement;
      }
      var base = [0, 0, 0, 1];
      for (var i = layers.length - 1; i >= 0; i--) base = blend(layers[i], base);
      return base;
    }
    function darkenSurfaces() {
      var all = document.querySelectorAll('body *');
      for (var i = 0; i < all.length; i++) {
        var el = all[i], tag = el.tagName;
        if (tag === 'IMG' || tag === 'SVG' || tag === 'CANVAS' || tag === 'VIDEO' || tag === 'IFRAME' || tag === 'PATH' || tag === 'SCRIPT' || tag === 'STYLE') continue;
        if (el.closest('svg')) continue;
        var cn = typeof el.className === 'string' ? el.className : '';
        if (/(^|\s)(qr-frame|qrbox|skip|tog)(\s|$)/.test(cn)) continue;
        if (!visible(el)) continue;
        var cs = getComputedStyle(el);
        if (cs.backgroundImage && cs.backgroundImage !== 'none') continue;
        var bg = parse(cs.backgroundColor);
        if (!bg || bg[3] < 0.4) continue;
        var src = bg[3] < 0.999 ? blend(bg, effectiveBg(el.parentElement || el)) : bg;
        if (lum(src) < 0.5) continue;
        var r = el.getBoundingClientRect();
        if (r.width < 8 || r.height < 8) continue;
        var hsl = toHsl(bg);
        var nb;
        if (hsl.s < 0.18) nb = [28, 28, 30];
        else nb = fromHsl(hsl.h, Math.min(hsl.s, 0.45), 0.18);
        remember(el, 'background-color');
        el.style.setProperty('background-color', rgb(nb), 'important');
        var bc = parse(cs.borderTopColor);
        if (bc && bc[3] > 0.1 && lum(bc) > 0.55) {
          remember(el, 'border-color');
          el.style.setProperty('border-color', 'rgba(255,255,255,.14)', 'important');
        }
      }
    }
    function cRatio(c, bg, alpha) {
      return ratio(blend([c[0], c[1], c[2], alpha], bg), bg);
    }
    function lightenTo(hsl, bg, need, alpha) {
      var lo = hsl.l, hi = 1, c, r;
      for (var k = 0; k < 14; k++) {
        var mid = (lo + hi) / 2;
        c = fromHsl(hsl.h, Math.min(hsl.s, 0.85), mid);
        r = cRatio(c, bg, alpha);
        if (r >= need + 0.12) hi = mid; else lo = mid;
      }
      c = fromHsl(hsl.h, Math.min(hsl.s, 0.85), hi);
      return { c: c, r: cRatio(c, bg, alpha), d: hi - hsl.l };
    }
    function darkenTo(hsl, bg, need, alpha) {
      var lo = 0, hi = hsl.l, c, r;
      for (var k = 0; k < 14; k++) {
        var mid = (lo + hi) / 2;
        c = fromHsl(hsl.h, Math.min(hsl.s, 0.85), mid);
        r = cRatio(c, bg, alpha);
        if (r >= need + 0.12) lo = mid; else hi = mid;
      }
      c = fromHsl(hsl.h, Math.min(hsl.s, 0.85), lo);
      return { c: c, r: cRatio(c, bg, alpha), d: hsl.l - lo };
    }
    function fixTexts() {
      var all = document.querySelectorAll('body *');
      for (var i = 0; i < all.length; i++) {
        var el = all[i], tag = el.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'OPTION' || tag === 'BR' || tag === 'TITLE') continue;
        if (el.closest('svg')) continue;
        var own = '';
        for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3) own += n.textContent;
        own = own.replace(/\s+/g, ' ').trim();
        if (!own) continue;
        if (!visible(el)) continue;
        var cs = getComputedStyle(el);
        var fg = parse(cs.color);
        if (!fg) continue;
        var op = 1, cur = el;
        while (cur && cur.nodeType === 1) { var o = parseFloat(getComputedStyle(cur).opacity); if (!isNaN(o)) op *= o; cur = cur.parentElement; }
        if (op <= 0.05) continue;
        var bg = effectiveBg(el);
        if (cs.backgroundImage && cs.backgroundImage !== 'none') continue;
        var shown = blend([fg[0], fg[1], fg[2], fg[3] * op], bg);
        var fs = parseFloat(cs.fontSize) || 14, fw = parseInt(cs.fontWeight, 10) || 400;
        var need = (fs >= 24 || (fs >= 18.66 && fw >= 700)) ? 3 : 4.5;
        if (ratio(shown, bg) >= need) continue;
        var alpha = Math.max(0.05, op);
        var hsl = toHsl(fg);
        var up = lightenTo(hsl, bg, need, alpha);
        var down = darkenTo(hsl, bg, need, alpha);
        var pick = (up.r >= down.r) ? up : down;
        if (up.r >= need + 0.12 && down.r >= need + 0.12) pick = (up.d <= down.d) ? up : down;
        if (pick.r >= ratio(shown, bg)) {
          remember(el, 'color');
          el.style.setProperty('color', rgb(pick.c), 'important');
        }
      }
    }
    function restoreAll() {
      var els = document.querySelectorAll('[data-ui-darkbaked]');
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        if (el.__uiDark) {
          for (var prop in el.__uiDark) {
            var o = el.__uiDark[prop];
            if (o.v) el.style.setProperty(prop, o.v, o.p); else el.style.removeProperty(prop);
          }
          try { delete el.__uiDark; } catch (e) { el.__uiDark = null; }
        }
        el.removeAttribute('data-ui-darkbaked');
      }
    }
    function isDark() {
      return document.documentElement.getAttribute('data-theme') === 'dark' || (document.body && document.body.classList.contains('dark-mode'));
    }
    function run() {
      if (!isDark()) { restoreAll(); return; }
      darkenSurfaces();
      fixTexts();
    }
    function schedule() {
      if (scheduled) return;
      scheduled = true;
      setTimeout(function () { scheduled = false; try { run(); } catch (e) {} }, 90);
    }
    function start() {
      run();
      setTimeout(run, 350);
      setTimeout(run, 1100);
      if (window.MutationObserver && !observer) {
        observer = new MutationObserver(function () { if (isDark()) schedule(); else if (document.querySelector('[data-ui-darkbaked]')) restoreAll(); });
        observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'open', 'data-theme'] });
      }
    }
    return { run: run, schedule: schedule, start: start, restore: restoreAll };
  })();
  window.uiDarkFix = darkFix;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', darkFix.start);
  } else {
    darkFix.start();
  }
  window.addEventListener('load', function () { darkFix.schedule(); });

})();
