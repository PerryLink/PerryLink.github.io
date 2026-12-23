(function () {
  var root = document.documentElement;
  if (!root || !document.body) return;
  var key = 'perrylink-site-theme';
  var isZh = (root.lang || '').toLowerCase().indexOf('zh') === 0;

  function sys() {
    return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  }

  var btn = document.getElementById('theme-toggle');
  if (!btn) {
    btn = document.createElement('button');
    btn.id = 'theme-toggle';
    btn.type = 'button';
    btn.className = 'theme-toggle';
    btn.setAttribute('aria-label', isZh ? '切换明暗主题' : 'Toggle dark or light theme');
    var headerWrap = document.querySelector('header.site .wrap');
    if (headerWrap) {
      headerWrap.appendChild(btn);
    } else {
      btn.style.position = 'fixed';
      btn.style.top = '12px';
      btn.style.right = '14px';
      btn.style.zIndex = '100';
      document.body.appendChild(btn);
    }
  }

  function apply(mode) {
    if (mode === 'dark' || mode === 'light') root.setAttribute('data-theme', mode);
    else root.removeAttribute('data-theme');
    var cur = root.getAttribute('data-theme') || sys();
    btn.textContent = cur === 'dark' ? (isZh ? '浅色' : 'Light') : (isZh ? '深色' : 'Dark');
  }

  var saved = null;
  try { saved = localStorage.getItem(key); } catch (e) {}
  apply(saved);

  btn.addEventListener('click', function () {
    var cur = root.getAttribute('data-theme') || sys();
    var next = cur === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(key, next); } catch (e) {}
    apply(next);
  });
})();
