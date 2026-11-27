# Publish without giving payment details

The website can use its own single-owner access-key login instead of Cloudflare Access. No Zero Trust subscription, team domain, audience, or payment method is required by this login implementation. Cloudflare Workers and D1 remain subject to the limits of your account plan. This does not provide live market data or automated reports.

## Existing deployment

Keep your current `wrangler.json`, including your real D1 database ID and binding `DB`. Leave `TEAM_DOMAIN` and `POLICY_AUD` empty. No new database migration is required: the existing `request_limits` table is used. Do not buy or activate Zero Trust. If you already enabled an Access policy on this Worker, remove that policy in Cloudflare before testing this alternative (do not merely change the application code).

Update these source files from the new repository version:

- `worker/index.ts`
- `lib/owner-login.ts`
- `app/page.tsx`
- `tests/api.test.mjs`
- `tests/owner-login.test.mjs`

From your project folder, run `npm.cmd run check`. Preserve `package-lock.json`; no new package installation is needed for this update.

## Generate your private access key on your own computer

In PowerShell run:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

This generates 64 hexadecimal characters. Save the entire value in your password manager as the MarketScope owner access key. Do not send it to ChatGPT, commit it to GitHub, or include it in screenshots. Do not use a memorable password or repeat a character 64 times; the random key is the security requirement. The server checks its format, but cannot check how randomly you generated it.

Store it privately on the already deployed Worker:

```powershell
npx.cmd wrangler secret put OWNER_LOGIN_KEY --config wrangler.json
```

Paste the key at the secret prompt and press Enter. A Worker secret is separate from wrangler.json. Never put the key in a `vars` entry or browser source. It remains stored across normal deployments.

Then run:

```powershell
npm.cmd run build
npm.cmd run deploy
```

Visit your production URL. It should redirect to `/login`; paste your key into the password field. The dashboard uses a signed, two-hour, Secure/HttpOnly/SameSite=Strict cookie. A Sign out link opens the logout confirmation page. Sign out clears this browser's cookie; a copied cookie remains valid until expiry unless you rotate the key. To invalidate every session, generate a new key and replace the Worker secret using the same command.

## Verify after deployment

1. In a private browser window, the root URL should lead to sign-in.
2. A wrong key should not open the dashboard.
3. Sign in with the correct key; save a stock and reload to verify persistence.
4. Sign out; an unauthenticated request to `/api/watchlist` must not return private data.
5. Authentication failures must not reveal the key in errors or logs.

Missing or invalid secret configuration fails closed. Do not weaken the production `run_worker_first` setting; it ensures assets also pass through authentication. Local development still uses its existing loopback developer identity and does not require the production key.

## Recovery and limits

There is no email-based password reset or MFA in this application login. If you lose the key, use your authenticated Cloudflare account to replace the secret with a newly generated key. Protect that account with MFA. Watchlists use the stable owner ID `owner`; earlier local-development or Cloudflare Access identities have separate records and are not automatically migrated.

Sign-in allows at most ten POST attempts per minute globally for this private application. An attacker could temporarily prevent sign-in by consuming that quota; existing sessions continue to work. This does not eliminate denial-of-service risk or guarantee operation within the Workers Free CPU limits. Test the real deployment and monitor request/CPU/D1 usage. No paid upgrades have been enabled by this source change.

The original PDF/owner manual describes the earlier Cloudflare Access path. Use this document for authentication setup instead; its other backup and maintenance sections remain useful.
