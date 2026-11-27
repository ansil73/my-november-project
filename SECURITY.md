# Security and owner access

Production uses Cloudflare Access signed JWT verification (signature, issuer, audience, expiry and required claims) plus OWNER_EMAIL restriction. Internal identity headers are stripped before trusted identity is injected. Assets pass through Worker authentication. Missing configuration fails closed.

Local loopback development uses a synthetic identity; do not expose dev mode publicly. Watchlist writes validate origin, JSON and inputs, limit body size and rate, and scope database access by authenticated identity. Private responses are no-store; security headers are applied. CSP permits inline hydration and is not a claim of perfect XSS protection.

Use HTTPS, MFA, private GitHub, least privilege and backups. Do not commit secrets or log tokens. Rotate exposed credentials immediately. This is not end-to-end encrypted storage or a security certification. Production account configuration and access testing are required. See OWNER_MANUAL.md for setup and incident steps.

## Optional owner-key login

When `OWNER_LOGIN_KEY` is present, owner-key authentication takes precedence over Access. An invalid key format fails closed. Generate 32 random bytes encoded as 64 lowercase hexadecimal characters and store only in a Worker secret. Native timing-safe comparison, a bounded form body, same-origin POST checks, a ten-attempt/minute global D1 counter, and two-hour HS256 host-bound cookies protect this path. Cookies are Secure, HttpOnly and SameSite=Strict. Root pages redirect to sign-in, while unauthenticated APIs/assets are denied. The stable identity is `owner`.

Sign out clears the browser cookie; copied cookies remain usable until expiry. Rotate the key to invalidate all sessions. No email reset or application MFA is implemented. Global sign-in throttling may be exhausted by an attacker; it is not a DDoS guarantee. Protect the Cloudflare account with MFA. See NO_CARD_SETUP.md for setup and recovery. The old Access mode remains available when this secret is absent and all Access settings are configured.
