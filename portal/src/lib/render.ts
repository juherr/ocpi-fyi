import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { convert } from '@asciidoctor/core'
import hljs from 'highlight.js'
import { parseFragment, type DefaultTreeAdapterTypes } from 'parse5'
import YAML from 'yaml'
import { moduleRoot, ROOT, type Page } from './site'

export interface Heading {
  id: string
  text: string
  depth: number
}

// The attributes stay in the playbook while Antora builds the published site, so both read one list.
const { asciidoc } = YAML.parse(await readFile(path.join(ROOT, 'antora-playbook.yml'), 'utf8'))

const ENTITIES: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&amp;': '&' }

// Highlights during the build, so the pages need no script. Blocks with markup inside, such as callouts, stay as they are.
function highlightCode(html: string) {
  return html.replace(/(<code class="language-([\w-]+) hljs"[^>]*>)([^<]*)(<\/code>)/g, (block, open, language, code, close) => {
    if (!hljs.getLanguage(language)) return block
    const source = code.replace(/&(?:lt|gt|quot|#39|amp);/g, (entity: string) => ENTITIES[entity])
    return open + hljs.highlight(source, { language }).value + close
  })
}

function textOf(node: DefaultTreeAdapterTypes.Node): string {
  if ('value' in node) return node.value
  return 'childNodes' in node ? node.childNodes.map(textOf).join('') : ''
}

function headingsOf(html: string): Heading[] {
  const headings: Heading[] = []
  const visit = (node: DefaultTreeAdapterTypes.Node) => {
    if (node.nodeName === 'h2' || node.nodeName === 'h3') {
      const id = (node as DefaultTreeAdapterTypes.Element).attrs.find(({ name }) => name === 'id')?.value
      if (id) headings.push({ id, text: textOf(node).trim(), depth: Number(node.nodeName[1]) })
    }
    if ('childNodes' in node) node.childNodes.forEach(visit)
  }
  visit(parseFragment(html))
  return headings
}

export async function render({ version, id }: Page) {
  const root = moduleRoot(version)
  const page = await readFile(path.join(root, 'pages', `${id}.adoc`), 'utf8')
  // `partial$` is Antora's syntax. The partial takes the place of the include, and its folder resolves the nested ones.
  const partial = page.match(/^include::partial\$(.+)\[\]$/m)
  const partialPath = partial && path.join(root, 'partials', partial[1])
  const text = partialPath ? page.replace(partial[0], await readFile(partialPath, 'utf8').then((content) => () => content)) : page
  // `2.2.1@ocpi::page.adoc` is Antora's address of a page in another version.
  const source = text.replace(/xref:([\d.]+)@ocpi:(?:ROOT)?:/g, 'xref:../$1/')
  const base = '../'.repeat(id.split('/').length - 1)
  const html = await convert(source, {
    safe: 'safe',
    base_dir: partialPath ? path.dirname(partialPath) : path.join(root, 'pages'),
    attributes: {
      ...asciidoc.attributes,
      icons: 'font',
      sectanchors: '',
      imagesdir: `${base}_images`,
      relfileprefix: base,
      'source-highlighter': 'highlight.js'
    }
  }) as string
  return {
    html: highlightCode(html),
    headings: headingsOf(html),
    hasDiagram: html.includes('<pre class="mermaid">'),
    source: page.match(/^:page-upstream-edit-url: (.+)$/m)?.[1]
  }
}
