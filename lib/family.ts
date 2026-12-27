/** Only the addresses in FAMILY_EMAILS. An empty setting lets nobody in. */
export function isFamily(email: string, setting: string | undefined): boolean {
  const e = email.trim().toLowerCase();
  return !!e && (setting ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean).includes(e);
}
