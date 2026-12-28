import { useState, type ChangeEvent } from "react";
import type { Ctx } from "./planner";

/** Makes a picture small enough to load at once, and leaves out where and when it was taken. */
async function small(file: File): Promise<Blob> {
  if (file.type === "image/png" && file.size < 1_000_000) return file;   // a drawing stays sharp, and its colours exact
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  for (const side of [1600, 1200, 900]) {
    const k = Math.min(1, side / Math.max(img.width, img.height)), box = document.createElement("canvas"), c = box.getContext("2d")!;
    box.width = Math.round(img.width * k); box.height = Math.round(img.height * k);
    c.fillStyle = "#12573a"; c.fillRect(0, 0, box.width, box.height);   // see-through parts take the colour of the page
    c.drawImage(img, 0, 0, box.width, box.height);
    const out = await new Promise<Blob | null>((ok) => box.toBlob(ok, "image/jpeg", 0.86));
    if (out && out.size < 1_500_000) return out;
  }
  throw new Error("too big");
}
export function Picture({ t, picture }: Ctx) {
  const [how, setHow] = useState<"" | "busy" | "failed">("");
  async function send(method: "PUT" | "DELETE", body?: Blob) {
    const r = await fetch("/api/picture", { method, headers: { "Content-Type": body?.type || "image/jpeg" }, body });
    if (!r.ok) throw new Error(String(r.status));
  }
  async function run(work: () => Promise<void>) { setHow("busy"); try { await work(); setHow(""); } catch { setHow("failed"); } }
  const pick = (e: ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void run(async () => send("PUT", await small(f))); };
  return (
    <div className="bell"><p>{how === "failed" ? t.picFail : t.picAsk}</p>
      <label className="link pickpic" aria-busy={how === "busy"}>{how === "busy" ? t.picBusy : picture ? t.picNew : t.picDo}<input type="file" accept="image/*" disabled={how === "busy"} onChange={pick} /></label>
      {picture && how !== "busy" && <button className="link" onClick={() => run(() => send("DELETE"))}>{t.picOff}</button>}
    </div>
  );
}
