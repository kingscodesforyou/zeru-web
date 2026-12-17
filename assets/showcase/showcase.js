// showcase/types.ts
/**
* 各演示的「桌面窗口尺寸」。
* 菜单类界面按 1180×760 的完整桌面窗口渲染；
* 便签窗是窄窗口，但放大到同样的阅读高度，免得在 16:10 的卡片里只剩一条。
*/
var DEMO_SIZES = {
	manager: {
		width: 1180,
		height: 760
	},
	note: {
		width: 1180,
		height: 760
	},
	search: {
		width: 1180,
		height: 760
	},
	reminder: {
		width: 1180,
		height: 760
	},
	editor: {
		width: 1180,
		height: 760
	},
	views: {
		width: 1180,
		height: 760
	},
	tree: {
		width: 1180,
		height: 760
	},
	tag: {
		width: 1180,
		height: 760
	}
};
// showcase/showcase.tsx
function selfDir() {
	const here = location.href;
	const self = import.meta.url;
	try {
		return self ? new URL("./", new URL(self, here)) : new URL("./", here);
	} catch {
		return new URL("./", here);
	}
}
/**
* iframe 页地址。frame.html 中的位置是 iframe 自己的视口尺寸：
* 主包把舞台撑到与逻辑窗口同尺寸，再把整个 iframe 用 transform 缩放到卡片宽度
* （缩放比由 stage.css 的 --zr-scale 控制，挂载脚本负责计算）。
*/
function frameUrl() {
	return new URL("showcase/frame.html", selfDir()).href;
}
function mount(el, options = {}) {
	const demo = options.demo ?? "manager";
	const size = DEMO_SIZES[demo] ?? DEMO_SIZES.manager;
	const width = options.width ?? size.width;
	const height = options.height ?? size.height;
	const locale = options.locale === "en" ? "en" : "zh";
	el.classList.add("zr-stage");
	el.dataset.zrDemo = demo;
	el.dataset.zrLocale = locale;
	el.style.setProperty("--zr-w", `${width}px`);
	el.style.setProperty("--zr-h", `${height}px`);
	const frame = document.createElement("div");
	frame.className = "zr-frame";
	/** 语言以嵌入页为准：iframe 加载时用它，站内切换语言时也同步过去 */
	const currentLocale = () => {
		const docLang = document.documentElement.lang || "";
		if (docLang) return /^en/i.test(docLang) ? "en" : "zh";
		const el = el.closest("[lang]");
		if (el) return /^en/i.test(el.getAttribute("lang") || "") ? "en" : "zh";
		return locale;
	};
	const placeholder = document.createElement("span");
	placeholder.className = "zr-placeholder";
	placeholder.textContent = locale === "en" ? "Product UI preview" : "产品界面预览";
	frame.appendChild(placeholder);
	const iframe = document.createElement("iframe");
	iframe.className = "zr-iframe";
	iframe.title = locale === "en" ? "Zeru product UI demo" : "泽录产品界面演示";
	iframe.setAttribute("scrolling", "no");
	iframe.setAttribute("referrerpolicy", "no-referrer");
	frame.appendChild(iframe);
	el.replaceChildren(frame);
	const src = () => {
		const params = new URLSearchParams({
			demo,
			locale: currentLocale(),
			w: String(width),
			h: String(height)
		});
		if (options.noteId) params.set("note", options.noteId);
		return `${frameUrl()}?${params.toString()}`;
	};
	let loaded = false;
	const loadFrame = () => {
		if (loaded) return;
		loaded = true;
		iframe.addEventListener("load", () => {
			placeholder.remove();
			el.classList.add("is-ready");
		}, { once: true });
		iframe.src = src();
	};
	if (options.lazy !== false && "IntersectionObserver" in window) {
		const io = new IntersectionObserver((entries) => {
			if (entries.some((entry) => entry.isIntersecting)) {
				loadFrame();
				io.disconnect();
			}
		}, { rootMargin: "480px 0px" });
		io.observe(el);
	} else loadFrame();
	return {
		destroy() {
			iframe.removeAttribute("src");
			el.replaceChildren();
		},
		replay() {
			iframe.src = src();
		}
	};
}
window.ZeruShowcase = { mount };
export { mount };
