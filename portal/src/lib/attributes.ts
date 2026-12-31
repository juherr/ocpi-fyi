// The attributes that the official sources use without defining them.

// Placeholders such as {country_code} show their own name. Escaped: the value replaces the attribute after
// Asciidoctor has escaped the text.
const PLACEHOLDERS = [
  'date_from', 'date_to', 'offset', 'limit', 'country_code', 'party_id',
  'location_id', 'evse_uid', 'connector_id', 'session_id', 'terminal_id', 'financial_advice_confirmation_id',
  'command', 'type', 'uid', 'duration', 'url', 'tariff_id',
  'token_uid', 'base-ocpi-url', 'end-point', 'country-code', 'party-id', 'object-id'
]

export const attributes: Record<string, string> = {
  year: '2026',
  6: '6',
  3: '3',
  cdr_endpoint_url: '/cdrs',
  sessions_endpoint_url: '/sessions',
  locations_endpoint_url: '/locations',
  commands_endpoint_url: '/commands',
  tokens_endpoint_url: '/tokens',
  token_endpoint_url: '/tokens',
  tariffs_endpoint_url: '/tariffs',
  chargingprofiles_endpoint_url: '/chargingprofiles/',
  invoice_reconciliation_endpoint_url: '/invoicereconciliation',
  payments_terminals_endpoint_url: '/payments/terminals',
  payments_financial_advice_confirmation_endpoint_url: '/payments/financial_advice_confirmations',
  ...Object.fromEntries(PLACEHOLDERS.map((name) => [name, `&lt;${name}&gt;`]))
}
