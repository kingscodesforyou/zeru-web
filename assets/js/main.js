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


  /* 自动识别用户系统并匹配对应安装包直链 */
  function setupDownloadSelector() {
    var btns = Array.prototype.slice.call(document.querySelectorAll("[data-download-btn]"));
    if (btns.length === 0) return;

    var PLATFORM_LABELS = {
      windows: { zh: "下载 Windows 版", en: "Download for Windows" },
      macos_arm64: { zh: "下载 macOS 版", en: "Download for macOS" },
      macos_x64: { zh: "下载 macOS (Intel) 版", en: "Download for macOS (Intel)" },
      linux: { zh: "下载 Linux 版", en: "Download for Linux" },
      fallback: { zh: "下载桌面版", en: "Download Desktop" },
    };

    var URL_ATTRS = {
      windows: "data-url-windows",
      macos_arm64: "data-url-macos-arm64",
      macos_x64: "data-url-macos-x64",
      linux: "data-url-linux",
      fallback: "data-url-windows",
    };

    var isEn = /^en\b/i.test(document.documentElement.lang || "");
    var dynamicUrlsByBtn = new Array(btns.length);
    var currentPlatform = detectPlatformSync();

    function extractPlatformUrlsFromRelease(release) {
      var assets = release && Array.isArray(release.assets) ? release.assets : [];
      var map = {};
      assets.forEach(function (asset) {
        var name = String((asset && asset.name) || "");
        var url = String((asset && asset.browser_download_url) || "");
        if (!name || !url) return;
        if (/^zeru[-_]?cn.*(?:x64-setup|setup-win-x64)\.exe$/i.test(name)) {
          map.windows = url;
        } else if (/^zeru[-_]?cn.*(?:aarch64|arm64).*\.dmg$/i.test(name)) {
          map.macos_arm64 = url;
        } else if (/^zeru[-_]?cn.*(?:x64|x86_64).*\.dmg$/i.test(name)) {
          map.macos_x64 = url;
        } else if (/^zeru[-_]?cn.*(?:amd64|x86_64|x64).*\.AppImage$/i.test(name)) {
          map.linux = url;
        }
      });
      return map;
    }

    function resolveBtnUrl(btn, idx, key) {
      var dynamicMap = dynamicUrlsByBtn[idx];
      var lookupKey = key === "fallback" ? "windows" : key;
      if (dynamicMap && dynamicMap[lookupKey]) {
        return dynamicMap[lookupKey];
      }
      var attr = URL_ATTRS[key] || URL_ATTRS.fallback;
      return btn.getAttribute(attr) || btn.getAttribute("data-url-windows") || "";
    }

    function applyPlatform(key) {
      currentPlatform = key;
      var labels = PLATFORM_LABELS[key] || PLATFORM_LABELS.fallback;
      btns.forEach(function (btn, idx) {
        var url = resolveBtnUrl(btn, idx, key);
        if (url) {
          btn.setAttribute("href", url);
          btn.removeAttribute("rel");
        }
        var labelEl = btn.querySelector("[data-download-label]");
        if (labelEl) {
          labelEl.textContent = isEn ? labels.en : labels.zh;
        }
      });
    }

    function detectPlatformSync() {
      var uaData = navigator.userAgentData;
      var platform = (uaData && uaData.platform) || navigator.platform || "";
      var ua = navigator.userAgent || "";

      if (uaData && uaData.mobile) return "fallback";
      if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return "fallback";

      if (/Win/i.test(platform) || /Windows/i.test(ua)) return "windows";
      if (/Mac/i.test(platform) || /Macintosh|Mac OS X/i.test(ua)) {
        return "macos_arm64";
      }
      if (/Linux|X11/i.test(platform) || /Linux/i.test(ua)) return "linux";
      return "fallback";
    }

    applyPlatform(currentPlatform);

    if (
      currentPlatform === "macos_arm64" &&
      navigator.userAgentData &&
      typeof navigator.userAgentData.getHighEntropyValues === "function"
    ) {
      navigator.userAgentData
        .getHighEntropyValues(["architecture"])
        .then(function (hints) {
          if (hints && hints.architecture === "x86") {
            applyPlatform("macos_x64");
          }
        })
        .catch(function () {});
    }

    if (typeof fetch === "function") {
      btns.forEach(function (btn, idx) {
        var apiUrl = btn.getAttribute("data-release-api");
        if (!apiUrl) return;
        fetch(apiUrl, { headers: { Accept: "application/json" } })
          .then(function (res) {
            if (!res || !res.ok) return null;
            return res.json();
          })
          .then(function (release) {
            if (!release) return;
            var map = extractPlatformUrlsFromRelease(release);
            if (Object.keys(map).length > 0) {
              dynamicUrlsByBtn[idx] = map;
              applyPlatform(currentPlatform);
            }
          })
          .catch(function () {});
      });
    }
  }

  setupDownloadSelector();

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
