import "server-only";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { isFamily } from "./family.ts";

export type Who = { id: string; name: string; email: string; ok: boolean; helper: boolean };
const seen = new Map<string, { who: Who; until: number }>();

/** Who is asking, and whether they are family. Null when signed out. */
export async function who(): Promise<Who | null> {
  const { userId } = await auth();
  return userId ? whoIs(userId) : null;
}
export async function whoIs(userId: string): Promise<Who> {
  const hit = seen.get(userId);
  if (hit && hit.until > Date.now()) return hit.who;
  const u = await (await clerkClient()).users.getUser(userId);
  const mail = u.primaryEmailAddress, email = mail?.emailAddress ?? "";
  const ok = mail?.verification?.status === "verified" && isFamily(email, process.env.FAMILY_EMAILS);
  const helper = !ok && mail?.verification?.status === "verified" && isFamily(email, process.env.HELPER_EMAILS);   // only the shopping list: every route asks for `ok`, and only the sync route looks at this
  const me = { id: userId, name: u.firstName || email.split("@")[0], email, ok, helper };
  seen.set(userId, { who: me, until: Date.now() + (ok || helper ? 300_000 : 10_000) });
  return me;
}
/** The first names to plan for. */
export const family = () => (process.env.FAMILY_PEOPLE ?? "").split(",").map((s) => s.trim().slice(0, 40)).filter(Boolean).slice(0, 8);
