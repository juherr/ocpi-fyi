import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { parse, serialize } from 'parse5'
import YAML from 'yaml'

// Astro bundles this file, so import.meta does not give its source path. npm runs the build from spikes/astro.
const root = path.resolve('../..')

// Antora stays the renderer: Astro takes the article of the built page and adds its own layout.
async function renderWithAntora(id) {
  const html = await readFile(path.join(root, 'public/ocpi', `${id}.html`), 'utf8')
  const find = (node, name, className) => {
    if (node.nodeName === name && node.attrs.some((entry) => entry.name === 'class' && entry.value.split(' ').includes(className))) return node
    for (const child of node.childNodes ?? []) {
      const found = find(child, name, className)
      if (found) return found
    }
  }
  const document = parse(html)
  const link = find(document, 'div', 'edit-this-page').childNodes.find((node) => node.nodeName === 'a')
  return {
    title: find(document, 'h1', 'page').childNodes[0].value,
    html: serialize(find(document, 'article', 'doc')),
    source: link.attrs.find((entry) => entry.name === 'href').value
  }
}

// Asciidoctor.js alone, on the sources that tools/generate-antora-components.js normalized.
async function renderWithAsciidoctor(id) {
  const { convert } = await import('@asciidoctor/core')
  const [version, section, name] = id.split('/')
  const module = path.join(root, 'antora/components', `ocpi-${version}`, 'modules/ROOT')
  const page = await readFile(path.join(module, 'pages', section, `${name}.adoc`), 'utf8')
  const partial = page.match(/include::partial\$(.+)\[\]/)[1]
  const partialPath = path.join(module, 'partials', partial)
  const { asciidoc } = YAML.parse(await readFile(path.join(root, 'antora-playbook.yml'), 'utf8'))
  const title = page.match(/^= (.+)$/m)[1]
  const html = await convert(await readFile(partialPath, 'utf8'), {
    safe: 'safe',
    base_dir: path.dirname(partialPath),
    attributes: {
      ...asciidoc.attributes,
      icons: 'font',
      sectanchors: '',
      imagesdir: '../_images',
      relfileprefix: '../',
      'source-highlighter': 'highlight.js'
    }
  })
  return {
    title,
    html: `<h1 class="page">${title}</h1>\n${html}`,
    source: page.match(/^:page-upstream-edit-url: (.+)$/m)?.[1]
  }
}

export const render = process.env.RENDERER === 'asciidoctor' ? renderWithAsciidoctor : renderWithAntora
