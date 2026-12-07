import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';

function htmlSiteMetadataPlugin(): Plugin {
  const isGlobal = process.env.VITE_SITE_EDITION === 'global';
  const defaultLocale = process.env.VITE_DEFAULT_LOCALE || (isGlobal ? 'en' : 'zh-CN');
  const cnDomain = process.env.VITE_CN_DOMAIN || 'https://zeru.zhuriver.com';
  const globalDomain = process.env.VITE_GLOBAL_DOMAIN || 'https://zeru.app';

  return {
    name: 'zeru-html-site-metadata',
    transformIndexHtml(html) {
      let next = html.replace(/<html\s+lang="[^"]*"/i, `<html lang="${defaultLocale}"`);
      if (isGlobal) {
        next = next.replace(/<title>[^<]*<\/title>/i, '<title>Zeru Account &amp; Billing — Zeru</title>');
      }
      const metaTags = [
        `<meta name="zeru-site-edition" content="${isGlobal ? 'global' : 'cn'}" />`,
        isGlobal ? null : `<meta name="zeru-cn-url" content="${cnDomain}" />`,
        `<meta name="zeru-global-url" content="${globalDomain}" />`,
      ]
        .filter(Boolean)
        .join('\n  ');
      return next.replace('</head>', `  ${metaTags}\n</head>`);
    },
  };
}

export default defineConfig({
  plugins: [react(), htmlSiteMetadataPlugin()],
  base: '/app/',
  build: {
    outDir: process.env.VITE_OUT_DIR || '../app',
    emptyOutDir: true,
  },
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:8790',
      '/cloud': 'http://127.0.0.1:8787',
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test-setup.ts',
  },
});
