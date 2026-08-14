# @tesseracs/staging-portal

Reusable Expo/React Native web staging portal.

Tesseracs owns the generic staging logic:

- password-gated entry page
- language selector
- product/version cards
- Expo QR/link cards
- local unlock/language persistence

Child companies such as Memuli provide a small wrapper with brand text,
organization slug, stage-specific password hashes, product links, and versions.

Use `createStandardStagingProjects` for the common staging contract:

- `web` opens the current web app
- `desktop` renders one installer panel with Windows, Linux, and macOS download rows when configured
- `mobile` opens the Expo/mobile entry and renders its QR code
- `logotypeLab` opens an optional logo workbench when configured

Wrappers can append extra `StagingPortalProject` cards after those standard
entries for product-specific staging tools.

Credential rule:

- username is derived from the organization slug, for example `memuli`
- password is selected by stage, for example `staging`, `preview`, or `production-check`
- plaintext passwords stay outside git; wrappers commit only SHA-256 hashes
