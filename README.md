# Family planner

A private planner for one family: today at a glance, a shared calendar with reminders, to-dos, a shopping list, habits and savings. It updates on both phones, works without signal, and speaks English and Afrikaans.

## Set up

1. **Vercel.** Import this repo as a new project and deploy. The first deploy works without any settings, but nobody can sign in yet.
2. **Neon.** In the Vercel project, open Storage and add a Neon database. It fills in `DATABASE_URL` and `DATABASE_URL_UNPOOLED`.
3. **Clerk.** Create an application for this planner only. Copy its two API keys.
4. **Vercel settings.** Under Settings, Environment Variables, add:
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`
   - `FAMILY_EMAILS`: the two email addresses that may use it, separated by a comma
   - `FAMILY_PEOPLE` (optional): first names to plan for, children included, separated by commas
   - `HELPER_EMAILS` (optional): addresses that may only see the shopping list and add to it, such as a nanny's. The server enforces it: nothing else is ever sent to them.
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

## Meals

Plan the week on the Meals tab. Each meal keeps its ingredients, so "Shop for 7 meals" puts everything on the shopping list, added up, after showing it first. "Fill the empty evenings" picks what was eaten longest ago.

## Habits and savings

- A habit takes one tap a day, for one person or kept together. Seven kept days earn a spare day, two at most, and a missed day uses one by itself. The three dots beside a habit open the last seven days, for a forgotten tick.
- Every habit, run and strength session fills a dot in the year.
- A savings jar asks what it is for, how much and by when, and says how much a month that takes. It is filled in by hand. It has no link to a bank.

## Your own picture

At the bottom of Today, choose a picture for the top of the page. It is kept in the database and shown only after signing in. Never add it to this repo.

## What it does by itself

- Reminds you 30 minutes before timed events and at the time of a to-do, sends the day's plan at 06:30, and sums up the week on Sunday at 18:30.
- Clears ticked shopping overnight, and puts back what you buy at regular times once it has seen four purchases. Take it off the list and it stays off until you buy it again.
- Sends runs to the watch and ticks them off with the real distance, even when they were run a day early or late.
- Moves a missed long run to the next day, once, and only when a watch confirms it was missed and the days around it are easy. Other missed runs are let go.

## Use it from Claude (optional)

Then "add milk and nappies" or "what is on this weekend" works in the Claude app, by voice too.

1. In Clerk, for this app, open Agents, MCP servers and add `https://your-address.vercel.app/mcp`. Turn on "Allow public clients to connect". Under OAuth applications, Settings, check that "Include Audience" is on.
2. In Claude, under Customize, Connectors, add a custom connector named `Family` with the same address, and sign in with an address from `FAMILY_EMAILS`.

Each person adds it to their own Claude account. If you use your own domain, set `MCP_RESOURCE_URL` to `https://your.domain/mcp`.

Anyone else who signs in sees "This planner is private" and none of your data.

## Commands

`npm test` checks the list. `npm run dev` runs it on your computer, with the settings from `.env.example` in `.env.local`.
