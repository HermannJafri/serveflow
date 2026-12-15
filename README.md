# ServeFlow

ServeFlow is a portfolio demonstration of a field-service operations dashboard. Follow a job from a customer enquiry through dispatch, a service visit, payment and reporting. Switch profiles to see how the same workspace looks to a dispatcher, a supervisor or HR.

**Everything in the demo is local to your browser.** Use fictional details only. No account, payment, message or assignment reaches a real service. No backend, database server, Google Maps credential or external API key is needed.

## Run locally

Use Node.js 24.x, npm, a POSIX shell and a current browser with IndexedDB enabled. Run these commands from the directory containing package.json. Dependency installation uses the npm registry or a populated local cache.

```sh
npm ci
test -e .env.local || cp .env.example .env.local
export NEXT_PUBLIC_APP_MODE=demo NEXT_TELEMETRY_DISABLED=1
npm run build
npm start -- -H 127.0.0.1 -p 3000
```

Open [the role selector](http://localhost:3000/login), select **Super Admin** and choose **Open dashboard**. There is no username or password. For local development, stop the preview first and use `npm run dev -- -H 127.0.0.1 -p 3000`. Keep the same hostname and port to return to your workspace.

## Try a workflow

1. In Customers, create a fictional person with a ten-digit phone beginning with 000. Choose a hub and a fictional service address.
2. Choose **Book service**, select a service and a future time, then assign an eligible Hero. A Hero is a field worker. A booking can use an eligible offer or a package visit.
3. Complete the visit, record a demo payment and inspect the invoice. Compare the booking with Home and Reports. Package-covered visits consume an entitlement and add no new charge.
4. Choose **Reset demo data** in the account menu to restore the sample dataset. This discards local edits and signs out other tabs on the same origin. Export a snapshot first if you need a copy. There is no cloud backup or automatic import.

## Demo profiles

| Profile | Scope | Main responsibilities |
| --- | --- | --- |
| Super Admin | All hubs | Complete local workflows, detailed reports and settings |
| Admin | All hubs | Dispatch, cash reconciliation, expense reviews and aggregate reports |
| Operations | All hubs | Bookings, customers and field coordination with restricted financial visibility |
| HR | All hubs | Employee records, attendance and leave review with limited payroll controls |
| Area Manager | Hyderabad | Hub operations, team expenses and local invoices |
| Supervisor | Patna | Existing bookings and local field work |
| Tele Sales Executive | Jaipur | Leads, call history, customers and booking creation |

Password setup and pending verification are extra onboarding simulations. Neither accepts credentials or documents. All roles in one browser profile share a workspace. Profiles demonstrate permissions and provide no real security boundary.

## Engineering and scope

The project adapts an existing service-operations dashboard. The inherited work includes the route structure, typed service contracts, query hooks and original feature components. The portfolio work adds a demo-only transport, fictional business data, local persistence, role simulation, cross-module workflows, the Oceanic Teal interface and offline verification. Some inherited components and contracts remain for compatibility. They do not imply functioning external services.

| Layer | Technology |
| --- | --- |
| Application | Next.js 16 App Router, React 19, TypeScript |
| Interface | Ant Design, CSS Modules, Tailwind CSS, Recharts, locally hosted Inter |
| State and requests | TanStack Query, Zustand, Axios with a local adapter |
| Local records | IndexedDB, browser events and BroadcastChannel |
| Verification | Node test runner, TypeScript, ESLint, esbuild and Playwright Core |

[Architecture and data](docs/architecture.md) · [Feature limits](docs/limitations.md) · [Verification](docs/testing.md) · [Environment and deployment](DEPLOYMENT.md)

## Permissions and attribution

This source includes inherited application code. No open-source license or claim of exclusive ownership is made. Third-party dependencies and assets retain their respective terms, including the [Inter font license](public/fonts/Inter-LICENSE.txt).
