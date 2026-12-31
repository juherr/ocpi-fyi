import { defineConfig } from 'astro/config'

// Astro ignores the files of src/pages that start with an underscore, so the published _images folders need an injected route.
const images = {
  name: 'ocpi-images',
  hooks: {
    'astro:config:setup': ({ injectRoute }) => injectRoute({
      pattern: '/ocpi/[version]/_images/[...file]',
      entrypoint: new URL('./src/lib/images.ts', import.meta.url)
    })
  }
}

export default defineConfig({
  site: 'https://ocpi.fyi',
  output: 'static',
  outDir: '../dist',
  // Keeps the published routes: page.html, and index.html for the home of a version.
  build: { format: 'preserve', assets: '_portal' },
  // The compression removes the space between a text and the link on the next line.
  compressHTML: false,
  integrations: [images],
  trailingSlash: 'ignore',
  devToolbar: { enabled: false }
})
