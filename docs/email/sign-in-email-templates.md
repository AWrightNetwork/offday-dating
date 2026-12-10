# Sign-in email templates (Supabase → Authentication → Emails)

Why: links that end in `/auth/callback?code=…` only work in the browser that asked for them. On 9 Dec 2026, 5 of 10 new sign-ups opened the link elsewhere (phone mail app, another device) and never got in. These templates link to `/auth/confirm`, which works in any browser on any device, and include the code as a backup.

Apply both templates in the same sitting, **after** the app release that adds `/auth/confirm` is live. Keep a copy of the current templates first so they can be restored.

## Confirm signup (new members)

Subject: `Your Off Day sign-in link`

```html
<h2>Welcome to Off Day</h2>
<p>Tap the button to sign in. It works on any phone or computer.</p>
<p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email"
      style="display:inline-block;padding:12px 20px;background:#2944e6;color:#ffffff;border-radius:10px;text-decoration:none;font-weight:600">Sign in to Off Day</a></p>
<p>Or type this code on the sign-in page: <strong style="font-size:20px;letter-spacing:2px">{{ .Token }}</strong></p>
<p style="color:#5f6170">The link and code expire in one hour. If you didn't ask for this, you can ignore this email.</p>
<p style="color:#5f6170">Off Day: dating for people who travel for work.</p>
```

## Magic link (returning members)

Subject: `Your Off Day sign-in link`

Same body as above, with the heading `Sign in to Off Day`.

## Settings to check at the same time

- Site URL: `https://app.offdaydating.com`
- Redirect URLs include `https://app.offdaydating.com/**`
- Email OTP length: 6 (the sign-in page accepts 6 to 8 digits either way)

## Rollback

Paste the saved templates back. Old links keep working through `/auth/callback`, which now shows a clear message instead of failing silently.

## Test after applying (two-phone test log rows 1.1 to 1.3)

1. Ask for a link on a laptop, open it on a phone: signed in on the phone.
2. Ask on a phone, open the link in the Gmail app: signed in.
3. Ask for a link, type the code instead: signed in.
4. Open the same link twice: second time shows "expired or already used".
5. Brand-new email address: account created, lands in setup.
