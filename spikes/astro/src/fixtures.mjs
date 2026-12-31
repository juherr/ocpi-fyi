import { globSync } from 'node:fs'

// The pages of #34: large 2.3.0 modules, a Markdown source, a deprecated version and an extension.
const REPRESENTATIVE = [
  '2.3.0/spec/mod_locations',
  '2.3.0/spec/mod_tariffs',
  '2.3.0/spec/mod_payments',
  '2.3.0/spec/transport_and_format',
  '2.3.0/spec/types',
  '2.1.1/spec/mod_locations',
  '2.2.0/spec/mod_cdrs',
  '2.2.1/extensions/mod_autocharge_roaming',
  '2.3.0/extensions/mod_autocharge_roaming'
]

// ALL_PAGES=1 takes every page that comes from a specification or an extension.
export const FIXTURES = process.env.ALL_PAGES
  ? globSync('*/{spec,extensions}/*.html', { cwd: '../../public/ocpi' }).map((file) => file.replace(/\.html$/, '')).sort()
  : REPRESENTATIVE
