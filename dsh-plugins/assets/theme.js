(function () {
  var key = 'dsh-plugins-theme';
  var root = document.documentElement;
  var sys = function () {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  };
  var btn = document.getElementById('theme-toggle');
  if (!btn) {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'theme-toggle';
    btn.className = 'theme-toggle';
    btn.setAttribute('aria-label', 'Toggle dark mode');
    var header = document.querySelector('header.top');
    if (header) header.appendChild(btn);
    else {
      btn.style.cssText = 'position:fixed;top:14px;right:16px;z-index:100;';
      document.body.appendChild(btn);
    }
  }
  function apply(mode) {
    if (mode === 'dark' || mode === 'light') root.setAttribute('data-theme', mode);
    else root.removeAttribute('data-theme');
    var cur = root.getAttribute('data-theme') || sys();
    btn.textContent = cur === 'dark' ? '☀️ Light' : '🌙 Dark';
  }
  try { apply(localStorage.getItem(key)); } catch (e) { apply(null); }
  btn.addEventListener('click', function () {
    var cur = root.getAttribute('data-theme') || sys();
    var next = cur === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(key, next); } catch (e) {}
    apply(next);
  });
})();
