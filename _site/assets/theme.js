/* الثيم: كريمي (افتراضي) / غامق / تراكوتا — زرار في الهيدر بيلف بينهم وبيتذكر الاختيار */
(function () {
  var ORDER = ['cream', 'dark', 'terra'];
  var LABELS = { cream: 'كريمي', dark: 'غامق', terra: 'تراكوتا' };

  function read() {
    try { return localStorage.getItem('mk_theme'); } catch (e) { return null; }
  }
  function save(v) {
    try { localStorage.setItem('mk_theme', v); } catch (e) {}
  }
  function systemPref() {
    try {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'cream';
    } catch (e) { return 'cream'; }
  }

  var asked = null;
  try { asked = new URLSearchParams(location.search).get('theme'); } catch (e) {}
  if (asked === 'cream' || asked === 'dark' || asked === 'terra') save(asked);

  var theme = asked && ORDER.indexOf(asked) > -1 ? asked : (read() || systemPref());
  if (ORDER.indexOf(theme) < 0) theme = 'cream';

  function apply(t) {
    document.documentElement.setAttribute('data-theme', t);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', t === 'cream' ? '#F2E8D4' : t === 'dark' ? '#2A201A' : '#7C4225');
    }
    var btn = document.querySelector('[data-theme-toggle]');
    if (btn) {
      var next = ORDER[(ORDER.indexOf(t) + 1) % ORDER.length];
      btn.setAttribute('aria-label', 'الثيم الحالي: ' + LABELS[t] + ' — دوس لتغييره لـ' + LABELS[next]);
      btn.setAttribute('title', 'الثيم: ' + LABELS[t]);
    }
  }

  apply(theme);

  document.addEventListener('DOMContentLoaded', function () {
    apply(document.documentElement.getAttribute('data-theme') || theme);
    var btn = document.querySelector('[data-theme-toggle]');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var cur = document.documentElement.getAttribute('data-theme') || 'cream';
      var next = ORDER[(ORDER.indexOf(cur) + 1) % ORDER.length];
      save(next);
      apply(next);
    });
  });

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js').catch(function () {});
    });
  }
})();
