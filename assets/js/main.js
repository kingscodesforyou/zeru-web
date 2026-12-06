/* 泽录 Zeru — 官网共享脚本(零依赖) */
(function () {
  "use strict";

  /* 顶栏滚动状态 */
  var header = document.querySelector(".site-header");
  var onScroll = function () {
    if (header) header.classList.toggle("scrolled", window.scrollY > 8);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* 移动端菜单 */
  var toggle = document.querySelector(".nav-toggle");
  var links = document.querySelector(".nav-links");
  if (toggle && links) {
    toggle.addEventListener("click", function () {
      var open = links.classList.toggle("open");
      toggle.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    links.addEventListener("click", function (e) {
      if (e.target.closest("a")) {
        links.classList.remove("open");
        toggle.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  /* 国际版：分层地区/语言检测与非侵入式顶部提示横幅（绝不强制重定向） */
  var BANNER_DISMISS_KEY = "zeru_region_banner_dismissed";
  var PORTAL_LOCALE_KEY = "zeru_portal_locale";

  function getMetaContent(name) {
    var el = document.querySelector('meta[name="' + name + '"]');
    return el ? (el.getAttribute("content") || "").trim() : "";
  }

  function isDismissed() {
    try {
      return Boolean(window.localStorage && window.localStorage.getItem(BANNER_DISMISS_KEY));
    } catch (e) {
      return false;
    }
  }

  function persistDismiss(value) {
    try {
      if (window.localStorage) {
        window.localStorage.setItem(BANNER_DISMISS_KEY, value || "1");
      }
    } catch (e) {}
  }

  function shouldShowRegionBanner() {
    if (getMetaContent("zeru-site-edition") !== "global") return false;
    if (isDismissed()) return false;

    /* 1. 优先读取 Cloudflare / Nginx GeoIP 国家码 */
    var geoCountry = "";
    if (typeof window.__ZERU_COUNTRY__ === "string" && window.__ZERU_COUNTRY__.trim()) {
      geoCountry = window.__ZERU_COUNTRY__.trim().toUpperCase();
    } else {
      geoCountry = getMetaContent("zeru-geo-country").toUpperCase();
    }
    if (geoCountry) {
      return geoCountry === "CN";
    }

    /* 2. 未配置 GeoIP 时，回退为浏览器语言 (zh-*) + 时区 (Asia/Shanghai / Asia/Urumqi) */
    var langs = navigator.languages && navigator.languages.length
      ? Array.prototype.slice.call(navigator.languages)
      : [navigator.language || ""];
    var hasZh = langs.some(function (lang) {
      return /^zh(-|$)/i.test(String(lang || ""));
    });
    var tz = "";
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch (e) {}
    var isCnTz = tz === "Asia/Shanghai" || tz === "Asia/Urumqi";
    return hasZh && isCnTz;
  }

  function resolveGlobalZhPath() {
    var path = window.location.pathname || "/";
    if (path.indexOf("/zh/") === 0 || path === "/zh") {
      return null;
    }
    if (path.indexOf("/docs") === 0) {
      return "/zh/docs/";
    }
    return "/zh/";
  }

  function mountRegionBanner() {
    if (!shouldShowRegionBanner()) return;

    var cnUrl = getMetaContent("zeru-cn-url") || "https://zeru.zhuriver.com";
    var cnDisplayHost = cnUrl.replace(/^https?:\/\//i, "").replace(/\/+$/, "");

    var banner = document.createElement("aside");
    banner.className = "region-banner";
    banner.setAttribute("role", "region");
    banner.setAttribute("aria-label", "Region and language notice");

    var inner = document.createElement("div");
    inner.className = "region-banner-inner";

    var copy = document.createElement("div");
    copy.className = "region-banner-copy";
    var title = document.createElement("strong");
    title.textContent = "你正在访问泽录 Zeru 国际版（账号、授权与云端数据与中国大陆版不互通）";
    var sub = document.createElement("span");
    sub.textContent = "中国大陆版支持微信 / 支付宝付款与短信提醒；国际版以 USD 计价并仅开放邮箱提醒。";
    copy.appendChild(title);
    copy.appendChild(sub);

    var actions = document.createElement("div");
    actions.className = "region-banner-actions";

    var cnLink = document.createElement("a");
    cnLink.className = "region-banner-btn primary";
    cnLink.href = cnUrl;
    cnLink.rel = "noopener";
    cnLink.textContent = "前往中国大陆版 (" + cnDisplayHost + ")";
    cnLink.addEventListener("click", function () {
      persistDismiss("cn");
    });

    var stayZhBtn = document.createElement("button");
    stayZhBtn.type = "button";
    stayZhBtn.className = "region-banner-btn";
    stayZhBtn.textContent = "留在国际版并切换为中文";
    stayZhBtn.addEventListener("click", function () {
      persistDismiss("stay_zh");
      try {
        if (window.localStorage) {
          window.localStorage.setItem(PORTAL_LOCALE_KEY, "zh-CN");
        }
      } catch (e) {}
      var targetZh = resolveGlobalZhPath();
      if (targetZh) {
        window.location.assign(targetZh);
      } else {
        banner.remove();
        document.body.classList.remove("has-region-banner");
      }
    });

    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "region-banner-close";
    closeBtn.setAttribute("aria-label", "关闭地区与语言提示");
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", function () {
      persistDismiss("closed");
      banner.remove();
      document.body.classList.remove("has-region-banner");
    });

    actions.appendChild(cnLink);
    actions.appendChild(stayZhBtn);
    actions.appendChild(closeBtn);

    inner.appendChild(copy);
    inner.appendChild(actions);
    banner.appendChild(inner);

    if (header && header.parentNode) {
      header.parentNode.insertBefore(banner, header.nextSibling);
    } else {
      document.body.insertBefore(banner, document.body.firstChild);
    }
    document.body.classList.add("has-region-banner");
  }

  mountRegionBanner();

  /* 滚动浮现动画 */
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var items = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window) || reduced) {
    items.forEach(function (el) { el.classList.add("in"); });
    return;
  }
  var io = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          io.unobserve(entry.target);
        }
      });
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
  );
  items.forEach(function (el) { io.observe(el); });
})();
