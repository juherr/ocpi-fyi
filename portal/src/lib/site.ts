import { existsSync, globSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

// npm runs Astro from the root of the repository. Astro bundles this file, so import.meta does not give its source path.
export const ROOT = process.cwd()

// tools/generate-antora-components.js writes these pages. The Antora site reads the same ones until its removal (#38).
const COMPONENTS = path.join(ROOT, 'antora/components')

export interface Version {
  id: string
  label: string
  deprecated: boolean
  hasApi: boolean
}

export interface NavItem {
  title: string
  page?: string
  children: NavItem[]
}

export interface Page {
  version: string
  /** Path inside the version, without extension: `spec/mod_cdrs`. */
  id: string
  title: string
}

export const moduleRoot = (version: string) => path.join(COMPONENTS, `ocpi-${version}`, 'modules/ROOT')

function readVersion(id: string): Version {
  const descriptor = readFileSync(path.join(COMPONENTS, `ocpi-${id}`, 'antora.yml'), 'utf8')
  const label = descriptor.match(/^display_version: (.+)$/m)?.[1] ?? id
  return { id, label, deprecated: label !== id, hasApi: existsSync(path.join(ROOT, 'openapi', `ocpi-${id}`, 'openapi.yaml')) }
}

export const versions: Version[] = readdirSync(COMPONENTS)
  .filter((name) => name.startsWith('ocpi-'))
  .map((name) => readVersion(name.slice('ocpi-'.length)))
  .sort((a, b) => b.id.localeCompare(a.id, undefined, { numeric: true }))

export const latest = versions.find(({ deprecated }) => !deprecated)!

export const pages: Page[] = versions.flatMap(({ id: version }) =>
  globSync('**/*.adoc', { cwd: path.join(moduleRoot(version), 'pages') }).sort().map((file) => ({
    version,
    id: file.replace(/\.adoc$/, ''),
    title: readFileSync(path.join(moduleRoot(version), 'pages', file), 'utf8').match(/^= (.+)$/m)![1]
  })))

export const hasPage = (version: string, id: string) => pages.some((page) => page.version === version && page.id === id)

export const pageUrl = (version: string, id: string) => `/ocpi/${version}/${id}.html`

// The same page in another version, or the home of that version when it has no such page.
export function switchTarget(version: string, id: string) {
  const found = hasPage(version, id)
  return { url: pageUrl(version, found ? id : 'index'), found }
}

export function navigation(version: string): NavItem[] {
  const items: NavItem[] = []
  for (const line of readFileSync(path.join(moduleRoot(version), 'nav.adoc'), 'utf8').split('\n')) {
    const entry = line.match(/^(\*+) (?:xref:(.+)\.adoc\[(.+)\]|(.+))$/)
    if (!entry) continue
    const item: NavItem = { title: entry[3] ?? entry[4], page: entry[2], children: [] }
    if (entry[1].length === 1) items.push(item)
    else items.at(-1)!.children.push(item)
  }
  return items
}
