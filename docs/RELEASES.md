# Release history

| Date | Version | Notes |
| --- | --- | --- |
| 2026-11-29 | 0.1.0 | Initial standalone codebase: schema, privacy rules, 33 DB tests, Next.js app. Not yet deployed. |
| 2026-11-29 | 0.1.1 | Deployed to offday-dating.vercel.app on Supabase project mbfzhkphtkcvljdzebop. Test 1 (two accounts) passed. |
| 2026-11-29 | 0.1.2 | offdaydating.com connected; sign-in links use the real domain. |
| 2026-11-29 | 0.1.3 | App moves to app.offdaydating.com (offdaydating.com stays the GoDaddy landing site). Installable on phones (web app manifest, home-screen icon, full-screen). |
| 2026-11-29 | 0.1.4 | Sign-in email from no-reply@offdaydating.com via Resend; verified by sign-in on app.offdaydating.com. |
| 2026-11-30 | 0.2.0 | Entertainment-first positioning (roles grouped by industry: touring, film and TV, festivals and events, sports, theater, artist teams, other work travel). Safety page with safety policy and tips; no-background-check disclosure at signup, on profiles and in Terms; terms acceptance required and stamped server-side; contact email filled in; desktop sidebar layout; sign-in screen uses the design guide's headline. 36/36 DB tests; live migration applied; advisor shows no new findings. |
| 2026-11-30 | 0.2.1 | New Off Day Dating logo: wordmark in the header, desktop sidebar and sign-in (white version), new pin-and-heart app icon, home-screen icon and favicon. |
| 2026-11-30 | 0.2.2 | Launch splash: the heart pin fills with cobalt, spins, then opens into the app (once per session; skipped instantly on reload; static for reduced-motion users). Page loads show a looping pin fill. |
| 2026-11-30 | 0.3.0 | Discover is a real swipe deck: drag right to like, left to pass (card tilts, LIKE/PASS stamps, springs back under 30%), tap to open the profile, Pass / Info / Like buttons. Tested with real pointer drags in a headless browser. |
| 2026-11-30 | 0.3.1 | Paste a whole schedule (Me → My travel schedule): finds dates, cities and off/travel days; review each row, pick the nearest city for unknown ones, then add all at once. Reusable slide-up sheet (drag down, tap outside or Escape to close). Parser unit-tested; live check by Aubrey pending. |
| 2026-11-30 | 0.3.2 | Schedule reader handles real routings: uses the header year and rolls over at New Year's, skips empty and place-less days, ignores date-range headers, matches venues (Red Rocks, MSG, Nassau Coliseum) and suburbs (Daly City, Bridgeview, Worcester). 106 more cities (161 total, all time zones valid). Tested on a real 14-page, full-year routing: 87 of 89 stops matched; the 2 left are unplaceable (truncated text, "France"). Unplaced rows start unticked. |
| 2026-11-30 | 0.3.3 | Sign-in redesigned for desktop: split screen with the brand panel left (headline, large faint pin) and the form right. Phone layout unchanged. |
| 2026-11-30 | 0.3.4 | Upload a schedule file (PDF, .txt, .csv) in the paste sheet. Read entirely on the device with pdf.js (script evaluation off); never uploaded or stored. Tested in a headless browser with a real 14-page routing PDF (text read, 87/89 stops matched). Middleware no longer blocks static .mjs/.ico files. |
