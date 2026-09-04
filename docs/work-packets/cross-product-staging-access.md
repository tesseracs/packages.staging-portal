# Work Packet: Cross-product staging access

Owner: Org Steward / Interface Architect
Status: rollout
Parent packet: none
Repos: `products/staging-portal`, `chat`, `staging`, `memuli/web`, `products/platonic-play/staging`
Branch/PR: canonical portal PR 1; chat PR 3; Tesseracs staging PR 2; Memuli web PR 1; Platonic Play staging PR 1

Objective:

Give every Tesseracs staging product one safe access lifecycle: a seven-day sliding browser session, short-lived native-app launch credentials, and an automatic return to the login surface when access expires.

Interface touched:

- Shared staging portal access validation and project-launch preparation.
- Product-owned staging session, native launch, and edge-auth adapters.

Implementation touched:

- `products/staging-portal` owns reusable UI lifecycle states and callbacks.
- Each product adapter owns credential issuance, cookie policy, native token validation, and ingress/proxy wiring.

Invariants:

- Passwords, access cookies, and native launch credentials never enter local storage.
- Browser access expires after seven days without successful validation/refresh.
- Native launch credentials are scoped, signed, short-lived, and minted only from an authenticated browser session.
- A browser cookie is never assumed to cross into Expo Go or another native client.
- Expired access returns to login; product entry points do not expose raw authentication errors.
- Staging access does not consume product `Authorization` headers.

Write scope:

- Shared package and only product-specific staging adapters found by the repository inventory.

Out of scope:

- Product account sessions, production authentication, and application data authorization.

Delegated packets:

- Shared portal interface and tests.
- Product adapter inventory and conformance matrix.
- Memuli Expo/browser adapter and live regression.

Commands run:

- Shared portal: `npm run check`; `npm pack --dry-run`.
- Chat: focused staging auth/product suites; Python compile check.
- Memuli: staging access/Expo/agent tests; source contracts; native typecheck/export; release verification.
- Tesseracs staging: version verification; typecheck; release-portfolio and lifecycle contracts.
- Platonic Play staging: lifecycle contract; typecheck; release verification; Expo export; `nginx -t`.

Tests passing:

- Shared portal: 11 tests plus TypeScript build.
- Chat: 48 focused tests.
- Memuli: 16 Python tests, 8 source contracts, native typecheck/export, release checks.
- Tesseracs staging: 3 lifecycle tests plus type/release/version checks.
- Platonic Play: lifecycle/type/release/export/nginx checks.

Known failures:

- Original Memuli Expo HTML `401` is covered by a regression test and the deployed smoke path now fetches the manifest with the browser session and its tokenized bundle without that cookie.
- Rollout remains ordered: deploy shared Chat policy first, then Tesseracs and Platonic Play edge adapters.

Next action:

Complete and verify the three staging deployments, then exercise anonymous expiry redirects and native launch handoffs live.

Recovery notes:

Monitor Memuli run `31929626822` and Chat run `31929733673`. After Chat succeeds, dispatch the Tesseracs staging and Platonic Play staging feature branches. Never place a native launch token in an external QR service; QR data must remain an HTTPS bootstrap URL.
