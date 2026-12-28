// The header pictures. Each tab is its own fruit crate label: one strong field, flat shapes, light from the upper left.
import type { ReactNode } from "react";
import type { Tab } from "./planner";

const rays = (x: number, y: number) => Array.from({ length: 13 }, (_, i) => { const a = (Math.PI / 12) * i, b = 0.055, p = (r: number) => `${(x - Math.cos(r) * 2400).toFixed(1)},${(y - Math.sin(r) * 2400).toFixed(1)}`; return `M${x},${y}L${p(a - b)}L${p(a + b)}Z`; }).join("");
const Round = ({ x, y, r, c = "#f58220", d = "#d9610f", leaf = true }: { x: number; y: number; r: number; c?: string; d?: string; leaf?: boolean }) => (
  <g transform={`translate(${x} ${y})`}><circle r={r} fill={c} /><path d={`M${-r * 0.2},${r * 0.98}A${r},${r} 0 0 0 ${r * 0.98},${-r * 0.2}A${r * 1.25},${r * 1.25} 0 0 1 ${-r * 0.2},${r * 0.98}Z`} fill={d} />{leaf && <path d={`M0,${-r}q${r * 0.2},${-r * 0.8} ${r * 1.1},${-r * 0.55}q${-r * 0.3},${r * 0.6} ${-r * 1.1},${r * 0.55}Z`} fill="#8fc65a" />}</g>
);

