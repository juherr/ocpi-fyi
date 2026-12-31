import { createRequire } from 'node:module'
import path from 'node:path'
import { FIXTURES } from './src/fixtures.mjs'

const root = path.resolve(import.meta.dirname, '../..')
const { compareInventories, inventorySite } = createRequire(import.meta.url)('../../tools/site-inventory.js')
const routes = FIXTURES.map((id) => `/ocpi/${id}.html`)
const baseline = inventorySite(path.join(root, 'public'))

for (const renderer of ['antora', 'asciidoctor']) {
  const differences = compareInventories(baseline, inventorySite(path.join(import.meta.dirname, 'dist', renderer)), routes)
  console.log(`\n${renderer}: ${differences.length} differences on ${routes.length} pages`)
  for (const { category, route, detail } of differences) console.log(`- ${category} ${route}: ${detail}`)
}
