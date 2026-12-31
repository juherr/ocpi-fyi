#!/usr/bin/env node

'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const YAML = require('yaml')

const root = path.resolve(__dirname, '..')
let assertionCount = 0

function readYaml(relativePath) {
  return YAML.parse(fs.readFileSync(path.join(root, relativePath), 'utf8'))
}

function check(condition, message) {
  assert.ok(condition, message)
  assertionCount += 1
}

function equal(actual, expected, message) {
  assert.deepEqual(actual, expected, message)
  assertionCount += 1
}

function schema(document, name) {
  return document.components.schemas[name]
}

function listYamlFiles(directory) {
  const files = []
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      files.push(...listYamlFiles(entryPath))
    } else if (entry.isFile() && entry.name.endsWith('.yaml')) {
      files.push(entryPath)
    }
  }
  return files
}

function validateEnumDescriptions(value, location = []) {
  if (!value || typeof value !== 'object') return

  const descriptions = value['x-enumDescriptions']
  if (descriptions) {
    const enumValues = value.enum ?? value.anyOf?.find((branch) => Array.isArray(branch.enum))?.enum
    check(enumValues, `${location.join('.')} has x-enumDescriptions without a related enum`)
    equal(
      Object.keys(descriptions).sort(),
      [...enumValues].sort(),
      `${location.join('.')} enum values and x-enumDescriptions keys differ`
    )
  }

  for (const [key, child] of Object.entries(value)) {
    validateEnumDescriptions(child, [...location, key])
  }
}

function validateLicense(document, relativePath) {
  equal(
    document.info.license,
    {
      name: 'Creative Commons Attribution-NoDerivatives 4.0 International',
      url: 'https://creativecommons.org/licenses/by-nd/4.0/'
    },
    `${relativePath} must declare the OCPI documentation license`
  )
}

function validateCoordinates(version) {
  const locations = readYaml(`openapi/ocpi-${version}/shared/schemas/locations.yaml`)
  for (const name of ['GeoLocation', 'AdditionalGeoLocation']) {
    const coordinates = schema(locations, name).properties
    equal(coordinates.latitude.maxLength, 11, `${version} ${name} latitude length`)
    equal(coordinates.longitude.maxLength, 12, `${version} ${name} longitude length`)
    equal(coordinates.latitude.pattern, '^-?[0-9]{1,2}\\.[0-9]{5,7}$', `${version} ${name} latitude pattern`)
    equal(coordinates.longitude.pattern, '^-?[0-9]{1,3}\\.[0-9]{5,7}$', `${version} ${name} longitude pattern`)
  }
}

function validateCanonicalSharedSchemas(version) {
  const common = readYaml(`openapi/ocpi-${version}/shared/common.yaml`)
  for (const name of [
    'GeoLocation',
    'AdditionalGeoLocation',
    'RegularHours',
    'ImageCategory',
    'EnergySourceCategory',
    'EnvironmentalImpactCategory'
  ]) {
    equal(
      schema(common, name),
      { $ref: `./schemas/locations.yaml#/components/schemas/${name}` },
      `${version} ${name} must use its canonical location schema`
    )
  }
}

