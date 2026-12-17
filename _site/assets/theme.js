/* الثيم: كريمي افتراضي، والغامق متاح بـ ?theme=dark */
(function () {
  var DEFAULT_THEME = 'cream'; // ← المكان الوحيد لتغيير الافتراضي
  var asked = null;
  try {
    asked = new URLSearchParams(location.search).get('theme');
  } catch (e) {}
  if (asked === 'cream' || asked === 'dark') {
    try { localStorage.setItem('mk_theme', asked); } catch (e) {}
  }
  var stored = null;
  try { stored = localStorage.getItem('mk_theme'); } catch (e) {}
  var theme = asked === 'cream' || asked === 'dark' ? asked : (stored || DEFAULT_THEME);
  document.documentElement.setAttribute('data-theme', theme);
})();
