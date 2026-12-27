# Family planner

A private planner for one family: today at a glance, a shared calendar with reminders, to-dos, a shopping list, and training plans that reach a Garmin watch. It updates on both phones, works without signal, and speaks English and Afrikaans.

## Set up

1. **Vercel.** Import this repo as a new project and deploy. The first deploy works without any settings, but nobody can sign in yet.
2. **Neon.** In the Vercel project, open Storage and add a Neon database. It fills in `DATABASE_URL` and `DATABASE_URL_UNPOOLED`.
3. **Clerk.** Create an application for this planner only. Copy its two API keys.
4. **Vercel settings.** Under Settings, Environment Variables, add:
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`
   - `FAMILY_EMAILS`: the two email addresses that may use it, separated by a comma
   - `FAMILY_PEOPLE` (optional): first names to plan for, children included, separated by commas
5. **Redeploy.** This makes the tables.
6. **Phones.** Open the site in Safari, sign in, then Share, Add to Home Screen. Open it from there and choose Turn on reminders at the bottom of Today.

For reminders to reach the right person, the first name in Clerk should match the name in `FAMILY_PEOPLE`.

## Runs on a Garmin watch (optional)

Garmin's own key can only read, so runs travel through intervals.icu, which is free. Each person does this once:

1. Make an account at https://intervals.icu.
2. In its Settings, connect Garmin and tick both downloading activities and "Upload planned workouts".
3. Check the heart rate zones there. The watch uses them for its targets.
4. In Settings, under Developer Settings, make an API key.

Then add one setting in Vercel and redeploy: `WATCH_KEYS`, as `Name=key,Name=key`, with the same first names as in `FAMILY_PEOPLE`.

Easy, steady and long runs for the next ten days are sent. intervals.icu passes about a week of them to Garmin, and the watch picks them up when it syncs. Once a run is recorded, its session ticks itself off with the real distance. Strength sessions and the race stay in the app.

Anyone else who signs in sees "This planner is private" and none of your data.

## Commands

`npm test` checks the list. `npm run dev` runs it on your computer, with the settings from `.env.example` in `.env.local`.
