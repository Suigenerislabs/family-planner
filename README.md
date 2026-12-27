# Family planner

A private planner for one family: today at a glance, a shared calendar, to-dos and a shopping list. It updates on both phones, works without signal, and speaks English and Afrikaans.

## Set up

1. **Vercel.** Import this repo as a new project and deploy. The first deploy works without any settings, but nobody can sign in yet.
2. **Neon.** In the Vercel project, open Storage and add a Neon database. It fills in `DATABASE_URL` and `DATABASE_URL_UNPOOLED`.
3. **Clerk.** Create an application for this planner only. Copy its two API keys.
4. **Vercel settings.** Under Settings, Environment Variables, add:
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`
   - `FAMILY_EMAILS`: the two email addresses that may use it, separated by a comma
   - `FAMILY_PEOPLE` (optional): first names to plan for, children included, separated by commas
5. **Redeploy.** This makes the tables.
6. **Phones.** Open the site in Safari, sign in, then Share, Add to Home Screen.

Anyone else who signs in sees "This planner is private" and none of your data.

## Commands

`npm test` checks the list. `npm run dev` runs it on your computer, with the settings from `.env.example` in `.env.local`.
