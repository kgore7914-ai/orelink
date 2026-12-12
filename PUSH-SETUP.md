# Push notifications: setup

OreLink sends each notice (deal steps, price alerts, OreLink team notices) to:
1. the Notifications page and the bell badge (always on),
2. phone/browser pop-up alerts, once the steps below are done,
3. WhatsApp, once the WhatsApp keys are in .env.local and Meta has approved the templates (see lib/server/whatsapp.js).

## Switch on pop-up alerts (about 5 minutes)
1. In this folder run `pnpm install` (adds the `web-push` package).
2. Run `npx web-push generate-vapid-keys`. Put the two keys in `.env.local`:
   ```
   NEXT_PUBLIC_VAPID_PUBLIC_KEY=<Public Key>
   VAPID_PRIVATE_KEY=<Private Key>
   VAPID_SUBJECT=mailto:<your support email>
   ```
   Make the keys once and keep them. New keys switch off every device that already turned alerts on.
3. In Supabase, open SQL Editor, paste `supabase/25_push.sql` and run it.
4. Restart `pnpm dev`.
5. Sign in, open Notifications (the bell), tap **Turn on** under "Alerts on this device", then **Send me a test**.

## Testing on a phone
- Alerts need a secure (https) address. `http://localhost:3000` works on the PC itself. A phone opening `http://192.168.x.x:3000` will **not** get alerts. Use the online (https) site, or a tunnel such as `cloudflared tunnel --url http://localhost:3000`.
- Android: Chrome works straight away.
- iPhone/iPad (iOS 16.4 or later): open the site in Safari, tap Share, then **Add to Home Screen**. Open OreLink from the home screen icon, then turn alerts on.

## Price alerts when nobody has the app open (once the site is online)
Deal updates and admin notices are pushed by the app straight away. Price alerts are made by the database, so the database must call the site:
1. Add `PUSH_HOOK_SECRET=<any long random word>` to the site's environment variables, and redeploy.
2. In Supabase SQL Editor run, with your values:
   ```sql
   select vault.create_secret('https://your-orelink-site.com', 'orelink_site_url');
   select vault.create_secret('<the same PUSH_HOOK_SECRET>', 'orelink_push_secret');
   ```
