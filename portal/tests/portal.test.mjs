// Checks the built portal in dist/. Run `npm run build:portal` first.
// CHROME_PATH selects the browser; the default is an installed Chrome, as on the GitHub runners.
import assert from 'node:assert/strict'
import { existsSync, globSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import siteInventory from '../../tools/site-inventory.js'

const SITE = path.resolve('dist')
const VERSIONS = ['2.3.0', '2.2.1', '2.2.0', '2.1.1']
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.wasm': 'application/wasm' }

let server, browser, origin

before(async () => {
  server = createServer(({ url }, response) => {
    let file = path.join(SITE, decodeURIComponent(new URL(url, 'http://localhost').pathname))
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html')
    if (!existsSync(file)) return response.writeHead(404).end()
    response.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${server.address().port}`
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
})

after(async () => {
  await browser?.close()
  server?.close()
})

async function open(route, options = {}) {
  const page = await browser.newPage(options)
  page.errors = []
  page.on('pageerror', (error) => page.errors.push(error.message))
  await page.goto(origin + route)
  return page
}

test('the site has only the expected folders, and no staging file', () => {
  assert.deepEqual(readdirSync(SITE).sort(), ['_portal', 'api', 'index.html', 'ocpi', 'pagefind'])
  assert.deepEqual(globSync('**/.*', { cwd: SITE }), [])
})

test('every page has the disclaimer, one title, and links to all versions', () => {
  const { pages } = siteInventory.inventorySite(SITE)
  const routes = Object.keys(pages).filter((route) => route.startsWith('/ocpi/'))
  assert.ok(routes.length > 100)
  for (const route of routes) {
    const html = readFileSync(path.join(SITE, route), 'utf8')
    assert.match(html, /not affiliated with or endorsed by/, route)
    assert.equal(html.match(/<h1 class="page"/g).length, 1, route)
    const selector = html.match(/<nav class="version-selector".*?<\/nav>/s)[0]
    for (const version of VERSIONS) assert.ok(selector.includes(`href="/ocpi/${version}/`), `${route}: ${version}`)
  }
})

test('only the pages with a diagram load Mermaid', async () => {
  const page = await browser.newPage()
  await page.route('https://cdn.jsdelivr.net/**', (route) => route.abort())
  const requested = []
  page.on('request', (request) => { if (request.url().includes('mermaid')) requested.push(new URL(page.url()).pathname) })
  await page.goto(`${origin}/ocpi/2.3.0/spec/types.html`)
  assert.equal(requested.length, 0)
  await page.goto(`${origin}/ocpi/2.3.0/extensions/mod_autocharge_roaming.html`)
  assert.equal(requested.length, 1)
  await page.close()
})

test('the home of each version links to its API tools, when it has some', async () => {
  for (const version of VERSIONS) {
    const page = await open(`/ocpi/${version}/index.html`)
    const cards = await page.locator('.cards a').evaluateAll((links) => links.map((link) => link.getAttribute('href')))
    assert.equal(cards.includes(`/api/${version}/`), version !== '2.2.0', version)
    for (const card of cards) assert.equal((await page.request.get(origin + card)).status(), 200, card)
    await page.close()
  }
})

test('the version list keeps the module, or goes to the home of the version', async () => {
  const page = await open('/ocpi/2.3.0/spec/mod_payments.html')
  await page.locator('.version-selector a', { hasText: '2.2.1' }).click()
  assert.equal(new URL(page.url()).pathname, '/ocpi/2.2.1/index.html')
  await page.goto(`${origin}/ocpi/2.3.0/spec/mod_cdrs.html`)
  await page.locator('.version-selector a', { hasText: '2.1.1' }).click()
  assert.equal(new URL(page.url()).pathname, '/ocpi/2.1.1/spec/mod_cdrs.html')
  await page.goto(`${origin}/ocpi/2.3.0/extensions/mod_autocharge_roaming.html`)
  await page.locator('.version-selector a', { hasText: '2.2.1' }).click()
  assert.equal(new URL(page.url()).pathname, '/ocpi/2.2.1/extensions/mod_autocharge_roaming.html')
  await page.close()
})

test('a specification page shows its source, and a deprecated version its notice', async () => {
  const page = await open('/ocpi/2.2.0/spec/mod_cdrs.html')
  assert.match(await page.locator('.edit-this-page a').getAttribute('href'), /^https:\/\/github\.com\/ocpi\/ocpi\//)
  assert.equal(await page.locator('.version-notice a').getAttribute('href'), '/ocpi/2.3.0/spec/mod_cdrs.html')
  await page.close()
})

test('the search opens with the keyboard, filters by version and closes with Escape', async () => {
  const page = await open('/ocpi/2.3.0/index.html')
  await page.keyboard.press('/')
  await page.locator('#search input').fill('signed data')
  await page.locator('.pagefind-ui__result-link').first().waitFor()
  await page.locator('#search-version').selectOption('2.2.1')
  await page.waitForFunction(() => {
    const links = [...document.querySelectorAll('.pagefind-ui__result-title .pagefind-ui__result-link')]
    return links.length > 0 && links.every((link) => link.getAttribute('href').startsWith('/ocpi/2.2.1/'))
  })
  await page.keyboard.press('Escape')
  if (await page.locator('.search-dialog').isVisible()) await page.keyboard.press('Escape')
  assert.equal(await page.locator('.search-dialog').isVisible(), false)
  assert.deepEqual(page.errors, [])
  await page.close()
})

test('the keyboard reaches the content and the menus', async () => {
  const page = await open('/ocpi/2.3.0/spec/types.html')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'content')
  const summary = page.locator('.menu summary').first()
  await summary.focus()
  await page.keyboard.press('Enter')
  assert.ok(await page.locator('.menu ul').first().isVisible())
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.menu ul').first().isVisible(), false)
  await page.close()
})

test('a phone gets a folded menu and no horizontal scroll', async () => {
  for (const route of ['/ocpi/2.3.0/index.html', '/ocpi/2.3.0/spec/mod_locations.html', '/ocpi/2.3.0/services.html', '/ocpi/2.3.0/library.html']) {
    const page = await open(route, { viewport: { width: 375, height: 740 } })
    assert.equal(await page.locator('.sidebar-nav').isVisible(), false)
    await page.locator('.sidebar-toggle').click()
    assert.ok(await page.locator('.sidebar-nav').isVisible())
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), route)
    await page.close()
  }
})

