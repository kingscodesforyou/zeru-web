import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_CN = path.join(ROOT_DIR, 'dist-cn');
const DIST_GLOBAL = path.join(ROOT_DIR, 'dist-global');

function walkFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full));
    } else {
      out.push(full);
    }
  }
  return out;
}

function isTextAsset(filePath) {
  return /\.(html|js|css|json|svg)$/i.test(filePath);
}

test('dist-cn contains expected routes, metadata, and synced Zeru_web/app', () => {
  const requiredFiles = [
    'index.html',
    'en/index.html',
    'docs/index.html',
    'docs/docs.css',
    'features/index.html',
    'ai/index.html',
    'security/index.html',
    'pricing/index.html',
    'privacy/index.html',
    'terms/index.html',
    'refund/index.html',
    'sitemap.xml',
    'robots.txt',
    'app/index.html',
    'demo/index.html',
    'demo/zeru-icon.svg',
    'assets/css/style.css',
    'assets/css/legacy.css',
    'assets/js/main.js',
  ];
  for (const rel of requiredFiles) {
    assert.ok(fs.existsSync(path.join(DIST_CN, rel)), `Missing dist-cn/${rel}`);
  }

  const rootHtml = fs.readFileSync(path.join(DIST_CN, 'index.html'), 'utf8');
  assert.match(rootHtml, /<meta name="zeru-site-edition" content="cn">/);
  assert.match(rootHtml, /<link rel="canonical" href="https:\/\/zeru\.zhuriver\.com\/">/);
  assert.match(rootHtml, /<meta property="og:url" content="https:\/\/zeru\.zhuriver\.com\/">/);
  assert.match(rootHtml, /粤ICP备2026107251号-4/);
  assert.match(rootHtml, /gitee\.com/);
  assert.match(rootHtml, /server@zhuriver\.com/);
  assert.match(
    rootHtml,
    /data-download-btn="primary"[^>]*href="https:\/\/gitee\.com\/value-bucm\/zeru-download\/releases\/download\/v1\.1\.1\/Zeru-cn_1\.1\.1_x64-setup\.exe"/,
  );
  assert.match(rootHtml, /<span data-download-label>下载 Windows 版<\/span>/);
  assert.match(
    rootHtml,
    /data-download-btn="backup"[^>]*href="https:\/\/github\.com\/kingscodesforyou\/zeru-download\/releases\/latest\/download\/Zeru-CN-Setup-win-x64\.exe"/,
  );
  assert.match(rootHtml, /备用通道/);
  assert.match(rootHtml, /assets\/js\/main\.js\?v=[a-f0-9]{8}/);
  assert.match(rootHtml, /assets\/css\/style\.css\?v=[a-f0-9]{8}/);

  const enHtml = fs.readFileSync(path.join(DIST_CN, 'en', 'index.html'), 'utf8');
  assert.match(enHtml, /<link rel="canonical" href="https:\/\/zeru\.zhuriver\.com\/en\/">/);
  assert.match(enHtml, /<meta name="zeru-site-edition" content="cn">/);
  assert.match(
    enHtml,
    /data-download-btn="primary"[^>]*href="https:\/\/gitee\.com\/value-bucm\/zeru-download\/releases\/download\/v1\.1\.1\/Zeru-cn_1\.1\.1_x64-setup\.exe"/,
  );
  assert.match(enHtml, /<span data-download-label>Download for Windows<\/span>/);
  assert.match(enHtml, /Backup Channel/);
  assert.match(enHtml, /assets\/css\/style\.css\?v=[a-f0-9]{8}/);
  assert.match(enHtml, /assets\/js\/main\.js\?v=[a-f0-9]{8}/);
  assert.doesNotMatch(enHtml, /assets\/css\/legacy\.css/);

  const docsHtml = fs.readFileSync(path.join(DIST_CN, 'docs', 'index.html'), 'utf8');
  assert.match(docsHtml, /<link rel="canonical" href="https:\/\/zeru\.zhuriver\.com\/docs\/">/);

  // 中文站各新设计页面必须保留切换到英文站的入口（桌面顶栏 + 移动菜单）
  for (const page of ['index.html', 'features/index.html', 'ai/index.html', 'security/index.html', 'pricing/index.html']) {
    const html = fs.readFileSync(path.join(DIST_CN, page), 'utf8');
    assert.match(
      html,
      /class="z-header__login" href="\/en\/" lang="en" hreflang="en"[^>]*>EN<\/a>/,
      `dist-cn/${page} is missing the English switch in the header`,
    );
    assert.match(
      html,
      /<a href="\/en\/" lang="en" hreflang="en">English<\/a>/,
      `dist-cn/${page} is missing the English switch in the mobile menu`,
    );
  }

  const distCnAppHtml = fs.readFileSync(path.join(DIST_CN, 'app', 'index.html'), 'utf8');
  const rootAppHtml = fs.readFileSync(path.join(ROOT_DIR, 'app', 'index.html'), 'utf8');
  assert.equal(distCnAppHtml, rootAppHtml, 'Zeru_web/app/index.html must match dist-cn/app/index.html');
  assert.match(distCnAppHtml, /<meta name="zeru-site-edition" content="cn" \/>/);

  const cnDemoHtml = fs.readFileSync(path.join(DIST_CN, 'demo', 'index.html'), 'utf8');
  const rootDemoHtml = fs.readFileSync(path.join(ROOT_DIR, 'demo', 'index.html'), 'utf8');
  assert.equal(cnDemoHtml, rootDemoHtml, 'Zeru_web/demo/index.html must match dist-cn/demo/index.html');
  assert.match(cnDemoHtml, /<html lang="zh-CN">/);
  assert.match(cnDemoHtml, /<meta name="zeru-site-edition" content="cn" \/>/);
  assert.match(cnDemoHtml, /<title>在线体验 — 泽录 Zeru<\/title>/);
  assert.match(cnDemoHtml, /<base href="\/demo\/" \/>/);
});

