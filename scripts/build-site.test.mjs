import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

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
    'app/index.html',
    'assets/css/style.css',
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

  const enHtml = fs.readFileSync(path.join(DIST_CN, 'en', 'index.html'), 'utf8');
  assert.match(enHtml, /<link rel="canonical" href="https:\/\/zeru\.zhuriver\.com\/en\/">/);
  assert.match(enHtml, /<meta name="zeru-site-edition" content="cn">/);

  const docsHtml = fs.readFileSync(path.join(DIST_CN, 'docs', 'index.html'), 'utf8');
  assert.match(docsHtml, /<link rel="canonical" href="https:\/\/zeru\.zhuriver\.com\/docs\/">/);

  const distCnAppHtml = fs.readFileSync(path.join(DIST_CN, 'app', 'index.html'), 'utf8');
  const rootAppHtml = fs.readFileSync(path.join(ROOT_DIR, 'app', 'index.html'), 'utf8');
  assert.equal(distCnAppHtml, rootAppHtml, 'Zeru_web/app/index.html must match dist-cn/app/index.html');
  assert.match(distCnAppHtml, /<meta name="zeru-site-edition" content="cn" \/>/);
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
  assert.match(rootHtml, /https:\/\/github\.com\/kingofhumen-hash\/Zeru\/releases/);

  const zhHtml = fs.readFileSync(path.join(DIST_GLOBAL, 'zh', 'index.html'), 'utf8');
  assert.match(zhHtml, /<link rel="canonical" href="https:\/\/zeru\.cc\/zh\/">/);
  assert.match(zhHtml, /<link rel="alternate" hreflang="en" href="https:\/\/zeru\.cc\/">/);

  const docsHtml = fs.readFileSync(path.join(DIST_GLOBAL, 'docs', 'index.html'), 'utf8');
  assert.match(docsHtml, /<link rel="canonical" href="https:\/\/zeru\.cc\/docs\/">/);
  assert.match(docsHtml, /<link rel="alternate" hreflang="zh-CN" href="https:\/\/zeru\.cc\/zh\/docs\/">/);

  const zhDocsHtml = fs.readFileSync(path.join(DIST_GLOBAL, 'zh', 'docs', 'index.html'), 'utf8');
  assert.match(zhDocsHtml, /<link rel="canonical" href="https:\/\/zeru\.cc\/zh\/docs\/">/);
  assert.match(zhDocsHtml, /\.\.\/\.\.\/assets\/css\/style\.css/);

  const portalHtml = fs.readFileSync(path.join(DIST_GLOBAL, 'app', 'index.html'), 'utf8');
  assert.match(portalHtml, /<html lang="en">/);
  assert.match(portalHtml, /<meta name="zeru-site-edition" content="global" \/>/);
  assert.doesNotMatch(portalHtml, /泽录/);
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
  ];

  const allFiles = walkFiles(DIST_GLOBAL).filter(isTextAsset);
  assert.ok(allFiles.length > 0, 'Expected text assets in dist-global');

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

    // Any remaining zhuriver.com occurrence in HTML must be either meta zeru-cn-url or explicit cross-region notice
    const lines = html.split(/\r?\n/);
    for (let idx = 0; idx < lines.length; idx += 1) {
      if (/zhuriver\.com/i.test(lines[idx])) {
        const context = lines.slice(Math.max(0, idx - 2), idx + 3).join('\n');
        const isAllowed =
          /name="zeru-cn-url"/i.test(lines[idx]) ||
          /cross-region-notice|跨区隔离|Regional isolation/i.test(context);
        assert.ok(
          isAllowed,
          `Unexpected zhuriver.com reference in dist-global/${rel}:${idx + 1}: ${lines[idx]}`,
        );
      }
    }
  }
});
