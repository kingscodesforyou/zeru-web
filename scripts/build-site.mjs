import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function parseArgs(argv) {
  let site = 'all';
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--site' && argv[i + 1]) {
      site = argv[i + 1];
      i += 1;
    } else if (arg.startsWith('--site=')) {
      site = arg.slice('--site='.length);
    }
  }
  if (!['cn', 'global', 'all'].includes(site)) {
    throw new Error(`Invalid --site value "${site}". Expected cn | global | all.`);
  }
  return { site };
}

function normalizeDomain(url) {
  return String(url || '').trim().replace(/\/+$/, '');
}

function readSiteConfig(name) {
  const filePath = path.join(ROOT_DIR, 'sites', `${name}.json`);
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw);
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function cleanDir(dirPath) {
  // Keep the directory itself: on Windows an editor or watcher may hold a handle
  // on the folder, which makes rmSync(dir) fail with EPERM even when it is empty.
  ensureDir(dirPath);
  for (const entry of fs.readdirSync(dirPath)) {
    fs.rmSync(path.join(dirPath, entry), { recursive: true, force: true });
  }
}

function copyDir(src, dest) {
  ensureDir(dest);
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function computeFileHash(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 8);
}

function getAssetHashes() {
  return {
    mainJs: computeFileHash(path.join(ROOT_DIR, 'assets', 'js', 'main.js')),
    styleCss: computeFileHash(path.join(ROOT_DIR, 'assets', 'css', 'style.css')),
    legacyCss: computeFileHash(path.join(ROOT_DIR, 'assets', 'css', 'legacy.css')),
    docsCss: computeFileHash(path.join(ROOT_DIR, 'docs', 'docs.css')),
  };
}

function injectAssetVersions(html, assetHashes) {
  let out = html;
  out = out.replace(
    /(\bsrc="(?:\.\.\/)*assets\/js\/main\.js)(?:\?v=[^"]*)?"/gi,
    `$1?v=${assetHashes.mainJs}"`,
  );
  out = out.replace(
    /(\bhref="(?:\.\.\/)*assets\/css\/style\.css)(?:\?v=[^"]*)?"/gi,
    `$1?v=${assetHashes.styleCss}"`,
  );
  out = out.replace(
    /(\bhref="(?:\.\.\/)*assets\/css\/legacy\.css)(?:\?v=[^"]*)?"/gi,
    `$1?v=${assetHashes.legacyCss}"`,
  );
  out = out.replace(
    /(\bhref="docs\.css)(?:\?v=[^"]*)?"/gi,
    `$1?v=${assetHashes.docsCss}"`,
  );
  return out;
}

function rewriteHeadMetadata(html, options) {
  const {
    canonicalUrl,
    alternates,
    ogUrl,
    ogImage,
    edition,
    cnUrl,
    globalUrl,
  } = options;

  let out = html;

  // Replace or insert <link rel="canonical">
  const canonicalTag = `<link rel="canonical" href="${canonicalUrl}">`;
  if (/<link\s+rel="canonical"[^>]*>/i.test(out)) {
    out = out.replace(/<link\s+rel="canonical"[^>]*>/i, canonicalTag);
  } else {
    out = out.replace('</head>', `  ${canonicalTag}\n</head>`);
  }

  // Remove existing hreflang alternates and inject fresh ones right after canonical
  out = out.replace(/\s*<link\s+rel="alternate"\s+hreflang="[^"]*"[^>]*>/gi, '');
  if (alternates && alternates.length > 0) {
    const altBlock = alternates
      .map((alt) => `  <link rel="alternate" hreflang="${alt.hreflang}" href="${alt.href}">`)
      .join('\n');
    out = out.replace(canonicalTag, `${canonicalTag}\n${altBlock}`);
  }

  // Rewrite og:url and og:image if present
  if (ogUrl) {
    if (/<meta\s+property="og:url"[^>]*>/i.test(out)) {
      out = out.replace(
        /<meta\s+property="og:url"[^>]*>/i,
        `<meta property="og:url" content="${ogUrl}">`,
      );
    } else {
      out = out.replace('</head>', `  <meta property="og:url" content="${ogUrl}">\n</head>`);
    }
  }
  if (ogImage && /<meta\s+property="og:image"[^>]*>/i.test(out)) {
    out = out.replace(
      /<meta\s+property="og:image"[^>]*>/i,
      `<meta property="og:image" content="${ogImage}">`,
    );
  }

  // Remove any previous zeru-* meta tags and inject current site metadata
  out = out.replace(/\s*<meta\s+name="zeru-(?:site-edition|cn-url|global-url)"[^>]*>/gi, '');
  const siteMeta = [
    `  <meta name="zeru-site-edition" content="${edition}">`,
    cnUrl ? `  <meta name="zeru-cn-url" content="${cnUrl}">` : null,
    `  <meta name="zeru-global-url" content="${globalUrl}">`,
  ]
    .filter(Boolean)
    .join('\n');
  out = out.replace('</head>', `${siteMeta}\n</head>`);

  if (options.assetHashes) {
    out = injectAssetVersions(out, options.assetHashes);
  }

  return out;
}