test('without JavaScript the navigation stays visible', async () => {
  const page = await open('/ocpi/2.3.0/index.html', { javaScriptEnabled: false, viewport: { width: 375, height: 740 } })
  assert.ok(await page.locator('.sidebar-nav').isVisible())
  assert.equal(await page.locator('.search-open').isVisible(), false)
  await page.close()
})

test('the catalogue filters narrow the list, and a link to a hidden entry clears them', async () => {
  const page = await open('/ocpi/2.3.0/services.html')
  const cards = page.locator('.jh-service-card')
  const total = await cards.count()
  await page.locator('.catalogue-filters label', { hasText: 'Role' }).locator('select').selectOption('Hub')
  const hubs = await cards.filter({ visible: true }).count()
  assert.ok(hubs > 0 && hubs < total)
  assert.equal(await page.locator('.catalogue-filters output').textContent(), `${hubs} of ${total} services`)
  await page.evaluate(() => { location.hash = document.querySelector('.sect1[hidden] h2').id })
  await page.waitForFunction(() => !document.querySelector('.jh-service-card[hidden]'))

  await page.goto(`${origin}/ocpi/2.2.1/library.html`)
  await page.locator('.catalogue-filters label', { hasText: 'Activity' }).locator('select').selectOption('Inactive')
  assert.deepEqual(await page.locator('.doc h2').filter({ visible: true }).allTextContents(), ['Inactive Libraries'])
  await page.locator('.catalogue-filters button').click()
  await page.waitForFunction(() => !document.querySelector('.doc tr[hidden]'))
  assert.deepEqual(page.errors, [])
  await page.close()
})

test('the catalogues are complete without JavaScript', async () => {
  const page = await open('/ocpi/2.3.0/services.html', { javaScriptEnabled: false })
  assert.ok(await page.locator('.jh-service-card').count() > 5)
  assert.equal(await page.locator('.catalogue-filters').count(), 0)
  await page.close()
})
