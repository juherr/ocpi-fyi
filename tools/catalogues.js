'use strict'

const fs = require('node:fs')
const path = require('node:path')

const DATA_DIR = path.resolve(__dirname, '..', 'data')

const SERVICE_CATEGORY_ORDER = [
  'Roaming Hub',
  'CPO Platform/CPMS',
  'eMSP Platform',
  'OCPI Gateway/Integration',
  'Interoperability Service',
  'Other',
]
const SERVICE_REQUIRED_COLUMNS = [
  'company_name',
  'service_name',
  'category',
  'website_url',
  'product_url',
  'catalog_versions',
  'ocpi_versions',
  'roles_supported',
  'geographic_coverage',
  'target_customers',
  'notes',
  'sponsorship_tier',
  'source_urls',
  'last_verified_date',
  'active',
]
const CATALOGUE_VERSIONS = ['2.3.0', '2.2.1', '2.2.0', '2.1.1']
// Vendors write 2.2 for the release that the site publishes as 2.2.0.
const OCPI_VERSION_ALIASES = { '2.2': '2.2.0' }
const LIBRARY_FIELDS = ['name', 'url', 'technology', 'activity', 'notes', 'versions']
const LIBRARY_ACTIVITIES = ['Active', 'Inactive']
const LIBRARY_STATUSES = ['Supported', 'Partial', 'Planned']
const SPONSORSHIP_TIERS = ['none', 'standard', 'featured']

function parseCsv(content) {
  const rows = []
  let row = []
  let value = ''
  let inQuotes = false

  const normalized = content.replace(/^\uFEFF/, '')
  for (let i = 0; i < normalized.length; i += 1) {
    const char = normalized[i]
    const nextChar = normalized[i + 1]

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        value += '"'
        i += 1
      } else if (char === '"') {
        inQuotes = false
      } else {
        value += char
      }
      continue
    }

    if (char === '"') {
      inQuotes = true
      continue
    }

    if (char === ',') {
      row.push(value)
      value = ''
      continue
    }

    if (char === '\n') {
      row.push(value)
      rows.push(row)
      row = []
      value = ''
      continue
    }

    if (char !== '\r') {
      value += char
    }
  }

  if (value.length || row.length) {
    row.push(value)
    rows.push(row)
  }

  return rows
}

function splitMultiValue(value) {
  if (!value || value === 'Unknown') {
    return []
  }
  return value
    .split('|')
    .map((entry) => entry.trim())
    .filter(Boolean)
}

function normalizeOcpiVersions(value) {
  return [...new Set(splitMultiValue(value).map((version) => OCPI_VERSION_ALIASES[version] || version))]
}

function toYesNo(value) {
  const normalized = String(value || '').trim().toLowerCase()
  return normalized === 'yes' || normalized === 'true' || normalized === '1'
}

function isHttpsUrl(value) {
  return URL.canParse(value) && new URL(value).protocol === 'https:'
}

function assertValid(file, problems) {
  if (problems.length) {
    throw new Error(`${file}:\n${problems.map((problem) => `- ${problem}`).join('\n')}`)
  }
}

function findDuplicates(keys) {
  return [...new Set(keys.filter((key, index) => keys.indexOf(key) !== index))]
}

function parseLibraries(content) {
  const libraries = JSON.parse(content)
  assertValid('data/libraries.json', Array.isArray(libraries) ? [] : ['the root must be an array'])
  assertValid('data/libraries.json', libraries.flatMap((library, index) =>
    library && typeof library === 'object' && !Array.isArray(library) ? [] : [`entry ${index + 1} must be an object`]))
  const problems = []
  for (const library of libraries) {
    const label = `${library.name} (${library.technology})`
    for (const field of LIBRARY_FIELDS) {
      if (!library[field]) problems.push(`${label}: missing ${field}`)
      else if (field !== 'versions' && (typeof library[field] !== 'string' || !library[field].trim())) problems.push(`${label}: ${field} must be a non-empty string`)
    }
    for (const field of Object.keys(library).filter((name) => !LIBRARY_FIELDS.includes(name))) problems.push(`${label}: unknown field ${field}`)
    if (!isHttpsUrl(library.url)) problems.push(`${label}: url must be an https URL`)
    if (!LIBRARY_ACTIVITIES.includes(library.activity)) problems.push(`${label}: activity must be ${LIBRARY_ACTIVITIES.join(' or ')}`)
    const versions = Object.entries(library.versions || {})
    if (!versions.length) problems.push(`${label}: no version`)
    for (const [version, status] of versions) {
      if (!CATALOGUE_VERSIONS.includes(version)) problems.push(`${label}: unknown version ${version}`)
      if (!LIBRARY_STATUSES.includes(status)) problems.push(`${label}: status of ${version} must be one of ${LIBRARY_STATUSES.join(', ')}`)
    }
  }
  // One repository can publish a library for several technologies.
  for (const key of findDuplicates(libraries.map(({ url, technology }) => `${url} (${technology})`))) problems.push(`duplicate ${key}`)
  assertValid('data/libraries.json', problems)
  return libraries
}

