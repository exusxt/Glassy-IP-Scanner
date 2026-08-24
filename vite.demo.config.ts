import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Standalone browser build of the renderer for the GitHub Pages live preview.
 * It compiles only src/demo (which mounts the real App against the in-memory
 * mock API) — no Electron main/preload bundles are involved. Relative base so
 * the artifact works both on the project Pages URL and in local previews.
 */
export default defineConfig({
  root: 'src/demo',
  plugins: [react()],
  base: './',
  build: {
    outDir: '../../demo-dist',
    emptyOutDir: true,
    target: 'es2022'
  }
})
