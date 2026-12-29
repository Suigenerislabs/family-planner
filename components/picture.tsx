import { useState, type ChangeEvent } from "react";
import { small } from "@/lib/photo";
import type { Ctx } from "./planner";

export function Picture({ t, picture }: Ctx) {
  const [how, setHow] = useState<"" | "busy" | "failed">("");
  async function send(method: "PUT" | "DELETE", body?: Blob) {
    const r = await fetch("/api/picture", { method, headers: { "Content-Type": body?.type || "image/jpeg" }, body });
    if (!r.ok) throw new Error(String(r.status));
  }
  async function run(work: () => Promise<void>) { setHow("busy"); try { await work(); setHow(""); } catch { setHow("failed"); } }
  const pick = (e: ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void run(async () => send("PUT", await small(f, [1600, 1200, 900], 1_500_000, true))); };
  return (
    <div className="bell"><p>{how === "failed" ? t.picFail : t.picAsk}</p>
      <label className="link pickpic" aria-busy={how === "busy"}>{how === "busy" ? t.picBusy : picture ? t.picNew : t.picDo}<input type="file" accept="image/*" disabled={how === "busy"} onChange={pick} /></label>
      {picture && how !== "busy" && <button className="link" onClick={() => run(() => send("DELETE"))}>{t.picOff}</button>}
    </div>
  );
}
