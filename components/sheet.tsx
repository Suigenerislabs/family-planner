import { useEffect, useRef, type FormEvent, type ReactNode } from "react";

/** A form that slides over the page. Saving closes it, unless `submit` returns false. */
export function Sheet({ children, submit, close }: { children: (shut: () => void) => ReactNode; submit: (e: FormEvent<HTMLFormElement>) => boolean | void; close: () => void }) {
  const box = useRef<HTMLDialogElement>(null), shut = () => box.current?.close();
  useEffect(() => { box.current?.showModal(); }, []);
  return <dialog ref={box} onClose={close} onClick={(e) => { if (e.target === box.current) shut(); }}><form onSubmit={(e) => { e.preventDefault(); if (submit(e) !== false) shut(); }}>{children(shut)}</form></dialog>;
}
