import path from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// Builds straight into the challenge folder, so GitHub Pages, insider and the
// local server serve plain files with no build step of their own. Everything
// in that folder (thumb.png included) comes from this app: edit here, then
// `npm run build`.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  build: {
    outDir: path.resolve(import.meta.dirname, '../../challenges/14-winter-layering-guide'),
    emptyOutDir: true,
  },
})
