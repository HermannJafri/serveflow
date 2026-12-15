# Architecture

## Request lifecycle

```text
Next.js pages and components
  → query hooks and typed service functions
  → shared Axios client
  → demo adapter and local router
  → business services
  → IndexedDB transaction
  → local events and query invalidation
```

The page shell supports server rendering. Client components hydrate the selected profile, load local records and handle mutations. The Node runtime serves pages and assets. It holds no user workspace and requires no persistent filesystem.

| Directory | Responsibility |
| --- | --- |
| app | App Router pages, layouts, static notices and generated app icons |
| components/demo | Booking, workforce, finance and operations views used by the portfolio |
| components/layout, constants, styles | Navigation, shell and theme |
| features | Inherited domain contracts, queries, utilities and components |
| services/api, services/demo | Request boundary, access checks, local business services, transactions and events |
| services/socket, stores | Local event compatibility and browser session state |
| tests/demo | Transport inventory, browser workflows and isolation checks |

## Local transport

[The shared client](../services/api/client.ts) fixes its base and adapter. Attempts to replace either or supply Axios authentication are rejected. The adapter strips Authorization, parses local requests, checks cancellation and maps service failures to Axios responses. [The router](../services/demo/router.ts) verifies the simulated session and dispatches only supported operations. An unsupported operation returns a local error such as 501. No retry path points to a remote server.

The [session service](../services/demo/session.ts) derives grants and regional scope from the selected fictional employee. Navigation visibility, route checks and action checks are distinct. Filtering a list cannot grant access to a different hub. Profiles are intentionally selectable and anyone controlling the browser can manipulate the data. Never rely on these checks to protect real information.

## Data model and lifetime

[The seed](../services/demo/seed.ts) is deterministic for a given seed version and India calendar anchor. Initial data includes 200 customers, 500 bookings, 50 Heroes, 25 services, 21 employees and five hubs, with related payments, invoices, expenses, packages, offers and leads. Dates are relative to workspace initialization. Resetting on another day can change calendar dates.

[The database](../services/demo/db.ts) stores a versioned snapshot under database `serveflow-demo`, store `workspace`, record `current`. Schema 6 validates checksums and relationships before committing. Older supported versions migrate locally. Unknown newer schemas are protected from overwrite. Corruption and quota failures surface local errors. A snapshot can be exported for inspection before a reset.

Amounts are calculated in integer paise. Completion issues an invoice. Payment receipts, collection and settlement are separate states. A plan purchase registers entitlements without creating a payment. A reservation consumes a visit on completion and releases it on cancellation. Business dates use India time.

The local event bus delivers changes to subscribers after successful writes. Tabs on the same origin can invalidate cached queries and observe resets. Separate origins, browser profiles and devices do not synchronize.

## Network controls

Next configuration rejects missing or non-demo mode, disallows remote image patterns and contains no API rewrites. CSP restricts connections to the current origin and local data or blobs. The build, local CLI and Node instrumentation load the same TCP and DNS guard. Production Socket.IO and backend authentication transports are excluded from the release.

These controls cover audited application paths. They cannot prevent every native process, malicious local modification or provider action. Inline scripts and styles support the current theme and UI. Review changes to networking, remote assets, script injection and server functionality before publication.
