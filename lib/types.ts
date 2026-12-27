export type Item = { id: string; name: string; qty: string; cat: string; by: string; done: boolean };
/** One change to one item. With a name it also creates the item if it is missing. */
export type Op = { id: string; name?: string; qty?: string; cat?: string; done?: boolean; gone?: boolean };
export type Often = { name: string; cat: string };
export type State = { v: number; me: { id: string; name: string }; items: Item[]; often: Often[] };

/** The same rule the server follows, so the screen can change before the server answers. */
export function applyOp(items: Item[], op: Op, by: string): Item[] {
  if (op.gone) return items.filter((i) => i.id !== op.id);
  const { id, gone, ...set } = op;
  if (items.some((i) => i.id === id)) return items.map((i) => (i.id === id ? { ...i, ...set } : i));
  return op.name ? [...items, { id, name: op.name, qty: op.qty ?? "", cat: op.cat ?? "other", by, done: op.done ?? false }] : items;
}
