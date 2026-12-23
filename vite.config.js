import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => ({
  base: './',
  assetsInclude: ['**/*.bin'],
  plugins: mode === 'pages' ? [] : [viteSingleFile()],
  build: {
    target: 'es2022', chunkSizeWarningLimit: 12000,
    ...(mode === 'pages' && { outDir: 'dist-pages', assetsInlineLimit: 0 }),
  },
  server: { watch: { ignored: ['**/mapdata/**', '**/*备份/**', '**/参考/**', '**/shots/**'] } },
}));
