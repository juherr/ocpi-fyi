'use strict'

const assert = require('node:assert/strict')
const test = require('node:test')
const { librariesForVersion, parseLibraries, parseServices, readLibraries, readServices, servicesForVersion } = require('./catalogues')

const library = {
  name: 'org/repo',
  url: 'https://github.com/org/repo',
  technology: 'Java',
  activity: 'Active',
  notes: 'A library.',
  versions: { '2.2.1': 'Supported', '2.1.1': 'Planned' }
}
const HEADER = 'company_name,service_name,category,website_url,product_url,catalog_versions,ocpi_versions,roles_supported,geographic_coverage,target_customers,notes,sponsorship_tier,source_urls,last_verified_date,active'
const SERVICE = 'Acme,Acme Hub,Roaming Hub,https://acme.example/,,all,2.2.1,Hub,Europe,CPO,"Hub, for all.",none,https://acme.example/,2026-02-12,yes'

test('the published catalogues are valid', () => {
  assert.ok(readLibraries().length)
  assert.ok(readServices().length)
})

test('a library appears only in its versions, with the status of each version', () => {
  const libraries = parseLibraries(JSON.stringify([library]))
  assert.equal(librariesForVersion(libraries, '2.2.1')[0].versionStatus, 'Supported')
  assert.equal(librariesForVersion(libraries, '2.1.1')[0].versionStatus, 'Planned')
  assert.deepEqual(librariesForVersion(libraries, '2.3.0'), [])
})

test('malformed and duplicate libraries are refused', () => {
  const parse = (...entries) => () => parseLibraries(JSON.stringify(entries))
  assert.throws(() => parseLibraries('{}'), /the root must be an array/)
  assert.throws(parse(library, null), /entry 2 must be an object/)
  assert.throws(parse(library, library), /duplicate/)
  assert.doesNotThrow(parse(library, { ...library, technology: 'Go' }))
  assert.throws(parse({ ...library, activity: 'Dormant' }), /activity/)
  assert.throws(parse({ ...library, versions: { '2.2': 'Supported' } }), /unknown version 2\.2/)
  assert.throws(parse({ ...library, technology: 42 }), /technology must be a non-empty string/)
  assert.throws(parse({ ...library, notes: ' ' }), /notes must be a non-empty string/)
  assert.throws(parse({ ...library, pushedAt: '2026-01-01' }), /unknown field pushedAt/)
})

test('malformed and duplicate services are refused', () => {
  const parse = (...rows) => () => parseServices([HEADER, ...rows].join('\n'))
  assert.equal(parse(SERVICE)()[0].notes, 'Hub, for all.')
  assert.throws(parse(SERVICE, SERVICE), /duplicate Acme/)
  assert.throws(parse(SERVICE.replace('Roaming Hub', 'Roaming')), /unknown category/)
  assert.throws(parse(SERVICE.replace('2026-02-12', 'February')), /last_verified_date/)
  assert.throws(parse(SERVICE.replace('2.2.1', '2.2.2')), /unknown OCPI version 2\.2\.2/)
  assert.throws(parse(SERVICE.replace('2.2.1', '2.2.1|Unknown')), /unknown OCPI version Unknown/)
  assert.throws(parse(SERVICE.replace('2.2.1', '')), /ocpi_versions must list versions or be Unknown/)
  assert.throws(parse(SERVICE.replace(',yes', '')), /14 cells instead of 15/)
})

test('a service appears in the versions that it declares, and 2.2 means 2.2.0', () => {
  const versions = (row) => ['2.3.0', '2.2.1', '2.2.0', '2.1.1']
    .filter((version) => servicesForVersion(parseServices(`${HEADER}\n${row}`), version).length)
  assert.deepEqual(versions(SERVICE.replace('2.2.1', '2.1.1|2.2')), ['2.2.0', '2.1.1'])
  assert.deepEqual(parseServices(`${HEADER}\n${SERVICE.replace('2.2.1', '2.2|2.2.0')}`)[0].ocpiVersions, ['2.2.0'])
  assert.deepEqual(versions(SERVICE.replace('2.2.1', 'Unknown')), ['2.3.0', '2.2.1', '2.2.0', '2.1.1'])
  assert.deepEqual(versions(SERVICE.replace(',all,', ',2.2.1,')), ['2.2.1'])
  assert.deepEqual(versions(SERVICE.replace(',yes', ',no')), [])
})
