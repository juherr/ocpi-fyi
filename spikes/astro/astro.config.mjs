import { defineConfig } from 'astro/config'

export default defineConfig({
  output: 'static',
  outDir: `./dist/${process.env.RENDERER ?? 'antora'}`,
  // Keeps the published .html routes.
  build: { format: 'file' },
  devToolbar: { enabled: false }
})
