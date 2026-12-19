import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    rolldownOptions: {
      input: [
        'index.html',
        'opening.html',
        'level2.html',
        'selfie-demo.html',
        'passage-ep6.html',
        'prism-combat.html',
        'boss-preview.html',
      ],
    },
  },
})
