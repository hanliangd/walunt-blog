(() => {
  const root = document.documentElement;
  const themeKey = 'theme';
  let savedTheme = 'light';

  try {
    const stored = localStorage.getItem(themeKey);
    if (stored === 'light' || stored === 'dark') savedTheme = stored;
  } catch (_) {
    // Storage can be unavailable in private or restricted browsing contexts.
  }

  const syncButtons = (theme) => {
    document.querySelectorAll('[data-theme-toggle]').forEach((button) => {
      const targetLabel = theme === 'dark' ? '切换到浅色模式' : '切换到深色模式';
      button.setAttribute('aria-label', targetLabel);
      button.setAttribute('title', targetLabel);
      button.setAttribute('aria-pressed', String(theme === 'dark'));
    });
  };

  const applyTheme = (theme, persist = false) => {
    root.setAttribute('data-theme', theme);
    if (persist) {
      try { localStorage.setItem(themeKey, theme); } catch (_) {}
    }
    syncButtons(theme);
  };

  // 在样式表绘制前就把主题挂上去，避免"先浅色后深色"的闪烁。
  // 这一段必须留在同步路径上：它只读 localStorage + 写一个属性，不依赖 DOM。
  root.setAttribute('data-theme', savedTheme);

  // 兜底按钮：页面自己没有放 [data-theme-toggle] 时，自动挂一个悬浮的圆环按钮，
  // 这样任何页面只要引入 theme-toggle.js 就能切主题，不必改各自的 HTML。
  //
  // ⚠️ 判断必须推迟到 DOM 就绪之后再做。
  // 本文件由 base.html 放在 <head> 里同步执行，那时 <body> 还没解析，
  // 页面自带的按钮（例如 /chat 顶栏的那个）此时还不存在；
  // 若在这里直接查，会把"有自带按钮"的页面误判成"没有"，多注入一个悬浮按钮。
  // 也不能改成"多出来的就 display:none 掉" —— 那是治症状，换个页面又会犯。
  function ensureFallbackButton() {
    if (document.querySelector('[data-theme-toggle]')) return; // 页面自带了，不重复添加
    if (!document.body) return;

    const style = document.createElement('style');
    style.textContent = [
      '.theme-fab{position:fixed;top:84px;right:24px;z-index:9999;width:40px;height:40px;',
      'display:grid;place-items:center;cursor:pointer;border-radius:50%;color:#334155;',
      'border:1px solid rgba(15,23,42,.10);background:rgba(255,255,255,.72);',
      'backdrop-filter:blur(10px);box-shadow:0 2px 12px rgba(15,23,42,.10);',
      'transition:transform .18s ease,background .18s ease;}',
      '.theme-fab:hover{transform:scale(1.08);}',
      '.theme-fab:active{transform:scale(.96);}',
      '.theme-fab .ti{width:18px;height:18px;stroke:currentColor;fill:none;',
      'stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;}',
      '.theme-fab .ti--sun{display:none;}',
      '[data-theme="dark"] .theme-fab{background:rgba(30,36,56,.72);',
      'border-color:rgba(255,255,255,.14);color:#e8eaf6;}',
      '[data-theme="dark"] .theme-fab .ti--moon{display:none;}',
      '[data-theme="dark"] .theme-fab .ti--sun{display:block;}',
    ].join('');
    document.head.appendChild(style);

    const fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'theme-fab';
    fab.setAttribute('data-theme-toggle', '');
    fab.innerHTML =
      '<svg class="ti ti--moon" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M20.2 15.3A8.5 8.5 0 0 1 8.7 3.8 8.5 8.5 0 1 0 20.2 15.3Z"/></svg>' +
      '<svg class="ti ti--sun" viewBox="0 0 24 24" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="3.7"/>' +
      '<path d="M12 2v2.2M12 19.8V22M4.93 4.93l1.56 1.56m11.02 11.02 1.56 1.56' +
      'M2 12h2.2m15.6 0H22M4.93 19.07l-1.56 1.56M17.51 6.49l1.56-1.56"/></svg>';
    document.body.appendChild(fab);
  }

  // 点击是委托在 document 上的，所以后注入的按钮、页面自带的按钮都走同一套逻辑。
  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest('[data-theme-toggle]') : null;
    if (!target) return;
    applyTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true);
  });

  // DOM 就绪后再做两件依赖 DOM 的事：可能补一个兜底按钮、同步按钮的 aria 文案。
  if (document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded',
      () => {
        ensureFallbackButton();
        syncButtons(savedTheme);
      },
      { once: true },
    );
  } else {
    ensureFallbackButton();
    syncButtons(savedTheme);
  }
})();
