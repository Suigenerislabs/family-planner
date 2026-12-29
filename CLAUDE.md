# Family planner

Private app for one couple and their household, used mostly on iPhones from the Home Screen. Next.js on Vercel, Clerk, Neon Postgres.

## How it works
- Access: `lib/who.ts` allows only verified addresses in `FAMILY_EMAILS`. Every API route calls it. Unset means nobody.
- Shared data (shopping, events, to-dos): the phone changes its own copy first, queues the change in localStorage, then posts it to `/api/sync`. Changes are safe to send twice, because the phone makes the ids. `applyOp` in `lib/types.ts` and `applyOps` in `lib/store.ts` must follow the same rule; a test checks it.
- Typing: `lib/quick.ts` turns "dentist Tue 4pm" into an event, a to-do or shopping, in both languages. It runs on the phone, with no AI. Add a line to the test table for each new phrase.
- People: first names come from `FAMILY_PEOPLE`. Never write the family's names in the repo.
- Updates: open pages ask `/api/sync?v=` every 3 seconds, 12 when idle. The server answers `{same:true}` cheaply.
- Training has moved to its own app. Sessions still show on Today and the calendar, and nothing here makes new plans. `lib/plan.ts` and `lib/watch.ts` stay until that app has taken them over. `lib/plan.ts` builds the plan by fixed rules, and a test holds it to them: long runs grow at most 2 km, weeks about a tenth, every fourth week is lighter, and a long run is never more of a week than the usual weekly km can carry. Change the rules only with care for the person running them.
- Watches: `lib/watch.ts` sends runs through intervals.icu and reads back what was run. Steps use heart rate zones, because pace targets have been reported to get lost on the way to the Forerunner 965. If Garmin approves direct access to its Training API, replace only the bottom half of that file.
- Reminders: `lib/remind.ts` decides what is due, `lib/jobs.ts` puts it in Vercel Queues with a delay. There is no cron: a nightly `tick` job plans the next night, and opening the app starts it again if it ever stopped. The queue can deliver twice, so the `sent` table decides. The queue hands a message to the version that sent it, so each new version plans everything again when the app is first opened (`wake`), and older ones stand down (`live`). `Queue` with follow routing is refused by Vercel for this project; do not use it. After a change here, check the runtime errors on Vercel once it is live. Jobs must stay readable by the next version.
- Private: to-dos and habits have an `owner` on the server; the phone only sees `mine`. `readAll` takes who is asking, and `applyOps` refuses changes to someone else's. `"everyone"` is for the server's own jobs and must never reach a phone. Events are always shared. Never weaken this; a test tries to get around it.
- Mine: one person's own page (`components/mine.tsx`). `lib/energy.ts` moves their own untimed tasks that are not marked important to quieter days on a low day and brings them back. The level itself stays on the phone.
- News: when someone adds to the shopping list or calendar, `lib/news.ts` notes it in the same transaction and a queue job tells the others after 30 quiet seconds, in one message. Ticks, changes, undo and the nightly housekeeping are not news.
- By itself: `lib/auto.ts` is the nightly housekeeping (old ticks, usual shopping, a missed long run). It must be safe to run twice, and never guess about training.
- Claude: `/mcp` offers three tools from `lib/claude.ts`, behind the same family list. They make the same ops as the phones and go through `lib/save.ts`.
- Lists: Today shows two standing lists (`components/lists.tsx`), the family's and one's own, each with its own Add button that needs only a name. The 06:30 message names one undated thing a day.
- Habits: `lib/habits.ts` counts the days. Ticks older than 60 days travel as one short string per habit (`past`), so the phone never downloads a year of rows.
- To-dos: they need no day, and have an importance (`prio`: 1, 0, -1), a time, a reminder and a repeat. Ticking a repeating one moves it to its next day (`nextTime` in `lib/days.ts`) instead of closing it.
- Calendar: day, week and month all read `entries` in `components/calendar.tsx`, which joins events, training and to-dos. On a wide screen the week becomes seven columns.
- Places: an event may have a `place`, typed ("vaccines 10am at Dischem") or filled in. It opens in Apple Maps, and stands in reminders and messages.
- Meals: `lib/meals.ts` turns a week of meals into one list and fills empty evenings with what was eaten longest ago. Every planned meal has a recipe with its ingredients, one on each line.
- Leftovers: `leftover` on a meal means it was cooked the evening before. It has a recipe but nothing to buy, and it follows its dinner when that is changed or removed (`eatenAgain`).
- Recipes: `steps` and `serves` stand apart from the ingredients; the note is the link. A link is read by `lib/page.ts` (public addresses only, with an honest name; a site that refuses stays refused) and `lib/recipe.ts`, no AI. Photos, and pages or text those rules cannot split, go to `lib/read.ts`: a model on Vercel AI Gateway within the free monthly credit, signed in with the project's own token, so there is no key. Nothing is saved until someone taps Save, and photos are never kept. When a recipe has ingredients but no method (common on Instagram), the next link, photo or text only adds the method.
- Steps: stored one on each line without numbers. The form shows them numbered and spaced (`numbered`), and `stepList` reads them back and cuts one long paragraph at its sentences.
- Windows: every `<dialog>` opens through `useWindow` in `components/sheet.tsx`, which holds the page behind it still. The form inside is what scrolls.
- Ingredients both ways: `list` on a meal or recipe holds what it put on the shopping list. `putOn` and `takeOff` in `lib/meals.ts` use it, so taking off never removes what another meal needs, what was there before, or what is bought.
- Helpers: addresses in `HELPER_EMAILS` only see the shopping list, and may change only what they added. The server enforces it (`readList` and `helperMay` in `lib/store.ts`). Every other route asks for `me.ok`, which a helper never has. Keep it that way.
- Picture: the family picture on Today is in the `pictures` table, behind the family list (`app/api/picture`). Never in the repo.
- Offline: `public/sw.js` keeps the page and its code. The cache name also appears in `components/planner.tsx`.
- Tables: add a new numbered file in `db/`. Never edit one that has been deployed. They run on each deploy.
- Words: everything on screen lives in `lib/words.ts`, in English and Afrikaans.

## Rules
- No sign-in bypass in this repo, not even for tests.
- No secrets in the repo. Settings go in Vercel.
- Look: old Cape fruit crate labels. Each tab is its own label with one strong field and a flat scene in `components/label.tsx`: green Today, blue Calendar, plum Mine, crimson Meals, orange Shopping. Accent colours come from `data-tab` in `globals.css`. One typeface, Gabarito. No gradients, glass or generic dashboard cards.
- Touch targets at least 44px. Check at 390px wide, light and dark.

## Next, in this order
1. Important contacts: doctor, babysitter, emergency numbers.
2. Other calendars, followed from a link, and a private read-only feed for Apple Calendar.