function sanitizeZhDocsForGlobal(html, globalConfig) {
  let out = html;

  // Fix asset paths for /zh/docs/ depth
  out = out.replace(/(href|src)="\.\.\/assets\//g, '$1="../../assets/');

  // Switch language link to Global English docs
  out = out.replace(
    /<a class="lang-switch" href="\.\.\/en\/"([^>]*)>English<\/a>/i,
    '<a class="lang-switch" href="../../docs/"$1>English</a>',
  );

  // Strip Gitee from Quick Start install step
  out = out.replace(
    'GitHub / Gitee Releases',
    `<a class="inline-link" href="${globalConfig.githubReleasesUrl}" rel="noopener">GitHub Releases</a>`,
  );

  // Rewrite footer for Global (no Gitee, no server@zhuriver.com, no WeChat group, no ICP/MPS)
  const globalFooter = `<footer class="site-footer">
    <div class="wrap">
      <div class="footer-grid">
        <div class="footer-brand">
          <img src="../../assets/img/zeru-icon.svg" alt="泽录 Zeru logo">
          <p class="f-name">泽录<small>ZERU</small></p>
          <p>本地优先、可被 AI 托付的桌面便签——碎念，安放于桌面，数据归你。</p>
        </div>
        <div class="footer-col">
          <h4>资源</h4>
          <ul>
            <li><a href="${globalConfig.githubReleasesUrl}" rel="noopener">GitHub Releases</a></li>
            <li><a href="/app/pricing">定价与购买</a></li>
            <li><a href="/app/account">泽录账号</a></li>
            <li><a href="./" aria-current="page">帮助文档</a></li>
            <li><a href="../#features">功能介绍</a></li>
          </ul>
        </div>
        <div class="footer-col">
          <h4>支持与法务</h4>
          <ul>
            <li><a href="mailto:${globalConfig.supportEmail}">${globalConfig.supportEmail}</a></li>
            <li><a href="../#faq">常见问题</a></li>
            <li><a href="/privacy/">Privacy Policy</a></li>
            <li><a href="/terms/">Terms of Service</a></li>
            <li><a href="/refund/">Refund Policy</a></li>
          </ul>
        </div>
      </div>
      <div class="footer-legal">
        <a href="/privacy/">Privacy Policy</a>
        <a href="/terms/">Terms of Service</a>
        <a href="/refund/">Refund Policy</a>
        <span class="copy">© 2026 Zeru</span>
      </div>
    </div>
  </footer>`;

  out = out.replace(/<footer class="site-footer">[\s\S]*?<\/footer>/i, globalFooter);

  return out;
}

function buildPortal(siteConfig, cnDomain, globalDomain, outDirRelative) {
  const portalDir = path.join(ROOT_DIR, 'portal');
  const env = {
    ...process.env,
    VITE_SITE_EDITION: siteConfig.edition,
    VITE_DEFAULT_LOCALE: siteConfig.defaultLocale,
    VITE_SITE_DOMAIN: siteConfig.domain,
    VITE_SUPPORT_EMAIL: siteConfig.supportEmail,
    VITE_CN_DOMAIN: cnDomain,
    VITE_GLOBAL_DOMAIN: globalDomain,
    VITE_CURRENCY: siteConfig.currency,
    VITE_SMS_ENABLED: String(siteConfig.smsEnabled),
    VITE_WECHAT_ENABLED: String(siteConfig.wechatEnabled),
    VITE_EMAIL_LOGIN_ENABLED: String(siteConfig.emailLoginEnabled ?? siteConfig.edition === 'cn'),
    VITE_MIN_CREDITS: String(siteConfig.minCredits),
    VITE_OUT_DIR: outDirRelative,
  };

  console.log(`[build-site] Building portal (${siteConfig.edition}) -> ${outDirRelative}`);
  const result =
    process.platform === 'win32'
      ? spawnSync('cmd.exe', ['/d', '/s', '/c', 'pnpm', '--dir', portalDir, 'build'], {
          cwd: ROOT_DIR,
          env,
          stdio: 'inherit',
        })
      : spawnSync('pnpm', ['--dir', portalDir, 'build'], {
          cwd: ROOT_DIR,
          env,
          stdio: 'inherit',
        });

  if (result.status !== 0) {
    throw new Error(`Portal build failed for site "${siteConfig.edition}" (exit ${result.status})`);
  }
}

function buildDemo(siteConfig, outDirRelative) {
  const demoDir = path.join(ROOT_DIR, 'demo-app');
  const env = {
    ...process.env,
    VITE_SITE_EDITION: siteConfig.edition,
    VITE_DEFAULT_LOCALE: siteConfig.defaultLocale,
    VITE_OUT_DIR: outDirRelative,
  };

  console.log(`[build-site] Building live demo (${siteConfig.edition}) -> ${outDirRelative}`);
  const result =
    process.platform === 'win32'
      ? spawnSync('cmd.exe', ['/d', '/s', '/c', 'pnpm', '--dir', demoDir, 'build'], {
          cwd: ROOT_DIR,
          env,
          stdio: 'inherit',
        })
      : spawnSync('pnpm', ['--dir', demoDir, 'build'], {
          cwd: ROOT_DIR,
          env,
          stdio: 'inherit',
        });

  if (result.status !== 0) {
    throw new Error(`Live demo build failed for site "${siteConfig.edition}" (exit ${result.status})`);
  }
}

function buildCnSite(cnConfig, globalConfig, assetHashes) {
  const distCn = path.join(ROOT_DIR, 'dist-cn');
  const cnDomain = normalizeDomain(cnConfig.domain);
  const globalDomain = normalizeDomain(globalConfig.domain);

  cleanDir(distCn);
  copyDir(path.join(ROOT_DIR, 'assets'), path.join(distCn, 'assets'));

  // / (zh-CN)
  const cnRootHtml = rewriteHeadMetadata(
    fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8'),
    {
      canonicalUrl: `${cnDomain}/`,
      alternates: [
        { hreflang: 'zh-CN', href: `${cnDomain}/` },
        { hreflang: 'en', href: `${cnDomain}/en/` },
      ],
      ogUrl: `${cnDomain}/`,
      ogImage: `${cnDomain}/assets/img/zeru-og.png`,
      edition: 'cn',
      cnUrl: cnDomain,
      globalUrl: globalDomain,
      assetHashes,
    },
  );
  fs.writeFileSync(path.join(distCn, 'index.html'), cnRootHtml, 'utf8');

  // /en/
  ensureDir(path.join(distCn, 'en'));
  const cnEnHtml = rewriteHeadMetadata(
    fs.readFileSync(path.join(ROOT_DIR, 'en', 'index.html'), 'utf8'),
    {
      canonicalUrl: `${cnDomain}/en/`,
      alternates: [
        { hreflang: 'zh-CN', href: `${cnDomain}/` },
        { hreflang: 'en', href: `${cnDomain}/en/` },
      ],
      ogUrl: `${cnDomain}/en/`,
      ogImage: `${cnDomain}/assets/img/zeru-og.png`,
      edition: 'cn',
      cnUrl: cnDomain,
      globalUrl: globalDomain,
      assetHashes,
    },
  );
  fs.writeFileSync(path.join(distCn, 'en', 'index.html'), cnEnHtml, 'utf8');

  // /docs/
  ensureDir(path.join(distCn, 'docs'));
  fs.copyFileSync(
    path.join(ROOT_DIR, 'docs', 'docs.css'),
    path.join(distCn, 'docs', 'docs.css'),
  );
  const cnDocsHtml = rewriteHeadMetadata(
    fs.readFileSync(path.join(ROOT_DIR, 'docs', 'index.html'), 'utf8'),
    {
      canonicalUrl: `${cnDomain}/docs/`,
      alternates: [
        { hreflang: 'zh-CN', href: `${cnDomain}/docs/` },
        { hreflang: 'en', href: `${cnDomain}/en/` },
      ],
      ogUrl: `${cnDomain}/docs/`,
      ogImage: `${cnDomain}/assets/img/zeru-og.png`,
      edition: 'cn',
      cnUrl: cnDomain,
      globalUrl: globalDomain,
      assetHashes,
    },
  );
  fs.writeFileSync(path.join(distCn, 'docs', 'index.html'), cnDocsHtml, 'utf8');

  // 独立页面：/features/ /ai/ /security/ /pricing/
  const cnMarketingPages = ['features', 'ai', 'security', 'pricing'];
  for (const slug of cnMarketingPages) {
    ensureDir(path.join(distCn, slug));
    const pageHtml = rewriteHeadMetadata(
      fs.readFileSync(path.join(ROOT_DIR, slug, 'index.html'), 'utf8'),
      {
        canonicalUrl: `${cnDomain}/${slug}/`,
        alternates: [
          { hreflang: 'zh-CN', href: `${cnDomain}/${slug}/` },
          { hreflang: 'en', href: `${cnDomain}/en/` },
        ],
        ogUrl: `${cnDomain}/${slug}/`,
        ogImage: `${cnDomain}/assets/img/zeru-og.png`,
        edition: 'cn',
        cnUrl: cnDomain,
        globalUrl: globalDomain,
        assetHashes,
      },
    );
    fs.writeFileSync(path.join(distCn, slug, 'index.html'), pageHtml, 'utf8');
  }

  // 法律页面：/privacy/ /terms/ /refund/（沿用现有英文法律文本，供账号中心页脚链接使用）
  const cnLegalPages = [
    { src: 'privacy.html', slug: 'privacy' },
    { src: 'terms.html', slug: 'terms' },
    { src: 'refund.html', slug: 'refund' },
  ];
  for (const page of cnLegalPages) {
    ensureDir(path.join(distCn, page.slug));
    const rawLegal = fs
      .readFileSync(path.join(ROOT_DIR, 'legal', page.src), 'utf8')
      .replace(/\s*<a class="lang-switch"[^>]*>[\s\S]*?<\/a>/i, '');
    const legalHtml = rewriteHeadMetadata(rawLegal, {
      canonicalUrl: `${cnDomain}/${page.slug}/`,
      alternates: [{ hreflang: 'en', href: `${globalDomain}/${page.slug}/` }],
      ogUrl: `${cnDomain}/${page.slug}/`,
      ogImage: `${cnDomain}/assets/img/zeru-og.png`,
      edition: 'cn',
      cnUrl: cnDomain,
      globalUrl: globalDomain,
      assetHashes,
    });
    fs.writeFileSync(path.join(distCn, page.slug, 'index.html'), legalHtml, 'utf8');
  }

  // sitemap.xml / robots.txt
  const sitemapPaths = [
    '/',
    '/features/',
    '/ai/',
    '/security/',
    '/pricing/',
    '/docs/',
    '/demo/',
    '/en/',
    '/privacy/',
    '/terms/',
    '/refund/',
  ];
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapPaths
    .map((p) => `  <url><loc>${cnDomain}${p}</loc></url>`)
    .join('\n')}\n</urlset>\n`;
  fs.writeFileSync(path.join(distCn, 'sitemap.xml'), sitemapXml, 'utf8');
  fs.writeFileSync(
    path.join(distCn, 'robots.txt'),
    `User-agent: *\nAllow: /\nSitemap: ${cnDomain}/sitemap.xml\n`,
    'utf8',
  );

  // /app/ -> dist-cn/app/ and sync Zeru_web/app/
  buildPortal(cnConfig, cnDomain, globalDomain, '../dist-cn/app');
  const rootAppDir = path.join(ROOT_DIR, 'app');
  cleanDir(rootAppDir);
  copyDir(path.join(distCn, 'app'), rootAppDir);
  console.log('[build-site] Synced Zeru_web/app/ with dist-cn/app/');

  // /demo/ -> dist-cn/demo/ and sync Zeru_web/demo/
  buildDemo(cnConfig, '../dist-cn/demo');
  const rootDemoDir = path.join(ROOT_DIR, 'demo');
  cleanDir(rootDemoDir);
  copyDir(path.join(distCn, 'demo'), rootDemoDir);
  console.log('[build-site] Synced Zeru_web/demo/ with dist-cn/demo/');
}

/**
 * 国际站不再使用展示运行时（assets/showcase）：品牌改版后的 en / global 页面改用
 * assets/img/product 下的静态真实界面截图，展示运行时 bundle 内含的中文（CN-only）文案
 * 不应再随 dist-global 分发。源目录 assets/showcase 保持上游生成物原样，仅在构建时排除。
 */
function stripGlobalShowcase(distDir) {
  const showcaseDir = path.join(distDir, 'assets', 'showcase');
  const showcaseLoader = path.join(distDir, 'assets', 'js', 'showcase.js');
  let removed = false;
  if (fs.existsSync(showcaseDir)) {
    fs.rmSync(showcaseDir, { recursive: true, force: true });
    removed = true;
  }
  if (fs.existsSync(showcaseLoader)) {
    fs.rmSync(showcaseLoader, { force: true });
    removed = true;
  }
  if (removed) console.log('[build-site] Global showcase runtime excluded from dist-global');
}

function buildGlobalSite(cnConfig, globalConfig, assetHashes) {
  const distGlobal = path.join(ROOT_DIR, 'dist-global');
  const cnDomain = normalizeDomain(cnConfig.domain);
  const globalDomain = normalizeDomain(globalConfig.domain);

  cleanDir(distGlobal);
  copyDir(path.join(ROOT_DIR, 'assets'), path.join(distGlobal, 'assets'));
  stripGlobalShowcase(distGlobal);

  const sharedMeta = {
    edition: 'global',
    globalUrl: globalDomain,
    ogImage: `${globalDomain}/assets/img/zeru-og.png`,
    assetHashes,
  };

  // / (English default)
  const globalRootHtml = rewriteHeadMetadata(
    fs.readFileSync(path.join(ROOT_DIR, 'global', 'index.html'), 'utf8'),
    {
      ...sharedMeta,
      canonicalUrl: `${globalDomain}/`,
      alternates: [
        { hreflang: 'en', href: `${globalDomain}/` },
        { hreflang: 'zh-CN', href: `${globalDomain}/zh/` },
        { hreflang: 'x-default', href: `${globalDomain}/` },
      ],
      ogUrl: `${globalDomain}/`,
    },
  );
  fs.writeFileSync(path.join(distGlobal, 'index.html'), globalRootHtml, 'utf8');

  // /zh/ (Global Chinese)
  ensureDir(path.join(distGlobal, 'zh'));
  const globalZhHtml = rewriteHeadMetadata(
    fs.readFileSync(path.join(ROOT_DIR, 'global', 'zh', 'index.html'), 'utf8'),
    {
      ...sharedMeta,
      canonicalUrl: `${globalDomain}/zh/`,
      alternates: [
        { hreflang: 'en', href: `${globalDomain}/` },
        { hreflang: 'zh-CN', href: `${globalDomain}/zh/` },
        { hreflang: 'x-default', href: `${globalDomain}/` },
      ],
      ogUrl: `${globalDomain}/zh/`,
    },
  );
  fs.writeFileSync(path.join(distGlobal, 'zh', 'index.html'), globalZhHtml, 'utf8');

  // /docs/ (English docs)
  ensureDir(path.join(distGlobal, 'docs'));
  fs.copyFileSync(
    path.join(ROOT_DIR, 'docs', 'docs.css'),
    path.join(distGlobal, 'docs', 'docs.css'),
  );
  const globalDocsHtml = rewriteHeadMetadata(
    fs.readFileSync(path.join(ROOT_DIR, 'docs', 'en', 'index.html'), 'utf8'),
    {
      ...sharedMeta,
      canonicalUrl: `${globalDomain}/docs/`,
      alternates: [
        { hreflang: 'en', href: `${globalDomain}/docs/` },
        { hreflang: 'zh-CN', href: `${globalDomain}/zh/docs/` },
        { hreflang: 'x-default', href: `${globalDomain}/docs/` },
      ],
      ogUrl: `${globalDomain}/docs/`,
    },
  );
  fs.writeFileSync(path.join(distGlobal, 'docs', 'index.html'), globalDocsHtml, 'utf8');

  // /zh/docs/ (Chinese docs sanitized for Global)
  ensureDir(path.join(distGlobal, 'zh', 'docs'));
  fs.copyFileSync(
    path.join(ROOT_DIR, 'docs', 'docs.css'),
    path.join(distGlobal, 'zh', 'docs', 'docs.css'),
  );
  const rawZhDocs = fs.readFileSync(path.join(ROOT_DIR, 'docs', 'index.html'), 'utf8');
  const sanitizedZhDocs = sanitizeZhDocsForGlobal(rawZhDocs, globalConfig);
  const globalZhDocsHtml = rewriteHeadMetadata(sanitizedZhDocs, {
    ...sharedMeta,
    canonicalUrl: `${globalDomain}/zh/docs/`,
    alternates: [
      { hreflang: 'en', href: `${globalDomain}/docs/` },
      { hreflang: 'zh-CN', href: `${globalDomain}/zh/docs/` },
      { hreflang: 'x-default', href: `${globalDomain}/docs/` },
    ],
    ogUrl: `${globalDomain}/zh/docs/`,
  });
  fs.writeFileSync(path.join(distGlobal, 'zh', 'docs', 'index.html'), globalZhDocsHtml, 'utf8');

  // Legal pages: /privacy/, /terms/, /refund/
  const legalPages = [
    { src: 'privacy.html', slug: 'privacy' },
    { src: 'terms.html', slug: 'terms' },
    { src: 'refund.html', slug: 'refund' },
  ];
  for (const page of legalPages) {
    ensureDir(path.join(distGlobal, page.slug));
    const html = rewriteHeadMetadata(
      fs.readFileSync(path.join(ROOT_DIR, 'legal', page.src), 'utf8'),
      {
        ...sharedMeta,
        canonicalUrl: `${globalDomain}/${page.slug}/`,
        alternates: [{ hreflang: 'en', href: `${globalDomain}/${page.slug}/` }],
        ogUrl: `${globalDomain}/${page.slug}/`,
      },
    );
    fs.writeFileSync(path.join(distGlobal, page.slug, 'index.html'), html, 'utf8');
  }

  // /app/ -> dist-global/app/
  buildPortal(globalConfig, cnDomain, globalDomain, '../dist-global/app');

  // /demo/ -> dist-global/demo/
  buildDemo(globalConfig, '../dist-global/demo');
}

function main() {
  const { site } = parseArgs(process.argv.slice(2));
  const cnConfig = readSiteConfig('cn');
  const globalConfig = readSiteConfig('global');

  if (process.env.ZERU_GLOBAL_DOMAIN && process.env.ZERU_GLOBAL_DOMAIN.trim()) {
    const overridden = normalizeDomain(process.env.ZERU_GLOBAL_DOMAIN);
    globalConfig.domain = overridden;
    cnConfig.peerSiteUrl = overridden;
  } else {
    globalConfig.domain = normalizeDomain(globalConfig.domain);
  }
  cnConfig.domain = normalizeDomain(cnConfig.domain);

  const assetHashes = getAssetHashes();

  if (site === 'cn' || site === 'all') {
    buildCnSite(cnConfig, globalConfig, assetHashes);
  }
  if (site === 'global' || site === 'all') {
    buildGlobalSite(cnConfig, globalConfig, assetHashes);
  }

  console.log(`[build-site] Done (${site}).`);
}

main();
