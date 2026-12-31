import { defineConfig } from 'vite'
import { guides, renderGuide } from './scripts/guides.mjs'

const entries = Object.keys(guides).map((path) => path.slice(1) + 'index.html')
export default defineConfig({
  plugins: [
    {
      name: 'static-game-guides',
      transformIndexHtml: {
        order: 'pre',
        handler(html, { filename }) {
          const path = Object.keys(guides).find((path) => filename.endsWith(path + 'index.html'))
          if (path) return renderGuide(path, html)
        },
      },
    },
  ],
  build: {
    rollupOptions: {
      input: ['index.html', ...entries],
    },
  },
})
