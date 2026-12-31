import { globSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import type { APIRoute } from 'astro'
import { versionRoot, versions } from './site'

const TYPES: Record<string, string> = { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif' }

// Publishes the images of each version under /ocpi/<version>/_images/.
export function getStaticPaths() {
  return versions.flatMap(({ id: version }) => {
    const cwd = path.join(versionRoot(version), 'images')
    return globSync('**/*', { cwd })
      .filter((file) => statSync(path.join(cwd, file)).isFile())
      .map((file) => ({ params: { version, file } }))
  })
}

export const GET: APIRoute = ({ params }) => {
  const file = path.join(versionRoot(params.version!), 'images', params.file!)
  return new Response(readFileSync(file), { headers: { 'Content-Type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream' } })
}
