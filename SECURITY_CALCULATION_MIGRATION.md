# Server-authoritative calculation migration

This tracker records the security migration. The existing UI, routes, database
schema, document formats, and user workflows must remain unchanged.

## Rules

- The browser may collect inputs and render results, but must not be the
  authoritative source for engineering calculations.
- Server endpoints must validate the request, resolve the signed user session,
  enforce module access, validate the input shape and limits, then calculate.
- Calculation responses are private and must use `Cache-Control: private,
  no-store`. Static assets and public pages may use CDN caching.
- Existing result shapes and displayed values must be preserved while a module
  is migrated.
- Do not alter database tables or document formats for this migration.

## Status

**Implementation status: backend/client migration complete. Verification status:
CONDITIONAL FAIL / NOT VERIFIED. See
`VERIFICATION_REPORT_CALCULATION_MIGRATION.md`.**

| Module | Server calculation endpoint | Client switched | Compatibility verification |
| --- | --- | --- | --- |
| RBD | Implemented | Partial | Build passes; independent review found client engine/group paths still open |
| FTA | Implemented | Partial | Build passes; validation and client-helper findings open |
| Weibull | Implemented | Pending independent tests | Endpoint/client switch present |
| FMECA | Implemented | Pending independent tests | Endpoint/client switch present |
| MIL-STD-217F | Implemented | Pending independent tests | Endpoint/client switch present |
| LCC-PM | Implemented | Pending independent tests | Endpoint/client switch present |
| LCC-CM | Implemented | Pending independent tests | Endpoint/client switch present |
| Spare Parts | Implemented | Pending independent tests | Endpoint/client switch present |

## CDN boundary

CDN caching is safe for immutable JavaScript, CSS, fonts, icons, and public
marketing pages. Authenticated documents, Data Register content, calculation
requests, and calculation responses remain dynamic and private.

