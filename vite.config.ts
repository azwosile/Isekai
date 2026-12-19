import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    rolldownOptions: { input: ['index.html', 'level2.html', 'selfie-demo.html', 'boss-preview.html'] },
  },
})
