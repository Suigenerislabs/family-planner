import { useEffect, useRef, type FormEvent, type ReactNode, type RefObject } from "react";

let open = 0, top = 0;
/** Holds the page behind a window still. On an iPhone a finger otherwise moves that page instead of the window. */
function hold() {
  const s = document.body.style;
  if (!open++) { top = window.scrollY; Object.assign(s, { position: "fixed", top: `${-top}px`, left: "0", right: "0" }); }
  return () => { if (!--open) { Object.assign(s, { position: "", top: "", left: "", right: "" }); window.scrollTo({ top, behavior: "instant" }); } };
}
/** Opens a window over the page for as long as it is on screen. Its form is the part that scrolls. */
export function useWindow(box: RefObject<HTMLDialogElement | null>) {
  useEffect(() => { const free = hold(); box.current?.showModal(); return free; }, []);
}

/** A form that slides over the page. Saving closes it, unless `submit` returns false. */
export function Sheet({ children, submit, close }: { children: (shut: () => void) => ReactNode; submit: (e: FormEvent<HTMLFormElement>) => boolean | void; close: () => void }) {
  const box = useRef<HTMLDialogElement>(null), shut = () => box.current?.close();
  useWindow(box);
  return <dialog ref={box} onClose={close} onClick={(e) => { if (e.target === box.current) shut(); }}><form onSubmit={(e) => { e.preventDefault(); if (submit(e) !== false) shut(); }}>{children(shut)}</form></dialog>;
}