test('dist-global contains expected routes, hreflang, USD pricing, and legal pages', () => {
  const requiredFiles = [
    'index.html',
    'zh/index.html',
    'docs/index.html',
    'docs/docs.css',
    'zh/docs/index.html',
    'zh/docs/docs.css',
    'privacy/index.html',
    'terms/index.html',
    'refund/index.html',
    'app/index.html',
    'demo/index.html',
    'demo/zeru-icon.svg',
    'assets/css/style.css',
    'assets/js/main.js',
  ];
  for (const rel of requiredFiles) {
    assert.ok(fs.existsSync(path.join(DIST_GLOBAL, rel)), `Missing dist-global/${rel}`);
  }

  const rootHtml = fs.readFileSync(path.join(DIST_GLOBAL, 'index.html'), 'utf8');
  assert.match(rootHtml, /<html lang="en">/);
  assert.match(rootHtml, /<meta name="zeru-site-edition" content="global">/);
  assert.match(rootHtml, /<link rel="canonical" href="https:\/\/zeru\.cc\/">/);
  assert.match(rootHtml, /<link rel="alternate" hreflang="en" href="https:\/\/zeru\.cc\/">/);
  assert.match(rootHtml, /<link rel="alternate" hreflang="zh-CN" href="https:\/\/zeru\.cc\/zh\/">/);
  assert.match(rootHtml, /support@zeru\.cc/);
  assert.match(rootHtml, /\$39\.99/);
  assert.match(rootHtml, /\$29\.99/);
  assert.match(rootHtml, /\$3\.99/);
  assert.match(rootHtml, /https:\/\/github\.com\/kingscodesforyou\/zeru-download\/releases/);
  assert.match(
    rootHtml,
    /data-download-btn="primary"[^>]*href="https:\/\/github\.com\/kingscodesforyou\/zeru-download\/releases\/latest\/download\/Zeru-Global-Setup-win-x64\.exe"/,
  );
  assert.doesNotMatch(rootHtml, /class="btn btn-primary"[^>]*>(?:(?!<\/a>)[\s\S])*?GitHub Releases(?:(?!<\/a>)[\s\S])*?<\/a>/);
  assert.match(rootHtml, /assets\/css\/style\.css\?v=[a-f0-9]{8}/);
  assert.match(rootHtml, /assets\/js\/main\.js\?v=[a-f0-9]{8}/);
  assert.doesNotMatch(rootHtml, /assets\/css\/legacy\.css/);
  assert.match(rootHtml, /<span data-download-label>Download for Windows<\/span>/);

  const zhHtml = fs.readFileSync(path.join(DIST_GLOBAL, 'zh', 'index.html'), 'utf8');
  assert.match(zhHtml, /<link rel="canonical" href="https:\/\/zeru\.cc\/zh\/">/);
  assert.match(zhHtml, /<link rel="alternate" hreflang="en" href="https:\/\/zeru\.cc\/">/);
  assert.match(
    zhHtml,
    /data-download-btn="primary"[^>]*href="https:\/\/github\.com\/kingscodesforyou\/zeru-download\/releases\/latest\/download\/Zeru-Global-Setup-win-x64\.exe"/,
  );
  assert.match(zhHtml, /data-download-btn="primary"(?:(?!<\/a>)[\s\S])*?>\s*(?:<svg[\s\S]*?<\/svg>\s*)?(?:<span data-download-label>)?下载(?: Windows 版)?(?:<\/span>)?\s*<\/a>/);
  assert.doesNotMatch(zhHtml, /class="btn btn-primary"[^>]*>(?:(?!<\/a>)[\s\S])*?GitHub Releases(?:(?!<\/a>)[\s\S])*?<\/a>/);
  assert.match(zhHtml, /assets\/css\/style\.css\?v=[a-f0-9]{8}/);
  assert.match(zhHtml, /assets\/js\/main\.js\?v=[a-f0-9]{8}/);
  assert.doesNotMatch(zhHtml, /assets\/css\/legacy\.css/);
  assert.match(zhHtml, /\$39\.99/);
  assert.match(zhHtml, /\$29\.99/);

  // 品牌改版后国际站不再分发展示运行时（其 bundle 含 CN-only 文案）
  assert.ok(!fs.existsSync(path.join(DIST_GLOBAL, 'assets', 'showcase')), 'dist-global must not ship assets/showcase');
  assert.ok(!fs.existsSync(path.join(DIST_GLOBAL, 'assets', 'js', 'showcase.js')), 'dist-global must not ship the unused showcase loader');

  const docsHtml = fs.readFileSync(path.join(DIST_GLOBAL, 'docs', 'index.html'), 'utf8');
  assert.match(docsHtml, /<link rel="canonical" href="https:\/\/zeru\.cc\/docs\/">/);
  assert.match(docsHtml, /<link rel="alternate" hreflang="zh-CN" href="https:\/\/zeru\.cc\/zh\/docs\/">/);

  const zhDocsHtml = fs.readFileSync(path.join(DIST_GLOBAL, 'zh', 'docs', 'index.html'), 'utf8');
  assert.match(zhDocsHtml, /<link rel="canonical" href="https:\/\/zeru\.cc\/zh\/docs\/">/);
  assert.match(zhDocsHtml, /\.\.\/\.\.\/assets\/css\/legacy\.css/);

  const portalHtml = fs.readFileSync(path.join(DIST_GLOBAL, 'app', 'index.html'), 'utf8');
  assert.match(portalHtml, /<html lang="en">/);
  assert.match(portalHtml, /<meta name="zeru-site-edition" content="global" \/>/);
  assert.doesNotMatch(portalHtml, /泽录/);

  const globalDemoHtml = fs.readFileSync(path.join(DIST_GLOBAL, 'demo', 'index.html'), 'utf8');
  assert.match(globalDemoHtml, /<html lang="en">/);
  assert.match(globalDemoHtml, /<meta name="zeru-site-edition" content="global" \/>/);
  assert.match(globalDemoHtml, /<title>Live Demo — Zeru<\/title>/);
  assert.doesNotMatch(globalDemoHtml, /泽录/);
  assert.match(globalDemoHtml, /<base href="\/demo\/" \/>/);
});

