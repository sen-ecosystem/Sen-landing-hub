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

  /* ---- Filet de lisibilité (clair et sombre) ----
     Corrige à l'exécution ce que les feuilles de page laissent illisible :
     1) en mode sombre : surfaces claires (couleur unie ou dégradé clair) -> surface sombre ;
     2) dans les deux thèmes : surface dégradée dont le texte échoue -> aplat de la même
        teinte assez foncé (ou clair) pour que le texte passe ;
     3) dans les deux thèmes : texte dont le contraste réel contre son fond (couleurs
        unies et dégradés, images exclues) est sous 4.5:1 (3:1 en grand texte)
        -> éclairci ou assombri dans sa propre teinte jusqu'au seuil lisible.
     Ne touche jamais un texte posé sur une image de fond. Tout est restauré avant
     d'être réappliqué quand le thème change. */
  var darkFix = (function () {
    var scheduled = false, observer = null, lastDark = null, lateTimer = null;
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
    function isDark() {
      return document.documentElement.getAttribute('data-theme') === 'dark' || (document.body && document.body.classList.contains('dark-mode'));
    }
    function gradStops(img) {
      if (!img || img === 'none' || img.indexOf('gradient(') < 0) return null;
      var re = /rgba?\([^)]+\)/g, m, out = [];
      while ((m = re.exec(img))) { var c = parse(m[0]); if (c) out.push(c); }
      if (!out.length) return null;
      for (var i = 0; i < out.length; i++) if (out[i][3] < 0.99) return null; /* voile décoratif / flèche : pas une surface */
      return out;
    }
    function hasUrl(img) { return !!img && img.indexOf('url(') >= 0; }
    function bgInfo(el) {
      var layers = [], cur = el, img = false;
      while (cur && cur.nodeType === 1) {
        var cs = getComputedStyle(cur);
        var bi = cs.backgroundImage;
        if (hasUrl(bi)) img = true;
        layers.push({ bg: parse(cs.backgroundColor), g: gradStops(bi) });
        cur = cur.parentElement;
      }
      var cands = [isDark() ? [0, 0, 0, 1] : [255, 255, 255, 1]];
      for (var i = layers.length - 1; i >= 0; i--) {
        var L = layers[i];
        if (L.bg && L.bg[3] > 0) {
          var n1 = [];
          for (var a = 0; a < cands.length; a++) n1.push(blend(L.bg, cands[a]));
          cands = n1;
        }
        if (L.g) {
          var next = [];
          for (var s = 0; s < L.g.length; s++) for (var k = 0; k < cands.length; k++) next.push(blend(L.g[s], cands[k]));
          if (next.length) {
            var seen = {}, dd = [];
            for (var q = 0; q < next.length; q++) { var key = next[q].slice(0, 3).map(Math.round).join(','); if (!seen[key]) { seen[key] = 1; dd.push(next[q]); } if (dd.length > 12) break; }
            cands = dd;
          }
        }
      }
      return { cands: cands, img: img };
    }
    function worst(color, alpha, cands) {
      var w = 99;
      for (var i = 0; i < cands.length; i++) {
        var shown = blend([color[0], color[1], color[2], alpha], cands[i]);
        var r = ratio(shown, cands[i]);
        if (r < w) w = r;
      }
      return w;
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
    function darkSurfaceFrom(bg) {
      var hsl = toHsl(bg);
      if (hsl.s < 0.18) return [28, 28, 30];
      return fromHsl(hsl.h, Math.min(hsl.s, 0.45), 0.18);
    }
    /* 1) Mode sombre : surfaces claires (unies ou dégradées) -> surface sombre */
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
        var g = gradStops(cs.backgroundImage);
        if (g) {
          var gLight = 0;
          for (var x = 0; x < g.length; x++) if (lum(g[x]) > 0.5) gLight++;
          if (gLight === g.length) {
            var r0 = el.getBoundingClientRect();
            if (r0.width >= 8 && r0.height >= 8) {
              var d0 = darkSurfaceFrom(g[0]);
              remember(el, 'background-image');
              remember(el, 'background-color');
              el.style.setProperty('background-image', 'none', 'important');
              el.style.setProperty('background-color', rgb(d0), 'important');
            }
          }
          continue;
        }
        if (cs.backgroundImage && cs.backgroundImage !== 'none') continue;
        var bg = parse(cs.backgroundColor);
        if (!bg || bg[3] < 0.4) continue;
        var src = bg[3] < 0.999 ? blend(bg, effectiveBg(el.parentElement || el)) : bg;
        if (lum(src) < 0.5) continue;
        var r = el.getBoundingClientRect();
        if (r.width < 8 || r.height < 8) continue;
        remember(el, 'background-color');
        el.style.setProperty('background-color', rgb(darkSurfaceFrom(bg)), 'important');
        var bc = parse(cs.borderTopColor);
        if (bc && bc[3] > 0.1 && lum(bc) > 0.55) {
          remember(el, 'border-color');
          el.style.setProperty('border-color', 'rgba(255,255,255,.14)', 'important');
        }
      }
    }
    /* 2) Surface dégradée dont le texte échoue -> aplat de même teinte assez contrasté */
    function ownText(el) {
      var own = '';
      for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3) own += n.textContent;
      own = own.replace(/\s+/g, ' ').trim();
      if (!own) return '';
      if (!/[A-Za-z0-9\u00C0-\u024F]/.test(own)) return '';
      return own;
    }
    function textSpecOf(el) {
      var cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return null;
      if (cs.backgroundClip === 'text' || cs.webkitBackgroundClip === 'text') return null;
      if (cs.color === 'rgba(0, 0, 0, 0)') return null;
      if (!ownText(el)) return null;
      var fg = parse(cs.color);
      if (!fg) return null;
      var op = 1, cur = el;
      while (cur && cur.nodeType === 1) { var o = parseFloat(getComputedStyle(cur).opacity); if (!isNaN(o)) op *= o; cur = cur.parentElement; }
      if (op <= 0.05) return null;
      var fs = parseFloat(cs.fontSize) || 14, fw = parseInt(cs.fontWeight, 10) || 400;
      var need = (fs >= 24 || (fs >= 18.66 && fw >= 700)) ? 3 : 4.5;
      return { c: fg, alpha: Math.max(0.05, fg[3] * op), op: Math.max(0.05, op), need: need };
    }
    function fixGradientSurfaces() {
      var all = document.querySelectorAll('body *');
      for (var i = 0; i < all.length; i++) {
        var el = all[i], tag = el.tagName;
        if (tag === 'IMG' || tag === 'SVG' || tag === 'CANVAS' || tag === 'VIDEO' || tag === 'IFRAME' || tag === 'PATH' || tag === 'SCRIPT' || tag === 'STYLE') continue;
        if (el.closest('svg')) continue;
        if (!visible(el)) continue;
        var cs = getComputedStyle(el);
        var g = gradStops(cs.backgroundImage);
        if (!g || g.length < 2) continue;
        var rect = el.getBoundingClientRect();
        if (rect.width < 20 || rect.height < 14) continue;
        var specs = [], own = textSpecOf(el);
        if (own) specs.push(own);
        var desc = el.querySelectorAll('*');
        for (var j = 0; j < desc.length; j++) {
          var sp = textSpecOf(desc[j]);
          if (!sp) continue;
          /* texte posé sur son propre fond (bouton, pastille) : traité séparément */
          var covered = false, anc = desc[j];
          while (anc && anc !== el) {
            var acs = getComputedStyle(anc), ab = parse(acs.backgroundColor);
            if ((ab && ab[3] > 0.1) || gradStops(acs.backgroundImage)) { covered = true; break; }
            anc = anc.parentElement;
          }
          if (!covered) specs.push(sp);
        }
        if (!specs.length) continue;
        var bad = false;
        for (var b = 0; b < specs.length; b++) if (worst(specs[b].c, specs[b].alpha, g) < specs[b].need) { bad = true; break; }
        if (!bad) continue;
        /* Aplat de la même teinte : on parcourt la luminosité et on garde la plus proche
           de la luminosité moyenne du dégradé qui fait passer tous les textes. */
        var hmax = toHsl(g[0]), maxLum = lum(g[0]), lsum = 0;
        for (var t = 0; t < g.length; t++) { var ht = toHsl(g[t]); lsum += ht.l; if (lum(g[t]) > maxLum) { maxLum = lum(g[t]); hmax = ht; } }
        var avgL = lsum / g.length, best = null;
        for (var k = 8; k <= 96; k++) {
          var L = k / 100, c = fromHsl(hmax.h, Math.min(hmax.s, 0.85), L), ok = true;
          for (var m = 0; m < specs.length; m++) if (worst(specs[m].c, specs[m].alpha, [c]) < specs[m].need + 0.12) { ok = false; break; }
          if (ok && (!best || Math.abs(L - avgL) < Math.abs(best.L - avgL))) best = { c: c, L: L };
        }
        if (!best) continue;
        remember(el, 'background-image');
        remember(el, 'background-color');
        el.style.setProperty('background-image', 'none', 'important');
        el.style.setProperty('background-color', rgb(best.c), 'important');
      }
    }
    /* 3) Texte : contraste porté au seuil dans sa propre teinte */
    function fixTexts() {
      var all = document.querySelectorAll('body *');
      for (var i = 0; i < all.length; i++) {
        var el = all[i], tag = el.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'OPTION' || tag === 'BR' || tag === 'TITLE') continue;
        if (el.closest('svg')) continue;
        var sp = textSpecOf(el);
        if (!sp) continue;
        if (!visible(el)) continue;
        var cs = getComputedStyle(el);
        var info = bgInfo(el);
        if (info.img) continue;
        if (worst(sp.c, sp.alpha, info.cands) >= sp.need) continue;
        var hsl = toHsl(sp.c), target = sp.need + 0.12, a = sp.op;
        var up = null, down = null, c, mid, lo, hi;
        /* éclaircir */
        lo = hsl.l; hi = 1;
        c = fromHsl(hsl.h, Math.min(hsl.s, 0.85), 1);
        if (worst(c, a, info.cands) >= target) {
          for (var k1 = 0; k1 < 16; k1++) { mid = (lo + hi) / 2; c = fromHsl(hsl.h, Math.min(hsl.s, 0.85), mid); if (worst(c, a, info.cands) >= target) hi = mid; else lo = mid; }
          c = fromHsl(hsl.h, Math.min(hsl.s, 0.85), hi);
          up = { c: c, r: worst(c, a, info.cands), d: hi - hsl.l };
        }
        /* assombrir */
        lo = 0; hi = hsl.l;
        c = fromHsl(hsl.h, Math.min(hsl.s, 0.85), 0);
        if (worst(c, a, info.cands) >= target) {
          for (var k2 = 0; k2 < 16; k2++) { mid = (lo + hi) / 2; c = fromHsl(hsl.h, Math.min(hsl.s, 0.85), mid); if (worst(c, a, info.cands) >= target) lo = mid; else hi = mid; }
          c = fromHsl(hsl.h, Math.min(hsl.s, 0.85), lo);
          down = { c: c, r: worst(c, a, info.cands), d: hsl.l - lo };
        }
        var pick = null;
        if (up && down) pick = (up.d <= down.d) ? up : down;
        else pick = up || down;
        if (pick && pick.r >= sp.need) {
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
    function run() {
      var dark = isDark();
      if (lastDark !== null && lastDark !== dark) restoreAll();
      lastDark = dark;
      if (dark) darkenSurfaces();
      fixGradientSurfaces();
      fixTexts();
    }
    function schedule() {
      if (!scheduled) {
        scheduled = true;
        setTimeout(function () { scheduled = false; try { run(); } catch (e) {} }, 90);
      }
      /* second passage une fois les animations d'apparition terminées */
      clearTimeout(lateTimer);
      lateTimer = setTimeout(function () { try { run(); } catch (e) {} }, 750);
    }
    function start() {
      run();
      setTimeout(run, 350);
      setTimeout(run, 1100);
      try {
        document.addEventListener('animationend', schedule, true);
        document.addEventListener('transitionend', schedule, true);
      } catch (e) {}
      if (window.MutationObserver && !observer) {
        observer = new MutationObserver(function () { schedule(); });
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
