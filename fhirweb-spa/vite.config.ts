import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  base: '/smartapp',
  plugins: [
    react(),
    {
      name: 'redirect-root',
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          if (req.url === '/' || req.url === '') {
            _res.writeHead(302, { Location: '/smartapp' });
            _res.end();
          } else {
            next();
          }
        });
      },
    },
  ],
  server: {
    host: '0.0.0.0',
    port: 3000,
    open: '/smartapp',
    proxy: {
      // Proxy FHIR API requests for public APIs without CORS headers
      '/fhir-proxy': {
        target: 'http://hapi.fhir.org',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/fhir-proxy/, '/baseR5'),
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('/node_modules/')) return;
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) {
            return 'react-vendor';
          }
          if (
            /\/node_modules\/(react-router|react-router-dom|@remix-run\/router)\//.test(
              id,
            )
          ) {
            return 'router-vendor';
          }
          if (
            /\/node_modules\/(?:@reduxjs\/toolkit|redux|react-redux|immer|reselect)\//.test(
              id,
            )
          ) {
            return 'state-vendor';
          }
          if (
            /\/node_modules\/(?:fhir-kit-client|fhirclient|cross-fetch|es6-promise|isomorphic-webcrypto|js-base64|query-string|decode-uri-component)\//.test(
              id,
            )
          ) {
            return 'fhir-vendor';
          }
          if (
            /\/node_modules\/(?:@tanstack\/react-query|@tanstack\/query-core|@tanstack\/react-query-devtools)\//.test(
              id,
            )
          ) {
            return 'query-vendor';
          }
        },
      },
    },
  },
  resolve: {
    alias: {
      '@': '/src',
    },
  },
});
