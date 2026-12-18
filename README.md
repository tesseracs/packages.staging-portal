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

## Server-owned staging sessions

New consumers should provide three optional callbacks on `StagingPortalConfig`:

```ts
const config = {
  // ...existing portal configuration
  // For a static QR bootstrap such as `https://staging.example.test/?open=mobile`:
  autoOpenProjectId: new URLSearchParams(location.search).get('open') || undefined,
  validateAccess: async () => {
    const response = await fetch('/staging-access/session', { credentials: 'include' });
    return response.ok;
  },
  authenticateAccess: async ({ username, password }) => {
    const response = await fetch('/staging-access/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    return response.ok;
  },
  prepareProjectAccess: async (project, action) => {
    const response = await fetch(`/staging-access/projects/${project.id}/launch`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ href: action?.href || project.href }),
    });
    if (response.status === 401) return null;
    if (!response.ok) throw new Error('launch unavailable');
    return response.json(); // { href, expiresAt? }
  },
};
```

`validateAccess` runs before projects are shown. `false` means the remembered
session expired and silently returns the user to login. A rejection displays only
the portal's generic verification message; upstream error text is never rendered.

`prepareProjectAccess` runs automatically after access is established. `expiresAt`
is Unix epoch milliseconds; when supplied, the portal refreshes access shortly
before it expires. Returning `null` means browser access expired and returns to
login. Pressing a project action always prepares a fresh launch before navigation,
and passes the selected `{ label, href }` action as the callback's second argument.
Projects without `actions` keep their existing single `href` action.

Installer `downloads` remain separate direct-download links. They are neither sent
to `prepareProjectAccess` nor converted into runnable project actions.

QR data remains the static `project.qrData` (or static `project.href`) and is never
taken from the prepared result. Use a public HTTPS portal URL as QR data and set
`autoOpenProjectId` from its query parameter. After the scanned browser validates
or logs in, the portal mints the short-lived native href and opens it. This keeps
native credentials away from the external QR image service.

With callbacks, credentials and session material are never stored by this package.
The product adapter should use a `Secure`, `HttpOnly`, `SameSite` cookie with its
own seven-day sliding policy. Only the non-secret language preference is stored in
local storage. Consumers without callbacks retain the legacy local SHA-256 check
and boolean `ok` marker for backward compatibility.