function validateUpstreamRevisions() {
  const revisions = readYaml('openapi/upstream-revisions.yaml')
  equal(revisions.schema_version, 1, 'upstream revision manifest schema version')

  for (const version of ['2.1.1', '2.2.1', '2.3.0']) {
    const entry = revisions.versions[version]
    check(entry, `missing upstream revisions for OCPI ${version}`)
    for (const source of Object.values(entry.sources)) {
      check(/^[0-9a-f]{40}$/.test(source.commit), `${version} ${source.kind} must use a full commit SHA`)
      check(/^https:\/\/github\.com\//.test(source.repository), `${version} ${source.kind} repository must be a GitHub URL`)
    }
  }

  equal(revisions.versions['2.2.1'].sources.normative.edition, 2, 'OCPI 2.2.1 normative edition')
  equal(
    revisions.versions['2.2.1'].sources.normative.document_version,
    '2.2.1-d2',
    'OCPI 2.2.1 normative document version'
  )
  equal(revisions.versions['2.3.0'].sources.normative.edition, 2, 'OCPI 2.3.0 normative edition')
}

// Limits and definitions that the specification corrected after 2.2.1-d2 and in 2.3.0 Edition 2.
function validateCorrectedLimits(version) {
  const locations = readYaml(`openapi/ocpi-${version}/locations.yaml`)
  for (const name of ['Location', 'LocationPatch']) {
    const { address, state } = schema(locations, name).properties
    equal([address.maxLength, state.maxLength], [255, 45], `${version} ${name} address and state length`)
  }

  const cdrs = readYaml(`openapi/ocpi-${version}/shared/schemas/cdrs.yaml`)
  const { address, state } = schema(cdrs, 'CdrLocation').properties
  equal([address.maxLength, state.maxLength], [45, 20], `${version} CdrLocation address and state length`)
  equal(schema(cdrs, 'SignedValue').properties.plain_data.maxLength, 5000, `${version} SignedValue plain_data length`)
  check(
    schema(cdrs, 'CdrDimensionType')['x-enumDescriptions'].PARKING_TIME.includes('not requesting power'),
    `${version} PARKING_TIME must use the corrected definition`
  )
}

function validateLocalDecisions() {
  for (const version of ['2.2.1', '2.3.0']) {
    const aggregate = readYaml(`openapi/ocpi-${version}/openapi.yaml`)
    check(
      aggregate.paths['/chargingprofiles/{session_id}/activeprofile'],
      `${version} must retain the activeprofile route`
    )
  }

  const aggregateConfig = JSON.parse(
    fs.readFileSync(path.join(root, 'openapi/ocpi-2.3.0/aggregate.json'), 'utf8')
  )
  check(aggregateConfig.exclude.includes('payments.yaml'), 'Payments must remain outside the 2.3.0 core aggregate')

  const payments = readYaml('openapi/ocpi-2.3.0/payments.yaml')
  for (const receiverPath of [
    '/payments/terminals/receiver',
    '/payments/terminals/receiver/{terminal_id}',
    '/payments/financial-advice-confirmations/receiver',
    '/payments/financial-advice-confirmations/receiver/{fac_id}'
  ]) {
    check(payments.paths[receiverPath], `missing local Receiver route ${receiverPath}`)
  }

  const commands = readYaml('openapi/ocpi-2.3.0/commands.yaml')
  const commandType = schema(commands, 'CommandType')
  check(Array.isArray(commandType.anyOf), 'OCPI 2.3.0 CommandType must remain extensible')
  check(
    commandType.anyOf.some((branch) => branch.type === 'string' && !branch.enum),
    'OCPI 2.3.0 CommandType must accept additional string values'
  )

  const invoiceReconciliation = readYaml('openapi/ocpi-2.3.0/invoice-reconciliation.yaml')
  const cdrs = schema(invoiceReconciliation, 'InvoiceReconciliationRecord').properties.cdrs
  equal(cdrs.minItems, 1, 'invoice reconciliation must contain at least one CDR')
  check(!Object.hasOwn(cdrs, 'maxItems'), 'invoice reconciliation CDRs must not have a non-normative maximum')
}

function validateDateTime(version) {
  const dateTime = schema(readYaml(`openapi/ocpi-${version}/shared/schemas/types.yaml`), 'DateTime')
  const pattern = new RegExp(dateTime.pattern)
  const accepts = (value) => pattern.test(value) && value.length <= dateTime.maxLength
  // The date-time format requires a zone and allows an offset. OCPI does the reverse.
  check(!Object.hasOwn(dateTime, 'format'), `${version} DateTime must not use the date-time format`)
  equal(dateTime.maxLength, 25, `${version} DateTime length`)
  for (const valid of ['2015-06-29T20:39:09Z', '2015-06-29T20:39:09', '2015-06-29T20:39:09.123Z', '2015-06-29T20:39:09.1234Z', '2015-06-29T20:39:09.12345']) {
    check(accepts(valid), `${version} DateTime must accept ${valid}`)
  }
  for (const invalid of ['2015-06-29T20:39:09+00:00', '2015-13-29T20:39:09Z', '2015-06-32T20:39:09Z', '2015-00-00T20:39:09Z']) {
    check(!pattern.test(invalid), `${version} DateTime must refuse ${invalid}`)
  }
  // string(25): the pattern alone has to refuse what maxLength refuses.
  for (const long of ['2015-06-29T20:39:09.12345Z', '2015-06-29T20:39:09.123456', '2015-06-29T20:39:09.123456Z']) {
    check(!pattern.test(long), `${version} DateTime pattern must refuse ${long}, over 25 characters`)
  }
  // A documented limit of the pattern (openapi/DECISIONS.md), not a valid date.
  check(accepts('2025-02-31T10:30:00Z'), `${version} DateTime does not know the length of a month: update DECISIONS.md if it does now`)

  const { parameters } = readYaml(`openapi/ocpi-${version}/shared/parameters.yaml`).components
  for (const name of ['date_from', 'date_to']) {
    equal(
      parameters[name].schema,
      { $ref: './schemas/types.yaml#/components/schemas/DateTime' },
      `${version} ${name} must use the canonical DateTime`
    )
  }
}

function validatePartialAndRequired(version) {
  const { EvsePatch } = readYaml(`openapi/ocpi-${version}/locations.yaml`).components.schemas
  equal(EvsePatch.properties.connectors.minItems, 1, `${version} EvsePatch.connectors has the cardinality +`)

  // Sessions is the only module whose list requires date_from.
  const required = './shared/parameters.yaml#/components/parameters/date_from_required'
  const { parameters } = readYaml(`openapi/ocpi-${version}/shared/parameters.yaml`).components
  const { date_from_required: dateFrom, date_from: optional } = parameters
  equal([dateFrom?.name, dateFrom?.in, dateFrom?.required], ['date_from', 'query', true], `${version} date_from_required`)
  equal(dateFrom.schema, optional.schema, `${version} date_from_required must use the canonical DateTime`)
  const { get } = readYaml(`openapi/ocpi-${version}/sessions.yaml`).paths['/sessions']
  check(get.parameters.some((parameter) => parameter.$ref === required), `${version} GET /sessions must require date_from`)
}

function validateOcpi211() {
  const locations = readYaml('openapi/ocpi-2.1.1/shared/schemas/locations.yaml')
  // Later versions renamed this field to category.
  const impact = schema(locations, 'EnvironmentalImpact')
  for (const names of [impact.required, Object.keys(impact.properties)]) {
    equal(names, ['source', 'amount'], '2.1.1 EnvironmentalImpact must name its category source')
  }

  const common = readYaml('openapi/ocpi-2.1.1/shared/common.yaml')
  for (const [name, file] of [
    ['DateTime', 'types'],
    ['EnvironmentalImpact', 'locations'],
    ['GeoLocation', 'locations'],
    ['AdditionalGeoLocation', 'locations'],
    ['Hours', 'locations']
  ]) {
    equal(
      schema(common, name),
      { $ref: `./schemas/${file}.yaml#/components/schemas/${name}` },
      `2.1.1 ${name} must use its canonical schema`
    )
  }

  for (const name of ['GeoLocation', 'AdditionalGeoLocation']) {
    const { latitude, longitude } = schema(locations, name).properties
    equal([latitude.maxLength, longitude.maxLength], [10, 11], `2.1.1 ${name} coordinate lengths`)
    equal(latitude.pattern, '^-?[0-9]{1,2}\\.[0-9]{6}$', `2.1.1 ${name} latitude pattern`)
    equal(longitude.pattern, '^-?[0-9]{1,3}\\.[0-9]{6}$', `2.1.1 ${name} longitude pattern`)
    for (const [field, digits] of [[latitude, '51'], [longitude, '-126']]) {
      const accepts = (value) => new RegExp(field.pattern).test(value) && value.length <= field.maxLength
      check(!accepts(`${digits}.04759`), `2.1.1 ${name} must refuse five decimals`)
      check(accepts(`${digits}.047599`), `2.1.1 ${name} must accept six decimals`)
      check(!accepts(`${digits}.0475991`), `2.1.1 ${name} must refuse seven decimals`)
    }
  }
  // "Choice: one of two", but the example of the specification has both.
  const { required = [], anyOf } = schema(locations, 'Hours')
  const acceptsHours = (hours) => [{ required }, { anyOf }].every((rule) => rule.required
    ? rule.required.every((name) => Object.hasOwn(hours, name))
    : rule.anyOf.some((branch) => branch.required.every((name) => Object.hasOwn(hours, name))))
  check(!acceptsHours({}), '2.1.1 Hours must refuse an empty object')
  check(!acceptsHours({ exceptional_openings: [] }), '2.1.1 Hours must refuse exceptions alone')
  check(acceptsHours({ regular_hours: [] }), '2.1.1 Hours must accept regular_hours alone')
  check(acceptsHours({ twentyfourseven: true }), '2.1.1 Hours must accept twentyfourseven alone')
  check(acceptsHours({ regular_hours: [], twentyfourseven: false }), '2.1.1 Hours must accept both')

  const sessions = readYaml('openapi/ocpi-2.1.1/sessions.yaml')
  equal(
    schema(sessions, 'SessionPatch').properties.start_datetime,
    schema(sessions, 'Session').properties.start_datetime,
    '2.1.1 SessionPatch must accept start_datetime'
  )

  const tokens = readYaml('openapi/ocpi-2.1.1/tokens.yaml')
  for (const [url, item] of Object.entries(tokens.paths)) {
    for (const method of ['get', 'put', 'patch', 'post']) {
      const names = (item[method]?.parameters ?? []).map((parameter) => parameter.name)
      equal(names.includes('type'), url.endsWith('/authorize') && method === 'post', `2.1.1 type query of ${method} ${url}`)
    }
  }

  const tariffs = readYaml('openapi/ocpi-2.1.1/tariffs.yaml')
  const tariff = schema(tariffs, 'Tariff')
  const patch = schema(tariffs, 'TariffPatch')
  equal(tariff.properties.tariff_alt_url.maxLength, 255, '2.1.1 tariff_alt_url length')
  check(
    tariffs.paths['/tariffs/{country_code}/{party_id}/{tariff_id}'].patch,
    '2.1.1 must describe the Tariff PATCH of the eMSP interface'
  )
  check(patch && !patch.required, '2.1.1 TariffPatch must not require a field')
  equal(patch.properties, tariff.properties, '2.1.1 TariffPatch must hold the fields of Tariff')
}

for (const version of ['2.1.1', '2.2.1', '2.3.0']) {
  validateDateTime(version)
  validatePartialAndRequired(version)
}

for (const version of ['2.2.1', '2.3.0']) {
  validateCoordinates(version)
  validateCorrectedLimits(version)
  validateCanonicalSharedSchemas(version)
}

for (const versionDirectory of fs.readdirSync(path.join(root, 'openapi')).filter((name) => name.startsWith('ocpi-'))) {
  const directory = path.join(root, 'openapi', versionDirectory)
  for (const filePath of listYamlFiles(directory)) {
    const relativePath = path.relative(root, filePath)
    const document = readYaml(relativePath)
    validateEnumDescriptions(document, [relativePath])
    validateLicense(document, relativePath)
  }
}

validateOcpi211()
validateLocalDecisions()
validateUpstreamRevisions()

console.log(`OpenAPI invariant checks passed (${assertionCount} assertions).`)