test('dist-global passes strict zero-leak assertions across all HTML and bundle files', () => {
  const forbiddenPatterns = [
    /粤ICP备/,
    /粤公网安备/,
    /gitee\.com/i,
    /server@zhuriver\.com/i,
    /¥98/,
    /提醒手机号/,
    /13800138000/,
    /notify\/targets\/sms/i,
    /中国大陆/,
    /大陆版/,
    /Mainland China/i,
    /Mainland/i,
    /国际版/,
  ];

  const allFiles = walkFiles(DIST_GLOBAL).filter(isTextAsset);
  assert.ok(allFiles.length > 0, 'Expected text assets in dist-global');

  // The standalone demo ships both language packs, but no single-site or production data.
  const demoAssets = fs.readdirSync(path.join(DIST_GLOBAL, 'demo', 'assets'));
  const demoJsFiles = demoAssets.filter((file) => file.endsWith('.js'));
  const demoCss = demoAssets.find((file) => file.endsWith('.css'));
  assert.ok(demoJsFiles.length > 0, 'Expected a demo JS bundle');
  assert.ok(demoCss, 'Expected a demo CSS bundle');
  const demoSources = [
    fs.readFileSync(path.join(DIST_GLOBAL, 'demo', 'index.html'), 'utf8'),
    ...demoJsFiles.map((file) => fs.readFileSync(path.join(DIST_GLOBAL, 'demo', 'assets', file), 'utf8')),
    fs.readFileSync(path.join(DIST_GLOBAL, 'demo', 'assets', demoCss), 'utf8'),
  ].join('\n');
  assert.match(demoSources, /周五 · 需求评审/);
  assert.match(demoSources, /Friday · Design review/);
  assert.doesNotMatch(demoSources, /https?:\/\/(?:[^"\s]*\.)?(?:zhuriver\.com|zeru\.cc|gitee\.com|github\.com)/i);
  assert.doesNotMatch(demoSources, /\/api\/v1|\/cloud\//i);
  assert.doesNotMatch(demoSources, /\/checkout|stripe|alipay|wechatpay|secret[_-]?key/i);

  for (const filePath of allFiles) {
    const rel = path.relative(DIST_GLOBAL, filePath);
    const content = fs.readFileSync(filePath, 'utf8');

    for (const pattern of forbiddenPatterns) {
      assert.doesNotMatch(
        content,
        pattern,
        `Forbidden CN-only content ${pattern} leaked into dist-global/${rel}`,
      );
    }
  }

  // English Global pages must not contain Chinese brand "泽录"
  const englishHtmlFiles = [
    'index.html',
    'docs/index.html',
    'privacy/index.html',
    'terms/index.html',
    'refund/index.html',
    'app/index.html',
    'demo/index.html',
  ];
  for (const rel of englishHtmlFiles) {
    const content = fs.readFileSync(path.join(DIST_GLOBAL, rel), 'utf8');
    assert.doesNotMatch(content, /泽录/, `Chinese brand 泽录 leaked into dist-global/${rel}`);
  }

  // Verify canonical / alternate / og:url / og:image / footer / download links never reference zhuriver.com
  const htmlFiles = allFiles.filter((f) => f.endsWith('.html'));
  for (const filePath of htmlFiles) {
    const rel = path.relative(DIST_GLOBAL, filePath);
    const html = fs.readFileSync(filePath, 'utf8');

    const headLinks = html.match(/<(?:link|meta)[^>]+(?:canonical|alternate|og:url|og:image)[^>]*>/gi) ?? [];
    for (const tag of headLinks) {
      assert.doesNotMatch(
        tag,
        /zhuriver\.com/i,
        `Canonical/alternate/og tag in dist-global/${rel} must not reference zhuriver.com: ${tag}`,
      );
    }

    const footerMatch = html.match(/<footer[\s\S]*?<\/footer>/i);
    if (footerMatch) {
      assert.doesNotMatch(
        footerMatch[0],
        /zhuriver\.com/i,
        `Footer in dist-global/${rel} must not reference zhuriver.com`,
      );
    }

    const downloadLinks = html.match(/<a[^>]+releases[^>]*>/gi) ?? [];
    for (const link of downloadLinks) {
      assert.doesNotMatch(
        link,
        /zhuriver\.com/i,
        `Download link in dist-global/${rel} must not reference zhuriver.com: ${link}`,
      );
    }

    // 国际站不再有任何跨区提示：dist-global 中不得出现 zhuriver.com
    const lines = html.split(/\r?\n/);
    for (let idx = 0; idx < lines.length; idx += 1) {
      assert.doesNotMatch(
        lines[idx],
        /zhuriver\.com/i,
        `Unexpected zhuriver.com reference in dist-global/${rel}:${idx + 1}: ${lines[idx]}`,
      );
    }
  }
});

test('dist-cn ships no Cloudflare Turnstile script in any HTML page', () => {
  const htmlFiles = walkFiles(DIST_CN).filter((file) => /\.html$/i.test(file));
  assert.ok(htmlFiles.length > 0, 'Expected HTML pages in dist-cn');

  for (const filePath of htmlFiles) {
    const rel = path.relative(DIST_CN, filePath);
    const html = fs.readFileSync(filePath, 'utf8');
    assert.doesNotMatch(
      html,
      /challenges\.cloudflare\.com/i,
      `dist-cn/${rel} must not reference Cloudflare Turnstile in static HTML`,
    );
    assert.doesNotMatch(
      html,
      /<script[^>]+turnstile/i,
      `dist-cn/${rel} must not embed a static Turnstile script tag`,
    );
  }
});

function createMockBtn({ attrs, labelText }) {
  const map = new Map(Object.entries(attrs));
  const labelEl = labelText === undefined ? null : { textContent: labelText };
  return {
    getAttribute(name) {
      return map.has(name) ? map.get(name) : null;
    },
    setAttribute(name, value) {
      map.set(name, String(value));
    },
    removeAttribute(name) {
      map.delete(name);
    },
    querySelector(sel) {
      if (sel === '[data-download-label]') return labelEl;
      return null;
    },
    getLabel() {
      return labelEl ? labelEl.textContent : null;
    },
  };
}

async function runMainJs({ lang, platform, ua, uaData, btns, fetchImpl }) {
  const code = fs.readFileSync(path.join(ROOT_DIR, 'assets', 'js', 'main.js'), 'utf8');
  const context = {
    window: {
      scrollY: 0,
      addEventListener() {},
      matchMedia() {
        return { matches: true };
      },
    },
    document: {
      documentElement: { lang },
      querySelector(sel) {
        if (sel === '[data-download-btn]') return btns[0] ?? null;
        return null;
      },
      querySelectorAll(sel) {
        if (sel === '[data-download-btn]') return btns;
        return [];
      },
    },
    navigator: {
      platform,
      userAgent: ua,
      userAgentData: uaData,
    },
    fetch: fetchImpl,
  };
  vm.runInNewContext(code, context);
  await new Promise((resolve) => setTimeout(resolve, 20));
}

test('main.js auto-selects OS direct downloads for CN (Gitee primary + GitHub backup) and Global', async () => {
  const makeCnButtons = () => [
    createMockBtn({
      attrs: {
        'data-download-btn': 'primary',
        'data-release-api': 'https://gitee.com/api/v5/repos/value-bucm/zeru-download/releases/latest',
        'data-url-windows': 'https://gitee.com/value-bucm/zeru-download/releases/download/v1.0.0/Zeru-cn_1.0.0_x64-setup.exe',
        'data-url-macos-arm64': 'https://gitee.com/value-bucm/zeru-download/releases/download/v1.0.0/Zeru-cn_1.0.0_aarch64.dmg',
        'data-url-macos-x64': 'https://gitee.com/value-bucm/zeru-download/releases/download/v1.0.0/Zeru-cn_1.0.0_x64.dmg',
        'data-url-linux': 'https://gitee.com/value-bucm/zeru-download/releases/download/v1.0.0/Zeru-cn_1.0.0_amd64.AppImage',
        href: 'https://gitee.com/value-bucm/zeru-download/releases/download/v1.0.0/Zeru-cn_1.0.0_x64-setup.exe',
      },
      labelText: '下载 Windows 版',
    }),
    createMockBtn({
      attrs: {
        'data-download-btn': 'backup',
        'data-url-windows': 'https://github.com/kingscodesforyou/zeru-download/releases/latest/download/Zeru-CN-Setup-win-x64.exe',
        'data-url-macos-arm64': 'https://github.com/kingscodesforyou/zeru-download/releases/latest/download/Zeru-CN-macos-arm64.dmg',
        'data-url-macos-x64': 'https://github.com/kingscodesforyou/zeru-download/releases/latest/download/Zeru-CN-macos-x64.dmg',
        'data-url-linux': 'https://github.com/kingscodesforyou/zeru-download/releases/latest/download/Zeru-CN-linux-x64.AppImage',
        href: 'https://github.com/kingscodesforyou/zeru-download/releases/latest/download/Zeru-CN-Setup-win-x64.exe',
        rel: 'noopener',
      },
    }),
  ];

  // macOS Intel via userAgentData.getHighEntropyValues + dynamic Gitee v1.1.1 API response
  const cnMacBtns = makeCnButtons();
  await runMainJs({
    lang: 'zh-CN',
    platform: 'MacIntel',
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
    uaData: {
      platform: 'macOS',
      mobile: false,
      getHighEntropyValues: async () => ({ architecture: 'x86' }),
    },
    btns: cnMacBtns,
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        assets: [
          {
            name: 'Zeru-cn_1.1.1_x64.dmg',
            browser_download_url: 'https://gitee.com/value-bucm/zeru-download/releases/download/v1.1.1/Zeru-cn_1.1.1_x64.dmg',
          },
        ],
      }),
    }),
  });
  assert.equal(cnMacBtns[0].getLabel(), '下载 macOS (Intel) 版');
  assert.equal(
    cnMacBtns[0].getAttribute('href'),
    'https://gitee.com/value-bucm/zeru-download/releases/download/v1.1.1/Zeru-cn_1.1.1_x64.dmg',
  );
  assert.equal(
    cnMacBtns[1].getAttribute('href'),
    'https://github.com/kingscodesforyou/zeru-download/releases/latest/download/Zeru-CN-macos-x64.dmg',
  );
  assert.equal(cnMacBtns[1].getAttribute('rel'), null);

  // Linux fallback when API fails
  const cnLinuxBtns = makeCnButtons();
  await runMainJs({
    lang: 'zh-CN',
    platform: 'Linux x86_64',
    ua: 'Mozilla/5.0 (X11; Linux x86_64)',
    uaData: null,
    btns: cnLinuxBtns,
    fetchImpl: async () => {
      throw new Error('network error');
    },
  });
  assert.equal(cnLinuxBtns[0].getLabel(), '下载 Linux 版');
  assert.equal(
    cnLinuxBtns[0].getAttribute('href'),
    'https://gitee.com/value-bucm/zeru-download/releases/download/v1.0.0/Zeru-cn_1.0.0_amd64.AppImage',
  );
  assert.equal(
    cnLinuxBtns[1].getAttribute('href'),
    'https://github.com/kingscodesforyou/zeru-download/releases/latest/download/Zeru-CN-linux-x64.AppImage',
  );

  // Mobile fallback should NOT jump to releases webpage
  const cnMobileBtns = makeCnButtons();
  await runMainJs({
    lang: 'zh-CN',
    platform: 'iPhone',
    ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
    uaData: { mobile: true },
    btns: cnMobileBtns,
    fetchImpl: null,
  });
  assert.equal(cnMobileBtns[0].getLabel(), '下载桌面版');
  assert.equal(
    cnMobileBtns[0].getAttribute('href'),
    'https://gitee.com/value-bucm/zeru-download/releases/download/v1.0.0/Zeru-cn_1.0.0_x64-setup.exe',
  );
  assert.equal(
    cnMobileBtns[1].getAttribute('href'),
    'https://github.com/kingscodesforyou/zeru-download/releases/latest/download/Zeru-CN-Setup-win-x64.exe',
  );

  // Global ZH macOS button keeps static label and points directly to Zeru-Global-macos-arm64.dmg
  const globalZhBtn = createMockBtn({
    attrs: {
      'data-download-btn': 'primary',
      'data-url-windows': 'https://github.com/kingscodesforyou/zeru-download/releases/latest/download/Zeru-Global-Setup-win-x64.exe',
      'data-url-macos-arm64': 'https://github.com/kingscodesforyou/zeru-download/releases/latest/download/Zeru-Global-macos-arm64.dmg',
      'data-url-macos-x64': 'https://github.com/kingscodesforyou/zeru-download/releases/latest/download/Zeru-Global-macos-x64.dmg',
      'data-url-linux': 'https://github.com/kingscodesforyou/zeru-download/releases/latest/download/Zeru-Global-linux-x64.AppImage',
      href: 'https://github.com/kingscodesforyou/zeru-download/releases/latest/download/Zeru-Global-Setup-win-x64.exe',
    },
  });
  await runMainJs({
    lang: 'zh-CN',
    platform: 'MacIntel',
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
    uaData: null,
    btns: [globalZhBtn],
    fetchImpl: null,
  });
  assert.equal(
    globalZhBtn.getAttribute('href'),
    'https://github.com/kingscodesforyou/zeru-download/releases/latest/download/Zeru-Global-macos-arm64.dmg',
  );
});
