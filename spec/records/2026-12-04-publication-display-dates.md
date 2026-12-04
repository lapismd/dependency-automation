# Publication display dates for Maintenance review

The existing npm metadata read retains the exact version publication time.
The report projection adds optional publication and registry-observation dates
only when current metadata matches the receipt's exact integrity. Invalid,
future, missing and retained-only dates stay absent. Durable publication receipts,
operation identities, signed evidence and admission remain unchanged.

The two exact inventory/planner date regressions failed before implementation
and pass afterward. All 34 directly affected inventory/wave tests pass. The
Maintenance companion validates optional dates, preserves legacy receipts and
shows them only in expanded rows without browser provider reads.

This is local work for the user-requested Storybook review before any PR; no
consumer write activation, package publication or deployment is performed.
Final checks and any existing platform limitations are recorded below.

All 34 directly affected inventory/wave cases pass; format, JavaScript source
checks, pinned actionlint, explicit native Renovate validation using generated
dry-run target configuration, and the three-lane canonical spec gate pass.
Renovate retains the existing local RE2-to-RegExp fallback warning.

The complete macOS verify run records 673 passing and thirteen failing cases
out of 686. Comparing failing names with the retained pre-change baseline finds
no new failure; the old readiness-choice failure is already resolved. The thirteen
failures require the Linux verifier/native artifact runtime. No test, permission
or assertion is weakened; exact-head Linux CI remains a gate after the user's
local Storybook review and before merge.

Authenticated read-only current inventory completed with 24 repository records,
44 package owners, 232 consumer edges and one opaque coverage hold. Coordinator
audit is qualified with zero findings; requested and effective writes are false.
This is inventory evidence, not proof of GitHub App installation readiness.
