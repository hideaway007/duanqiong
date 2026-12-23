import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  base: './',
  assetsInclude: ['**/*.bin'],
  plugins: [viteSingleFile()],
  build: { target: 'es2022', chunkSizeWarningLimit: 12000 },
  server: { watch: { ignored: ['**/mapdata/**', '**/*备份/**', '**/参考/**', '**/shots/**'] } },
});
