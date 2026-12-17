/**
 * 官网 Features 板块「真实产品界面」演示挂载脚本（经典脚本，随页面 defer 加载）。
 *
 * 责任分工:
 *   - 每块演示是一个 iframe，里面跑的是真实产品代码与产品自己的 styles.css
 *     (见 assets/showcase/showcase/frame.html)。本文件不画任何界面;
 *   - 进入视口才加载界面代码,并把 iframe 等比缩放到容器宽度;
 *   - 没有真实窗口支撑的桌面能力(浮窗、系统提醒、老板键)在 HTML 里就是普通文字,
 *     这里也不会为它渲染任何东西。
 *
 * 产物位置：assets/showcase/（由 ZRNote 的 pnpm showcase:sync 生成）
 */
(function () {
  'use strict';

  var MOUNTED = false;

  /**
   * 产品演示运行时。注意：不能直接取 document.currentScript.src ——
   * /en/ 子目录页面里的相对路径会被解析成 /en/assets/showcase/...（404），
   * 而运行时只有站点根目录一份，所以按站点根拼接，并回退到当前站的相对路径。
   */
  function runtimeUrl() {
    var script = document.querySelector('script[src$="assets/js/showcase.js"]');
    if (!script || !script.src) {
      script = document.currentScript;
    }
    if (!script || !script.src) {
      return new URL('assets/showcase/showcase.js', location.href).href;
    }
    // 形如 https://site/assets/js/showcase.js 或 /en/assets/js/showcase.js
    return script.src.replace(/assets\/js\/showcase\.js$/, 'assets/showcase/showcase.js');
  }

  /* 容器宽度变化时同步缩放:iframe 内是 1180px 的"桌面窗口" */
  function watchScale(stage) {
    var apply = function () {
      var w = parseFloat(getComputedStyle(stage).getPropertyValue('--zr-w')) || 1180;
      stage.style.setProperty('--zr-scale', String(stage.clientWidth / w || 1));
    };
    apply();
    if (window.ResizeObserver) {
      new ResizeObserver(apply).observe(stage);
    } else {
      window.addEventListener('resize', apply, { passive: true });
    }
  }

  function mountAll() {
    if (!window.ZeruShowcase || MOUNTED) return;
    MOUNTED = true;

    var stages = document.querySelectorAll('[data-showcase]');
    var locale = /^en/i.test(document.documentElement.lang || '') ? 'en' : 'zh-CN';

    for (var i = 0; i < stages.length; i += 1) {
      try {
        window.ZeruShowcase.mount(stages[i], {
          demo: stages[i].getAttribute('data-showcase'),
          noteId: stages[i].getAttribute('data-note-id') || undefined,
          locale: locale,
          lazy: true,
        });
        watchScale(stages[i]);
      } catch (err) {
        if (window.console) console.warn('[Zeru showcase] mount failed', err);
      }
    }
  }

  /* 模块脚本的 onload 在某些浏览器里不保证触发，加一道轮询兜底 */
  function waitForRuntime(attempt) {
    if (window.ZeruShowcase) {
      mountAll();
      return;
    }
    if (attempt > 120) return;
    window.setTimeout(function () {
      waitForRuntime(attempt + 1);
    }, 50);
  }

  /**
   * 加载产品演示运行时。
   * 这里的脚本虽然是 <script defer>（经典脚本），但站点其它模块可能已经
   * 覆盖了 window.ZeruShowcase —— 用 type="module" 动态插入最稳妥，
   * 且模块默认按站点根路径解析相对依赖。
   */
  function load() {
    var s = document.createElement('script');
    s.type = 'module';
    s.src = runtimeUrl();
    s.onload = mountAll;
    s.onerror = function () {
      /* 加载失败：保留占位，官网其它内容不受影响 */
    };
    document.head.appendChild(s);
    waitForRuntime(0);
  }

  function init() {
    var first = document.querySelector('[data-showcase]');
    if (!first) return;
    if (!('IntersectionObserver' in window)) {
      load();
      return;
    }
    /* 还没滚到 Features 就不下载界面代码 */
    var gate = new IntersectionObserver(
      function (entries) {
        if (
          entries.some(function (e) {
            return e.isIntersecting;
          })
        ) {
          gate.disconnect();
          load();
        }
      },
      { rootMargin: '600px 0px' },
    );
    gate.observe(first);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
