'use strict'

const path = require('node:path')

// The Antora site is built in public/, the Astro portal in dist/. The same API and search tools serve both.
const SITE_DIR = path.resolve(process.env.SITE_DIR || 'public')

module.exports = {
  SITE_DIR,
  SITE_API_DIR: path.join(SITE_DIR, 'api'),
  // Outside of the site, so that no staging file is published.
  API_CACHE_DIR: path.resolve('.cache', 'api')
}
