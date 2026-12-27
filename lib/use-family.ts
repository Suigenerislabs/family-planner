"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { applyOp, type Data, type Op, type State } from "./types";

const KEY = "family-2";
type Problem = "offline" | "trouble" | "refused" | null;
const EMPTY: Data = { items: [], events: [], todos: [] };

/**
 * Everything the family shares. Changes show at once, wait in a queue on this phone, and go to the server when it can
 * be reached. Other people's changes are fetched every few seconds while the page is open.
 */
export function useFamily() {
  const [state, setState] = useState<State | null>(null), [data, setData] = useState<Data>(EMPTY);
  const [waiting, setWaiting] = useState(0), [problem, setProblem] = useState<Problem>(null), [stranger, setStranger] = useState<string | null>(null);
  const mem = useRef<{ state: State | null; queue: Op[] }>({ state: null, queue: [] }), busy = useRef(false), active = useRef(0);

  const show = useCallback(() => {
    const { state, queue } = mem.current;
    setState(state); setWaiting(queue.length);
    setData(queue.reduce((d, o) => applyOp(d, o, state?.me.name ?? ""), (state ?? EMPTY) as Data));
    try { localStorage.setItem(KEY, JSON.stringify(mem.current)); } catch {}
  }, []);

  const sync = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      do {
        const m = mem.current, ops = m.queue.slice(0, 100);
        let res: Response;
        try {
          res = await fetch(ops.length ? "/api/sync" : `/api/sync?v=${m.state?.v ?? ""}`, {
            cache: "no-store", signal: AbortSignal.timeout(12_000),
            ...(ops.length ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ops }) } : {}),
          });
        } catch { setProblem("offline"); return; }
        if (res.status === 401) { location.assign("/sign-in"); return; }
        if (res.status === 403) { setStranger((await res.json().catch(() => ({}))).email ?? ""); return; }
        if (res.status === 400) { m.queue.splice(0, ops.length); setProblem("refused"); show(); continue; }
        if (!res.ok) { setProblem("trouble"); return; }
        const got = await res.json().catch(() => null);
        if (!got || !(got.same || Array.isArray(got.events))) { setProblem("trouble"); return; }
        setProblem(null); setStranger(null);
        if (got.same) return;
        // Someone else signed in on this phone: drop what the last person left behind.
        if (m.state && m.state.me.id !== got.me.id) m.queue = []; else m.queue.splice(0, ops.length);
        m.state = got; show();
      } while (mem.current.queue.length);
    } finally { busy.current = false; }
  }, [show]);

  const send = useCallback((ops: Op[]) => {
    if (!ops.length) return;
    active.current = Date.now(); mem.current.queue.push(...ops); show(); void sync();
  }, [show, sync]);

  useEffect(() => {
    try { const s = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (s && Array.isArray(s.queue)) { mem.current = s; show(); } } catch {}
    active.current = Date.now();
    let t = 0;
    const loop = async () => { if (!document.hidden) await sync(); t = window.setTimeout(loop, Date.now() - active.current < 180_000 ? 3000 : 12_000); };
    const wake = () => { if (!document.hidden) { active.current = Date.now(); void sync(); } };
    void loop();
    addEventListener("online", wake); document.addEventListener("visibilitychange", wake);
    return () => { clearTimeout(t); removeEventListener("online", wake); document.removeEventListener("visibilitychange", wake); };
  }, [show, sync]);

  return { state, data, waiting, problem, stranger, send };
}
