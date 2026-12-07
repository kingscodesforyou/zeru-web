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
    var btn = document.querySelector('[data-download-btn="primary"]');
    if (!btn) return;
    var labelEl = btn.querySelector("[data-download-label]") || btn;

    var RELEASES_BASE = "https://github.com/kingscodesforyou/zeru-download/releases";
    var DOWNLOAD_TARGETS = {
      windows: {
        available: true,
        url: RELEASES_BASE + "/latest/download/Zeru-CN-Setup-win-x64.exe",
        labelZh: "立即下载 Windows 版",
        labelEn: "Download for Windows",
      },
      macos_arm64: {
        available: false,
        url: RELEASES_BASE + "/latest/download/Zeru-macOS-arm64.dmg",
        labelZh: "macOS (Apple Silicon) 即将发布 · 查看 Releases",
        labelEn: "macOS (Apple Silicon) coming soon · View Releases",
      },
      macos_x64: {
        available: false,
        url: RELEASES_BASE + "/latest/download/Zeru-macOS-x64.dmg",
        labelZh: "macOS (Intel) 即将发布 · 查看 Releases",
        labelEn: "macOS (Intel) coming soon · View Releases",
      },
      linux: {
        available: false,
        url: RELEASES_BASE + "/latest/download/Zeru-Linux-x64.AppImage",
        labelZh: "Linux 版即将发布 · 查看 Releases",
        labelEn: "Linux coming soon · View Releases",
      },
      fallback: {
        available: false,
        url: RELEASES_BASE,
        labelZh: "查看桌面端全部版本 (Releases)",
        labelEn: "View Desktop Releases",
      },
    };

    var isEn = /^en\b/i.test(document.documentElement.lang || "");

    function applyPlatform(key) {
      var target = DOWNLOAD_TARGETS[key] || DOWNLOAD_TARGETS.fallback;
      if (target.available) {
        btn.setAttribute("href", target.url);
        btn.removeAttribute("rel");
      } else {
        btn.setAttribute("href", RELEASES_BASE);
        btn.setAttribute("rel", "noopener");
      }
      labelEl.textContent = isEn ? target.labelEn : target.labelZh;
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

    var detected = detectPlatformSync();
    applyPlatform(detected);

    if (
      detected === "macos_arm64" &&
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
