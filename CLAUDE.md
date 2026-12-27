# Family planner

Private app for one couple and their household, used mostly on iPhones from the Home Screen. Next.js on Vercel, Clerk, Neon Postgres.

## How it works
- Access: `lib/who.ts` allows only verified addresses in `FAMILY_EMAILS`. Every API route calls it. Unset means nobody.
- Shared data (shopping, events, to-dos): the phone changes its own copy first, queues the change in localStorage, then posts it to `/api/sync`. Changes are safe to send twice, because the phone makes the ids. `applyOp` in `lib/types.ts` and `applyOps` in `lib/store.ts` must follow the same rule; a test checks it.
- Typing: `lib/quick.ts` turns "dentist Tue 4pm" into an event, a to-do or shopping, in both languages. It runs on the phone, with no AI. Add a line to the test table for each new phrase.
- People: first names come from `FAMILY_PEOPLE`. Never write the family's names in the repo.
- Updates: open pages ask `/api/sync?v=` every 3 seconds, 12 when idle. The server answers `{same:true}` cheaply.
- Offline: `public/sw.js` keeps the page and its code. The cache name also appears in `components/planner.tsx`.
- Tables: add a new numbered file in `db/`. Never edit one that has been deployed. They run on each deploy.
- Words: everything on screen lives in `lib/words.ts`, in English and Afrikaans.

## Rules
- No sign-in bypass in this repo, not even for tests.
- No secrets in the repo. Settings go in Vercel.
- Look: flat Cape fruit crate label style. Deep green, leaf green, orange, sun yellow. One typeface, Gabarito. No gradients, glass or generic dashboard cards.
- Touch targets at least 44px. Check at 390px wide, light and dark.

## Next, in this order
1. Training: a plan towards a race, sessions on the family calendar, ticked off with how it felt.
2. Reminders as phone notifications.
3. A Claude connector, so "add milk" works from Claude. See the garmin-bridge repo for the sign-in pattern.
4. Meals that fill the shopping list.
5. Optional: a private read-only feed so events also show in Apple Calendar.
