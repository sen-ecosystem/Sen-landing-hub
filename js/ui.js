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
})();
