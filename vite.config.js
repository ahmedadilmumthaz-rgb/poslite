import { defineConfig } from 'vite';

// Plugin: disable Vite's import-analysis transform for local .js files.
// Our vanilla JS uses template literals with HTML (<div>, <span>) which the
// import-analysis parser misinterprets as JSX. All imports use explicit .js
// extensions and absolute paths, so import analysis is unnecessary.
function disableImportAnalysis() {
  return {
    name: 'disable-import-analysis',
    configResolved(config) {
      const plugin = config.plugins.find(p => p.name === 'vite:import-analysis');
      if (plugin && plugin.transform) {
        const original = plugin.transform;
        plugin.transform = function (code, id) {
          if (id.endsWith('.js') && !id.includes('node_modules')) {
            return null; // skip import analysis for local .js files
          }
          return original.call(this, code, id);
        };
      }
    },
  };
}

export default defineConfig({
  root: '.',
  plugins: [disableImportAnalysis()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsDir: 'assets',
    rollupOptions: {
      input: 'index.html',
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      '/admin': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  resolve: {
    alias: {
      '@': '/src',
    },
  },
  esbuild: false,
  optimizeDeps: {
    entries: [],
  },
});
