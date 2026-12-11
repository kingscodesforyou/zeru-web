import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function htmlDemoMetadataPlugin(): Plugin {
  const isGlobal = process.env.VITE_SITE_EDITION === 'global';
  const defaultLocale = process.env.VITE_DEFAULT_LOCALE || (isGlobal ? 'en' : 'zh-CN');

  return {
    name: 'zeru-demo-html-metadata',
    transformIndexHtml(html) {
      let next = html.replace(/<html\s+lang="[^"]*"/i, `<html lang="${defaultLocale}"`);
      next = next.replace(
        /<title>[^<]*<\/title>/i,
        isGlobal
          ? '<title>Live Demo — Zeru</title>'
          : '<title>在线体验 — 泽录 Zeru</title>',
      );
      const description = isGlobal
        ? 'A no sign-in, local-only interactive demo: three manager layouts, nested notes and tags, search syntax, and a plan-preview-execute-undo AI loop.'
        : '免登录、纯本地的在线体验：三视图管理器、层级便签、嵌套标签、搜索语法与 AI 计划-预览-执行-撤销。';
      next = next.replace(
        /(<meta\s+name="description"\s+content=")[^"]*(")/i,
        `$1${description}$2`,
      );
      const metaTags = [
        `<meta name="zeru-site-edition" content="${isGlobal ? 'global' : 'cn'}" />`,
        '<meta name="robots" content="noindex,follow" />',
      ].join('\n  ');
      return next.replace('</head>', `  ${metaTags}\n</head>`);
    },
  };
}

export default defineConfig({
  plugins: [react(), htmlDemoMetadataPlugin()],
  base: '/demo/',
  build: {
    outDir: process.env.VITE_OUT_DIR || '../demo',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        // Split the large single bundle so React and the Tiptap editor are
        // cached separately from the app code.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('@tiptap') || id.includes('prosemirror')) return 'editor';
          return 'vendor';
        },
      },
    },
  },
  server: {
    port: 5175,
  },
});
