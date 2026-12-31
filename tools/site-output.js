'use strict'

const path = require('node:path')

// Astro empties dist/ and writes the pages there. The API and search tools add their files afterwards.
const SITE_DIR = path.resolve('dist')

module.exports = {
  SITE_DIR,
  SITE_API_DIR: path.join(SITE_DIR, 'api'),
  // Outside of the site, so that no staging file is published.
  API_CACHE_DIR: path.resolve('.cache', 'api')
}
