import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => ({
  base: './',
  // Pages 主模块从已校验的 Blob 执行，资源应相对入口页解析。
  experimental: mode === 'pages' ? {
    renderBuiltUrl(filename, { hostType }) {
      if (hostType === 'js') return { runtime: `new URL(${JSON.stringify(filename)}, document.baseURI).href` };
      return { relative: true };
    },
  } : {},
  assetsInclude: ['**/*.bin'],
  plugins: mode === 'pages' ? [] : [viteSingleFile()],
  build: {
    target: 'es2022', chunkSizeWarningLimit: 12000,
    ...(mode === 'pages' && { outDir: 'dist-pages', assetsInlineLimit: 0 }),
  },
  server: { watch: { ignored: ['**/mapdata/**', '**/*备份/**', '**/参考/**', '**/shots/**'] } },
}));
