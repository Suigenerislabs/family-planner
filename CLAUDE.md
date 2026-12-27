# Family planner

Private app for one couple and their household, used mostly on iPhones from the Home Screen. Next.js on Vercel, Clerk, Neon Postgres.

## How it works
- Access: `lib/who.ts` allows only verified addresses in `FAMILY_EMAILS`. Every API route calls it. Unset means nobody.
- List: the phone changes its own copy first, queues the change in localStorage, then posts it. Changes are safe to send twice, because the phone makes the ids. `applyOp` in `lib/types.ts` and `applyOps` in `lib/list.ts` must follow the same rule; a test checks it.
- Updates: open pages ask `/api/list?v=` every 3 seconds, 12 when idle. The server answers `{same:true}` cheaply.
- Offline: `public/sw.js` keeps the page and its code. The cache name also appears in `components/list.tsx`.
- Tables: add a new numbered file in `db/`. Never edit one that has been deployed. They run on each deploy.
- Words: everything on screen lives in `lib/words.ts`, in English and Afrikaans.

## Rules
- No sign-in bypass in this repo, not even for tests.
- No secrets in the repo. Settings go in Vercel.
- Look: flat Cape fruit crate label style. Deep green, leaf green, orange, sun yellow. One typeface, Gabarito. No gradients, glass or generic dashboard cards.
- Touch targets at least 44px. Check at 390px wide, light and dark.

## Next, in this order
1. **Calendar inside the app.** Events live in our own database, not Google or Apple. Add, change, repeat (birthdays, weekly), all-day, who it is for. Quick add such as "dentist Tuesday 4pm". Times are Africa/Johannesburg.
2. **Today screen**, the first thing you see: today and the next few days, open to-dos, what is on the list.
3. **Reminders** as phone notifications (web push, which needs the Home Screen app). Vercel's free plan does not run frequent scheduled jobs, so choose what triggers them first.
4. To-dos with who does what.
5. Meals that fill the shopping list.
6. A Claude connector, so "add milk" works from Claude. See the garmin-bridge repo for the sign-in pattern.
7. Optional: a private read-only feed so events also show in Apple Calendar.
