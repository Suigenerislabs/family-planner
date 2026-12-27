import "server-only";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { isFamily } from "./family.ts";

export type Who = { id: string; name: string; email: string; ok: boolean };
const seen = new Map<string, { who: Who; until: number }>();

/** Who is asking, and whether they are family. Null when signed out. */
export async function who(): Promise<Who | null> {
  const { userId } = await auth();
  if (!userId) return null;
  const hit = seen.get(userId);
  if (hit && hit.until > Date.now()) return hit.who;
  const u = await (await clerkClient()).users.getUser(userId);
  const mail = u.primaryEmailAddress, email = mail?.emailAddress ?? "";
  const ok = mail?.verification?.status === "verified" && isFamily(email, process.env.FAMILY_EMAILS);
  const me = { id: userId, name: u.firstName || email.split("@")[0], email, ok };
  seen.set(userId, { who: me, until: Date.now() + (ok ? 300_000 : 10_000) });
  return me;
}
