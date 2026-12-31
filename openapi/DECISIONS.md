# OpenAPI Maintenance Decisions

This document records intentional differences between the local OpenAPI descriptions, the official OCPI OpenAPI repository, and the normative OCPI specification. Maintainers must verify proposed changes against the normative specification before treating a difference from the official OpenAPI files as a defect.

The immutable source revisions used by the latest audit are listed in [`upstream-revisions.yaml`](upstream-revisions.yaml). The operational workflow and command reference are documented in [`MAINTENANCE.md`](MAINTENANCE.md).

## Decisions shared by all versions

### Source precedence

The normative OCPI specification takes precedence over the official OpenAPI description when the two disagree. The official OpenAPI repository remains the comparison baseline, but it does not define protocol requirements.

### Documentation metadata

Every standalone OpenAPI document, including shared component libraries, declares the Creative Commons Attribution-NoDerivatives 4.0 International license. Shared component files remain complete OpenAPI documents and therefore follow the same metadata rules as module files.

`format: enum` and `x-enumDescriptions` from the official OpenAPI files are non-normative documentation enhancements. The local descriptions may use `x-enumDescriptions` when the renderer supports it, but each mapping must remain attached to its enum and use exactly the same keys as the enum values.

### Canonical shared schemas

Shared primitive schemas live in `shared/schemas/types.yaml`, and shared location schemas live in `shared/schemas/locations.yaml`. `shared/common.yaml` preserves the public schema names through `$ref` entries instead of maintaining parallel inline definitions.

### Timestamps

`DateTime` uses a pattern and never `format: date-time`. The format requires a time zone and allows an offset, while OCPI makes `Z` optional and does not allow `+00:00`. The `date_from` and `date_to` parameters reference the same `DateTime` schema.

The three versions define the type as `string(25)`. The pattern has the same limit: at most four fractional digits with `Z`, and five without. A timestamp with microseconds is therefore refused, as `maxLength` already did.

The pattern checks the ranges of the month, day and time, but not the length of a month: it accepts `2025-02-31T10:30:00Z`. A consumer that needs a real calendar date must check it after the schema.

### Required `date_from`

`GET /sessions` is the only list whose `date_from` is required, in the three versions. It references `date_from_required`; the other modules keep the optional `date_from`.

The specification is not consistent here. The parameter table of the three versions says that `date_from` is required, but OCPI 2.2.1 and 2.3.0 show it as optional in the endpoint structure, and two of their example requests omit it (`?offset=50` and `?offset=50&limit=100`). The table prevails over the examples.

## OCPI 2.1.1 decisions

- Coordinates have exactly six decimals, as the regular expressions of `GeoLocation` and `AdditionalGeoLocation` say. The Location example of the first 2.1.1 release has five (`51.04759`, `3.72994`), which these expressions refuse. The explicit expression prevails over the example, and 2.1.1-d2 corrected the example to six decimals. OCPI 2.2.1 allows five to seven.
- `Hours` requires at least one of `regular_hours` and `twentyfourseven`. The text gives a choice between the two, but its own example has both, so the schema uses `anyOf` and not `oneOf`. OCPI 2.2.1 requires `twentyfourseven`.
- The `type` query of a Token belongs to the real-time authorization only. OCPI 2.2.1 added it to the CPO interface.
- `EnvironmentalImpact` names its category `source`. OCPI 2.2.1 renamed the field to `category`.
- The `DateTime` pattern tolerates fractional seconds, which the 2.1.1 text neither mentions nor forbids.
- Tariffs have a `PATCH` method on the eMSP interface. OCPI 2.2.1 removed it. `TariffPatch` has every field of `Tariff` and requires none. `id` is one of them: the transport chapter lets a PATCH give the identifier of the object, and here the URL already has it.
- `ModuleID` remains extensible through an unrestricted string branch. Its `x-enumDescriptions` mapping belongs to the branch that declares the known enum values so code generators can associate descriptions correctly.
- `VersionNumber` documents the known 2.0, 2.1, and 2.1.1 values as a closed enum because this discovery endpoint describes the versions known to OCPI 2.1.1.
- Shared types and location classes remain canonical schemas referenced by module-specific request and response models.

## OCPI 2.2.1 Edition 2 decisions

The normative source is the `2.2.1-d2` documentation release from `release-2.2.1-bugfixes`. Edition 2 clarifies the OCPI 2.2.1 specification without changing its protocol requirements.

- `PUT /chargingprofiles/{session_id}/activeprofile` remains available for compatibility. It must not be removed solely to match the official OpenAPI repository.
- `Location.address` accepts 255 characters, `Location.state` 45 and `SignedValue.plain_data` 5000. The specification corrected these three limits after `2.2.1-d2`, on `release-2.2.1-bugfixes`. `CdrLocation` keeps 45 and 20: the correction did not include it.
- Command enums remain closed. The open-enum convention introduced by OCPI 2.3.0 does not apply retroactively to OCPI 2.2.1.
- Latitude uses `maxLength: 11`, and longitude uses `maxLength: 12`. These limits accommodate every value accepted by the normative five-to-seven-decimal patterns, including a sign.
- Shared location classes and primitive types use their canonical definitions instead of parallel definitions in `shared/common.yaml`.

## OCPI 2.3.0 Edition 2 decisions

The `2.3.0-ed2` tag is the primary normative source. The project also has a `v2.3.0-ed2` tag, from the `2.3.0/release/core` branch: the same core text without the Payments module. The older `release-2.3.0-bugfixes` branch remains a supplementary historical reference.

- `PUT /chargingprofiles/{session_id}/activeprofile` remains available for compatibility.
- OCPI endpoint URLs are implementation-defined. Payments uses an explicit `/receiver` path segment to distinguish Receiver operations from Provider operations in generated documentation and clients.
- `CdrLocation` keeps the lengths 45 and 20 for `address` and `state`, although `Location` has 255 and 45. Edition 2 has the same difference.
- Payments remains an add-on module, although the `2.3.0-ed2` tag includes its chapter. `aggregate.json` excludes `payments.yaml` from the Edition 2 core aggregate while keeping the standalone module available.
- Invoice Reconciliation follows the normative `+` cardinality for `cdrs`: the array contains at least one item and has no specified upper bound. CKV_OPENAPI_21 must not introduce an arbitrary `maxItems` that would reject valid messages.
- `CommandType` remains extensible through an unrestricted string branch in addition to the documented command values.
- Latitude uses `maxLength: 11`, and longitude uses `maxLength: 12`, consistently with the allowed coordinate patterns.
- Shared location classes and primitive types use their canonical definitions instead of parallel definitions in `shared/common.yaml`.

## Review checklist

Before accepting an OpenAPI review suggestion:

1. Check whether `npm run test:openapi-invariants` already protects the behavior.
2. Compare the proposal with the pinned normative source in `upstream-revisions.yaml`.
3. Update the relevant version section when the proposal changes an intentional compatibility or modeling decision.
4. Run `npm run validate:openapi -- <version>` for a focused check, then run `npm run validate:openapi` before publication.
