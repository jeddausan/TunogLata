import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// base './' lets the same build run at any address, including a GitHub Pages sub-folder.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      includeAssets: ['icon-180.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,woff2,png}'], globIgnores: ['launch/**'] },
      manifest: {
        name: 'TunogLata', short_name: 'TunogLata',
        description: 'Practice toolkit for bass players: tuner, metronome, chord detector, grooves and more. Works offline.',
        display: 'standalone', start_url: './', scope: './',
        background_color: '#fff6e5', theme_color: '#fff6e5',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