function librariesForVersion(libraries, version) {
  return libraries
    .filter((library) => library.versions[version])
    .map(({ versions, ...library }) => ({ ...library, versionStatus: versions[version] }))
}

function validateService(record) {
  const label = `${record.company_name} / ${record.service_name}`
  const problems = []
  if (!record.company_name || !record.service_name) problems.push(`${label}: company_name and service_name are required`)
  if (!SERVICE_CATEGORY_ORDER.includes(record.category)) problems.push(`${label}: unknown category ${record.category}`)
  if (!SPONSORSHIP_TIERS.includes(record.sponsorship_tier)) problems.push(`${label}: unknown sponsorship_tier ${record.sponsorship_tier}`)
  if (!['yes', 'no'].includes(record.active)) problems.push(`${label}: active must be yes or no`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(record.last_verified_date)) problems.push(`${label}: last_verified_date must be YYYY-MM-DD`)
  for (const version of splitMultiValue(record.catalog_versions)) {
    if (version !== 'all' && !CATALOGUE_VERSIONS.includes(version)) problems.push(`${label}: unknown catalog version ${version}`)
  }
  const ocpiVersions = normalizeOcpiVersions(record.ocpi_versions)
  if (!ocpiVersions.length && record.ocpi_versions !== 'Unknown') problems.push(`${label}: ocpi_versions must list versions or be Unknown`)
  for (const version of ocpiVersions) {
    if (!CATALOGUE_VERSIONS.includes(version)) problems.push(`${label}: unknown OCPI version ${version}`)
  }
  for (const url of [record.website_url, record.product_url, ...splitMultiValue(record.source_urls)]) {
    if (url && url !== 'Unknown' && !isHttpsUrl(url)) problems.push(`${label}: ${url} must be an https URL`)
  }
  return problems
}

function parseServices(content) {
  const [headerRow, ...rows] = parseCsv(content)
  const headers = headerRow.map((header) => header.trim())
  const missingColumns = SERVICE_REQUIRED_COLUMNS.filter((column) => !headers.includes(column))
  assertValid('data/services.csv', missingColumns.map((column) => `missing column ${column}`))

  const services = []
  const problems = []
  rows.forEach((row, index) => {
    if (row.every((cell) => !cell.trim())) return
    if (row.length !== headers.length) problems.push(`row ${index + 2}: ${row.length} cells instead of ${headers.length}`)

    const record = Object.fromEntries(headers.map((header, column) => [header, (row[column] || '').trim()]))
    problems.push(...validateService(record))
    services.push({
      companyName: record.company_name,
      serviceName: record.service_name,
      category: record.category,
      websiteUrl: record.website_url,
      productUrl: record.product_url,
      catalogVersions: splitMultiValue(record.catalog_versions),
      ocpiVersions: normalizeOcpiVersions(record.ocpi_versions),
      rolesSupported: splitMultiValue(record.roles_supported),
      geographicCoverage: record.geographic_coverage || 'Unknown',
      targetCustomers: splitMultiValue(record.target_customers),
      notes: record.notes || 'Unknown',
      sponsorshipTier: record.sponsorship_tier || 'none',
      sourceUrls: splitMultiValue(record.source_urls),
      lastVerifiedDate: record.last_verified_date || 'Unknown',
      active: toYesNo(record.active),
    })
  })
  for (const key of findDuplicates(services.map((service) => `${service.companyName} / ${service.serviceName}`))) problems.push(`duplicate ${key}`)
  assertValid('data/services.csv', problems)
  return services
}

// A service with unknown OCPI versions stays visible: its page says that they are unknown.
function servicesForVersion(services, version) {
  return services.filter(({ active, catalogVersions, ocpiVersions }) =>
    active &&
    (!catalogVersions.length || catalogVersions.includes('all') || catalogVersions.includes(version)) &&
    (!ocpiVersions.length || ocpiVersions.includes(version)))
}

function readLibraries() {
  return parseLibraries(fs.readFileSync(path.join(DATA_DIR, 'libraries.json'), 'utf8'))
}

function readServices() {
  return parseServices(fs.readFileSync(path.join(DATA_DIR, 'services.csv'), 'utf8'))
}

module.exports = { SERVICE_CATEGORY_ORDER, librariesForVersion, parseLibraries, parseServices, readLibraries, readServices, servicesForVersion }
