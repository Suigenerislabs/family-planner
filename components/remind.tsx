import { useEffect, useState } from "react";
import type { Ctx } from "./planner";

type How = "" | "home" | "off" | "on" | "blocked" | "busy" | "failed";
const json = (method: string, body: object) => fetch("/api/phone", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** Turns notifications on for this phone. iPhones only allow it once the app is on the Home Screen. */
export function Remind({ t, lang }: Ctx) {
  const [how, setHow] = useState<How>("");
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (!("PushManager" in window)) { if (/iPhone|iPad/.test(navigator.userAgent)) setHow("home"); return; }
    navigator.serviceWorker.getRegistration().then(async (r) => setHow((await r?.pushManager.getSubscription()) ? "on" : Notification.permission === "denied" ? "blocked" : "off")).catch(() => {});
  }, []);
  async function on() {
    setHow("busy");
    try {
      if ((await Notification.requestPermission()) !== "granted") return setHow("blocked");
      const { key } = await (await fetch("/api/phone")).json(), reg = await navigator.serviceWorker.ready;
      const raw = Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw })), { endpoint, keys } = sub.toJSON();
      const res = await json("POST", { endpoint, keys, lang });
      if (!res.ok) { await sub.unsubscribe(); return setHow("failed"); }
      setHow("on");
    } catch { setHow("failed"); }
  }
  async function off() {
    setHow("busy");
    try { const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (sub) { await json("DELETE", { endpoint: sub.endpoint }); await sub.unsubscribe(); } setHow("off"); } catch { setHow("on"); }
  }
  if (!how) return null;
  if (how === "on") return <div className="bell"><button className="link" onClick={off}>{t.remindOff}</button></div>;
  return <div className="bell"><p>{how === "home" ? t.remindHome : how === "blocked" ? t.remindNo : how === "failed" ? t.remindFail : t.remindAsk}</p>{how !== "home" && how !== "blocked" && <button className="main" disabled={how === "busy"} onClick={on}>{t.remindDo}</button>}</div>;
}