/** Morning to evening the sun crosses behind the peak. After dark there is a moon. */
function Day({ hour }: { hour: number }) {
  const night = hour < 5 || hour >= 19, up = Math.sin(((Math.min(Math.max(hour, 5), 19) - 5) / 14) * Math.PI), x = 236 + ((Math.min(Math.max(hour, 5), 19) - 5) / 14) * 110, y = 138 - up * 62;
  return (
    <>
      {night ? <><g fill="#cfe6c4">{[[226, 40, 2.4], [262, 72, 1.8], [296, 28, 2], [386, 66, 2.4], [372, 24, 1.8], [250, 104, 1.6], [196, 74, 1.8]].map(([a, b, r]) => <circle key={a} cx={a} cy={b} r={r} />)}</g><path d="M342,34a30,30 0 1 0 24,46a25,25 0 0 1 -24,-46Z" fill="#ffe9a8" /></> : <><path d={rays(x, y)} fill="#1d6d49" /><circle cx={x} cy={y} r="42" fill="#ffc94d" /></>}
      <path d="M120,200L190,128L222,146L262,104L300,132L322,118L400,176V200Z" fill="#0d432c" /><path d="M262,104L300,132L292,150L270,138L258,160L244,124Z" fill="#2c8159" />
      <path d="M-2000,202L120,200Q270,150 400,172V202Z" fill={night ? "#4f8a3f" : "#8fc65a"} />
      <Round x={352} y={176} r={19} /><Round x={318} y={183} r={16} /><Round x={384} y={186} r={17} />
    </>
  );
}
/** A white gabled farmhouse with vines in rows. */
const Farm = () => (
  <>
    <path d={rays(318, 128)} fill="#205f9f" />
    <path d="M60,200L214,112L246,130L290,84L330,112L352,100L400,136V200Z" fill="#0f3a68" /><path d="M290,84L330,112L318,130L300,116L288,136L272,103Z" fill="#3d7cba" />
    <path d="M196,176V146L206,130H400V176Z" fill="#6b3f2a" /><path d="M196,176V148H400V178Z" fill="#fff" />
    <path d="M282,178V138C282,130 272,130 274,120C280,118 288,116 290,106C294,96 310,96 314,106C316,116 324,118 330,120C332,130 322,130 322,138V178Z" fill="#fff" /><path d="M322,178V138C322,130 332,130 330,120C324,118 316,116 314,106C312,102 308,99 304,99C312,112 308,120 318,126C312,134 314,150 314,178Z" fill="#cfe0ef" />
    <path d="M295,178V152a7,7 0 0 1 14,0V178Z" fill="#17508a" /><g fill="#17508a"><path d="M212,156h14v14h-14zM244,156h14v14h-14zM346,156h14v14h-14zM376,156h14v14h-14z" /><circle cx="302" cy="122" r="5" /></g>
    <path d="M-2000,202L90,199Q260,166 400,176V202Z" fill="#8fc65a" /><g stroke="#5f9a35" strokeWidth="5" strokeLinecap="round" strokeDasharray="1 9"><path d="M196,196Q300,178 398,182M250,199Q320,189 398,190" fill="none" /></g>
  </>
);
/** A crate, packed. */
const Crate = () => (
  <>
    <path d={rays(310, 150)} fill="#c95610" />
    <Round x={262} y={124} r={24} c="#ffc94d" d="#eda92c" /><Round x={356} y={120} r={25} c="#d8343f" d="#b0212e" /><Round x={308} y={112} r={28} /><Round x={388} y={132} r={18} c="#8fc65a" d="#6da23d" />
    <g fill="#6d3f8f">{[[222, 124], [236, 112], [210, 112], [223, 101], [237, 128], [212, 134]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="9.5" />)}</g><path d="M224,92q4,-14 18,-14q-2,14 -18,14Z" fill="#8fc65a" />
    <path d="M196,138H400V200H196Z" fill="#8a4a1c" /><path d="M190,136H400V156H190ZM190,162H400V182H190ZM190,188H400V200H190Z" fill="#f0c27a" /><path d="M190,152H400V156H190ZM190,178H400V182H190Z" fill="#d39f52" /><path d="M204,136H222V200H204Z" fill="#e0ac60" />
    <g fill="#8a4a1c">{[146, 172, 194].map((y) => <circle key={y} cx="213" cy={y} r="2.4" />)}</g>
  </>
);
/** The flat-topped mountain, and the road to it. */
const TURNS = [[[262, 199], [275, 184], [342, 186], [347, 172]], [[347, 172], [351, 159], [285, 160], [287, 152]], [[287, 152], [290, 147], [306, 147], [306, 142]]];
/** The point on the road after part of the way, and how small things look there. */
function spot(along: number): [number, number, number] {
  const k = Math.min(2.999, Math.max(0, along) * 3), [a, b, c, d] = TURNS[Math.floor(k)], u = k % 1, at = (i: number) => (1 - u) ** 3 * a[i] + 3 * (1 - u) ** 2 * u * b[i] + 3 * (1 - u) * u * u * c[i] + u ** 3 * d[i];
  return [at(0), at(1), 1.5 - along * 0.7];
}
const Runner = ({ along }: { along: number }) => {
  const [x, y, s] = spot(along);
  return <g className="runner" style={{ transform: `translate(${x}px,${y - 2}px) scale(${s})` }} fill="none" strokeLinecap="round" strokeLinejoin="round"><g stroke="#3d0a13" strokeWidth="4.6"><path d="M0,-15L6,-9L4,0M0,-15L-5,-8L-12,-9" /></g><path d="M2,-28L0,-16" stroke="#17508a" strokeWidth="8" /><path d="M2,-27L9,-23L13,-27M2,-27L-5,-24L-7,-18" stroke="#f0c27a" strokeWidth="3.6" /><circle cx="4.500" cy="-37" r="5" fill="#f0c27a" /><path d="M-.5,-38a5,5 0 0 1 9.500,-2" stroke="#3d0a13" strokeWidth="3.4" /></g>;
};
const Road = ({ along }: { along: number | null }) => (
  <>
    <path d={rays(180, 124)} fill="#b32d3b" /><circle cx="180" cy="112" r="24" fill="#ffc94d" />
    <path d="M120,164L206,118L222,86L238,80H352L362,92L386,72L400,88V164H120Z" fill="#5d0f1c" /><path d="M222,86L238,80H352L346,92L330,88L318,106L300,90L286,112L268,92L250,110L240,94Z" fill="#8c1e2d" />
    <path d="M-2000,202L40,192Q230,128 400,140V202Z" fill="#8fc65a" /><path d="M-2000,202L60,199Q190,158 300,162T400,158V202Z" fill="#6da23d" />
    <path d="M232,200C250,182 330,184 336,170C340,160 276,160 280,151C283,145 306,146 310,141L314,141C314,148 296,148 295,153C294,160 362,158 358,174C354,188 300,186 292,200Z" fill="#ffe9a8" />
    <path d="M311,142V112" stroke="#fff" strokeWidth="3" /><path d="M312,112L334,119L312,127Z" fill="#fff" />{along != null && <Runner along={along} />}
  </>
);

export function Label({ tab, hour, along = null }: { tab: Tab; hour: number; along?: number | null }) {
  const scene: Record<Tab, ReactNode> = { today: <Day hour={hour} />, cal: <Farm />, shop: <Crate />, train: <Road along={along} /> };
  return <svg className="pic" viewBox="0 0 400 200" aria-hidden="true">{scene[tab]}</svg>;
}
