import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        useCredentials: true,
        includeAssets: [
          'favicon.ico',
          'icon.svg',
          'offline.html',
          'og-share.png',
          'assets/aistudio/1796471275654_cb5ad8e0.jpg',
        ],
        manifest: {
          id: '/',
          name: 'ROBEMA MFUMO — Mfumo wa Matokeo ya Shule',
          short_name: 'ROBEMA MFUMO',
          description:
            'Mfumo wa kisasa wa usimamizi wa mitihani, alama, tathmini ya ufaulu, na ripoti za wanafunzi.',
          theme_color: '#061816',
          background_color: '#061816',
          display: 'standalone',
          orientation: 'any',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          screenshots: [
            {
              src: '/og-share.png',
              sizes: '1200x630',
              type: 'image/png',
              form_factor: 'wide',
              label: 'ROBEMA MFUMO — Mfumo wa Matokeo ya Shule',
            },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          globPatterns: ['**/*.{js,css,html,ico,svg,woff,woff2}'],
          globIgnores: [
            '**/manifest.webmanifest',
            '**/manifest.json',
            '**/pwa-192x192.png',
            '**/pwa-512x512.png',
            '**/pwa-maskable-512x512.png',
            '**/apple-touch-icon.png',
            '**/robema-login.html',
            '**/assets/aistudio/**',
          ],
          manifestTransforms: [
            async (manifestEntries) => ({
              manifest: manifestEntries.filter((entry) => {
                const cleanUrl = entry.url.replace(/^\/+/, '');
                if (
                  /^(manifest\.(webmanifest|json)|pwa-.*\.png|apple-touch-icon\.png|robema-login\.html)$/i.test(
                    cleanUrl
                  )
                ) {
                  return false;
                }
                if (/^assets\/aistudio\//i.test(cleanUrl)) {
                  return false;
                }
                return true;
              }),
              warnings: [],
            }),
          ],
          maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//, /^\/assets\//, /^\/sw\.js$/, /^\/manifest\.(webmanifest|json)/],
          runtimeCaching: [
            {
              urlPattern: /\/assets\/aistudio\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'robema-aistudio-assets',
                expiration: {
                  maxEntries: 24,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/manifest\.(webmanifest|json)(\?.*)?$/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'robema-manifest-cache',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 4,
                  maxAgeSeconds: 60 * 60 * 24,
                },
              },
            },
            {
              urlPattern: /\/(pwa-.*\.png|apple-touch-icon\.png)(\?.*)?$/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'robema-static-pwa-icons',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 12,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
              },
            },
            {
              urlPattern: /\/api\/pwa-icon\/.*/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'robema-dynamic-pwa-icons',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 24,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
