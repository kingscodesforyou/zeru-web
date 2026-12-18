/* Zeru 官网共享脚本（零依赖）
 * 1) 旧版页面（en / global / docs / legal）继续使用：.site-header、.nav-toggle、.nav-links、.reveal
 * 2) 下载按钮按系统匹配安装包直链（保持原有逻辑与测试契约）
 * 3) 新版页面交互：.z-header 顶栏、.z-burger 移动菜单、.z-reveal 浮现、
 *    [data-tabs] 视图切换、[data-ai-demo] AI 演示步骤、Hero 主视觉轻微视差
 */
(function () {
  "use strict";

  /* ---------- 旧版页面：顶栏滚动状态 ---------- */
  var legacyHeader = document.querySelector(".site-header");
  var onLegacyScroll = function () {
    if (legacyHeader) legacyHeader.classList.toggle("scrolled", window.scrollY > 8);
  };
  if (typeof window.addEventListener === "function") {
    window.addEventListener("scroll", onLegacyScroll, { passive: true });
  }
  onLegacyScroll();

  /* ---------- 旧版页面：移动端菜单 ---------- */
  var legacyToggle = document.querySelector(".nav-toggle");
  var legacyLinks = document.querySelector(".nav-links");
  if (legacyToggle && legacyLinks) {
    legacyToggle.addEventListener("click", function () {
      var open = legacyLinks.classList.toggle("open");
      legacyToggle.classList.toggle("open", open);
      legacyToggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    legacyLinks.addEventListener("click", function (e) {
      if (e.target && e.target.closest && e.target.closest("a")) {
        legacyLinks.classList.remove("open");
        legacyToggle.classList.remove("open");
        legacyToggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  /* ---------- 自动识别用户系统并匹配对应安装包直链 ---------- */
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
      var releaseCache = {};
      var fetchRelease = function (apiUrl) {
        if (!releaseCache[apiUrl]) {
          releaseCache[apiUrl] = fetch(apiUrl, { headers: { Accept: "application/json" } })
            .then(function (res) {
              if (!res || !res.ok) return null;
              return res.json();
            })
            .catch(function () {
              return null;
            });
        }
        return releaseCache[apiUrl];
      };
      btns.forEach(function (btn, idx) {
        var apiUrl = btn.getAttribute("data-release-api");
        if (!apiUrl) return;
        fetchRelease(apiUrl).then(function (release) {
          if (!release) return;
          var map = extractPlatformUrlsFromRelease(release);
          if (Object.keys(map).length > 0) {
            dynamicUrlsByBtn[idx] = map;
            applyPlatform(currentPlatform);
          }
        });
      });
    }
  }

  setupDownloadSelector();

  /* ---------- 新版页面交互 ---------- */
  function toArray(nodeList) {
    return Array.prototype.slice.call(nodeList || []);
  }

  function initSite() {
    var reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    /* 顶栏滚动状态 */
    var header = document.querySelector(".z-header");
    if (header && typeof window.addEventListener === "function") {
      var onScroll = function () {
        header.classList.toggle("is-scrolled", (window.scrollY || 0) > 8);
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      onScroll();
    }

    /* 移动端菜单 */
    var burger = document.querySelector(".z-burger");
    var mobile = document.querySelector(".z-mobile");
    if (burger && mobile) {
      var closeMenu = function () {
        mobile.classList.remove("is-open");
        burger.classList.remove("is-open");
        burger.setAttribute("aria-expanded", "false");
        burger.setAttribute("aria-label", "打开导航菜单");
      };
      burger.addEventListener("click", function () {
        var open = mobile.classList.toggle("is-open");
        burger.classList.toggle("is-open", open);
        burger.setAttribute("aria-expanded", open ? "true" : "false");
        burger.setAttribute("aria-label", open ? "关闭导航菜单" : "打开导航菜单");
      });
      mobile.addEventListener("click", function (e) {
        if (e.target && e.target.closest && e.target.closest("a")) closeMenu();
      });
      if (typeof document.addEventListener === "function") {
        document.addEventListener("keydown", function (e) {
          if (e.key === "Escape") closeMenu();
        });
      }
      if (typeof window.addEventListener === "function") {
        window.addEventListener("resize", function () {
          if ((window.innerWidth || 0) > 860) closeMenu();
        });
      }
    }

    /* 滚动浮现 */
    var revealItems = toArray(document.querySelectorAll(".z-reveal, .reveal"));
    if (revealItems.length > 0) {
      if (reduced || !("IntersectionObserver" in window)) {
        revealItems.forEach(function (el) {
          el.classList.add("is-in");
          el.classList.add("in");
        });
      } else {
        var io = new IntersectionObserver(
          function (entries) {
            entries.forEach(function (entry) {
              if (entry.isIntersecting) {
                entry.target.classList.add("is-in");
                entry.target.classList.add("in");
                io.unobserve(entry.target);
              }
            });
          },
          { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
        );
        revealItems.forEach(function (el) {
          io.observe(el);
        });
      }
    }

    /* 视图切换（分栏 / 时间线 / 标签筛选） */
    toArray(document.querySelectorAll("[data-tabs]")).forEach(function (group) {
      var buttons = toArray(group.querySelectorAll("[data-tab]"));
      var panels = toArray(document.querySelectorAll("[data-tab-panel]"));
      if (buttons.length === 0 || panels.length === 0) return;
      buttons.forEach(function (btn) {
        btn.addEventListener("click", function () {
          var key = btn.getAttribute("data-tab");
          buttons.forEach(function (b) {
            var active = b === btn;
            b.setAttribute("aria-selected", active ? "true" : "false");
            b.classList.toggle("is-active", active);
          });
          panels.forEach(function (panel) {
            var match = panel.getAttribute("data-tab-panel") === key;
            if (match) {
              panel.removeAttribute("hidden");
            } else {
              panel.setAttribute("hidden", "");
            }
          });
        });
      });
    });

    /* AI 整理演示：逐步展示 */
    var demo = document.querySelector("[data-ai-demo]");
    if (demo) {
      var steps = toArray(demo.querySelectorAll("[data-step]"));
      var views = toArray(document.querySelectorAll("[data-view]"));
      var index = 0;
      var timer = null;
      var paused = false;

      var render = function (next) {
        index = (next + steps.length) % steps.length;
        steps.forEach(function (step, i) {
          var active = i === index;
          step.classList.toggle("is-active", active);
          step.classList.toggle("is-done", i < index);
          step.setAttribute("aria-selected", active ? "true" : "false");
        });
        views.forEach(function (view, i) {
          view.classList.toggle("is-active", i === index);
        });
      };

      var schedule = function () {
        if (typeof window.setTimeout !== "function" || reduced) return;
        if (timer) window.clearTimeout(timer);
        timer = window.setTimeout(function () {
          if (!paused) render(index + 1);
          schedule();
        }, 3400);
      };

      steps.forEach(function (step, i) {
        step.addEventListener("click", function () {
          render(i);
          schedule();
        });
      });

      var panel = document.querySelector(".z-ai__panel");
      if (panel) {
        panel.addEventListener("mouseenter", function () {
          paused = true;
        });
        panel.addEventListener("mouseleave", function () {
          paused = false;
        });
      }

      if ("IntersectionObserver" in window && !reduced) {
        var demoObserver = new IntersectionObserver(
          function (entries) {
            entries.forEach(function (entry) {
              if (entry.isIntersecting) {
                schedule();
              } else if (timer && typeof window.clearTimeout === "function") {
                window.clearTimeout(timer);
                timer = null;
              }
            });
          },
          { threshold: 0.25 }
        );
        demoObserver.observe(demo);
      }
    }

    /* Hero 主视觉：滚动时轻微位移 */
    var desk = document.querySelector("#hero-desk");
    if (desk && !reduced && typeof window.requestAnimationFrame === "function") {
      var manager = desk.querySelector(".z-desk__win--manager");
      var ticking = false;
      var applyParallax = function () {
        ticking = false;
        if (!manager) return;
        if ((window.innerWidth || 0) < 1024) {
          manager.style.transform = "";
          return;
        }
        var y = Math.max(-24, Math.min(24, (window.scrollY || 0) * -0.04));
        manager.style.transform = "translate3d(0," + y.toFixed(1) + "px,0)";
      };
      window.addEventListener("scroll", function () {
        if (!ticking) {
          ticking = true;
          window.requestAnimationFrame(applyParallax);
        }
      }, { passive: true });
    }
  }

  if (typeof document.readyState === "string" && document.readyState === "loading") {
    if (typeof document.addEventListener === "function") {
      document.addEventListener("DOMContentLoaded", initSite);
    }
  } else {
    initSite();
  }
})();
