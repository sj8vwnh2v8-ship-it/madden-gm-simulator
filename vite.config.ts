/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/madden-gm-simulator/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt', // new versions wait for the user's tap (after the game is saved)
      includeAssets: ['apple-touch-icon.png', 'favicon.svg'],
      manifest: {
        name: 'GM Simulator',
        short_name: 'GM Sim',
        description: 'Single-player pro football general manager simulator',
        theme_color: '#0d1117',
        background_color: '#0d1117',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/madden-gm-simulator/',
        scope: '/madden-gm-simulator/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png,svg}'] },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'], exclude: process.env.CALIBRATE ? [] : ['src/dev/**'],
    testTimeout: 60000,
  },
});
