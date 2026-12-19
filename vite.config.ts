import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    tailwindcss(),
    VitePWA({
      // The service worker is src/sw.ts, built to /sw.js (installed apps already use that address)
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt', // the user presses Reload (src/ui/appUpdate.ts); never reload by itself
      includeAssets: ['icon-128.png', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'VELA · เวลาและสมดุลชีวิต',
        short_name: 'VELA',
        description:
          'พื้นที่จัดการชีวิตประจำวัน แทร็กนิสัย บันทึกอารมณ์ งาน และกราฟสมดุลชีวิต พร้อมซิงค์ข้ามอุปกรณ์และใช้งานแบบออฟไลน์',
        theme_color: '#18181b',
        background_color: '#f8fafc',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        // Long-press the app icon (Android and desktop; iPhone ignores these). Handled by src/ui/launchActions.ts
        shortcuts: [
          { name: 'บันทึกอารมณ์', url: '/?action=mood', icons: [{ src: '/shortcut-mood.png', sizes: '96x96', type: 'image/png' }] },
          { name: 'เพิ่มงาน', url: '/?action=task', icons: [{ src: '/shortcut-task.png', sizes: '96x96', type: 'image/png' }] },
          { name: 'บันทึกนิสัย', url: '/?action=habit', icons: [{ src: '/shortcut-habit.png', sizes: '96x96', type: 'image/png' }] },
        ],
        // Android share sheet, photos only. Received by src/sw.ts (src/utils/shareInbox.ts)
        share_target: {
          action: '/share-target',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: { files: [{ name: 'photos', accept: ['image/*'] }] },
        },
        icons: [
          {
            src: '/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
        ],
      },
      injectManifest: {
        rollupFormat: 'iife', // registered as a classic script
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
      devOptions: {
        enabled: true,
        type: 'module',
      },
    }),
  ],
  server: {
    port: 3000,
    host: '0.0.0.0',
    hmr: process.env.DISABLE_HMR !== 'true',
  },
  preview: {
    port: 3000,
    host: '0.0.0.0',
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        // Firebase rarely changes: its own file stays cached when only the app code is updated
        manualChunks: (id) => (/node_modules\/(@firebase|firebase|idb)\//.test(id) ? 'firebase' : undefined),
      },
    },
  },
});
