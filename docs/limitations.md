# Demo coverage and known limitations

The portfolio retains 60 page routes, including 14 redirects. The main local workflow is implemented on 16 distinct pages. Nineteen pages have a working subset. Six simulate external actions locally, two display informational notices and three explain unavailable functionality.

A successful page load does not establish provider support. All values shown are local examples. CSV reports and invoice PDF downloads are generated in the browser. Excel endpoints, bank payouts, external notifications and location tracking are unavailable.

## Functionally limited

| Route | Scope |
| --- | --- |
| `/advances` | Request, review and inspect advance history in payroll. No bank transfer or automatic deduction. |
| `/app-analytics` | Channel breakdown for iOS and Android bookings. No session or device telemetry. |
| `/bookings` | Customer booking, offer or pass, assignment, status, payment and history work. One service per visit. No live map or gateway. |
| `/customers` | Create, edit, toggle and search, inspect bookings, calls and packages. No demand map or XLSX. |
| `/expenses` | Submit, edit, approve and pay local claims. No attachments, floats or company ledger. |
| `/heroes` | Create a Hero, change duty and review assigned work. GPS and live tracking disabled. |
| `/hra/leaves` | Review leave, correct attendance and inspect availability. Half-day leave unsupported. |
| `/hra/payroll` | Salary inputs and component changes persist. No statutory payroll, payslips or disbursement. |
| `/master/geography/hubs/[id]` | Edit hub name and inspect related counts. Cannot draw new coverage zones. |
| `/master/geography` | Browse and filter the five existing hubs. No new state or zone creation. |
| `/master/services` | Update future service prices with conflict protection. No new service definitions. |
| `/my-pay` | Personal attendance, pay inputs and advances. No issued payslip or money movement. |
| `/reports/profit-loss` | Completed billing less approved claims only. Other costs and statutory adjustments absent. |
| `/reports/repeat-bookings` | Shows service performance by booking date. No repeat-customer or retention analysis. |
| `/reports/tasks` | Scheduled service visits only. Legacy tasks unavailable. |
| `/rules` | Read-only inspection of profile grants and scope. No authorization editing. |
| `/settings` | Same-day toggle and cutoff persist and affect availability. Other platform settings unavailable. |
| `/shop` | Adjust stock and inspect movement history. No ordering or fulfilment. |
| `/source-analytics` | Booking channel breakdown and export. No campaign attribution. |

## Intentionally unsupported

| Route | Scope |
| --- | --- |
| `/hra/payroll/payslips/[id]` | Explains unavailable issued payslips and links back to payroll. |
| `/legacy-content` | Local explanation only. No imported records. |
| `/meta-analytics` | Explicit ad integration notice. No Meta data or fabricated metrics. |

## External integration simulated

| Route | Scope |
| --- | --- |
| `/social` | Local draft, publish state and deletion. No external post or media upload. |
| `/support` | Mark read, reply, close and reopen locally. No message delivery outside this browser. |
| `/telecalling` | Record outcomes and callbacks with linked customer history. No dialer. |
| `/login` | Local role selection and saved session. No credentials. |
| `/set-password` | Profile 8 simulates setup and returns to Home. No password entered or stored. |
| `/verification` | Profile 9 simulates approval and returns to Home. No identity checks. |

## UI only

| Route | Scope |
| --- | --- |
| `/legal/[doc]` | Four static portfolio notices. No policy service. |
| `/legal/delete-account` | Static reset guidance. The functional reset lives in the role selector and account menu. |

## Live Map and documents

The active Hero roster uses local duty and assignment data. The inherited map component remains disconnected. Its state, booking mode and search controls do not offer the full set of geographic and connectivity filters accepted by the legacy service contract. The map tests check local logic, source wiring and service parameter forwarding. They do not exercise Google Maps, GPS or a live backend.

The historical repeat-bookings path is the service performance report. Its service mix does not measure customer retention. Billing less approved expenses is a limited comparison and excludes untracked costs.

PDF downloads rely on installed browser fonts to shape non-ASCII lines. The browser renders these as images with a text alternative. Script and viewer support can vary. Native date pickers use browser locale. Printed and downloaded documents are fictional samples.
