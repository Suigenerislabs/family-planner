// The header pictures. Each tab is its own fruit crate label: one strong field, flat shapes, light from the upper left.
import type { ReactNode } from "react";
import type { Level } from "@/lib/energy";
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
/** A three-legged pot on the coals. */
const Pot = () => (
  <>
    <path d={rays(306, 118)} fill="#b32d3b" />
    <path d="M40,200L130,140L176,156L226,110L262,136L330,120L400,150V200Z" fill="#5d0f1c" />
    <g fill="none" stroke="#f6d9b8" strokeWidth="6" strokeLinecap="round"><path d="M270,62q-12,-14 0,-26t0,-26M304,54q-12,-14 0,-26t0,-24M338,62q-12,-14 0,-26t0,-26" /></g>
    <path d="M252,104a52,34 0 0 1 104,0" fill="none" stroke="#17191c" strokeWidth="6" />
    <path d="M344,96L384,40" stroke="#c98a45" strokeWidth="8" strokeLinecap="round" /><ellipse cx="387" cy="35" rx="9" ry="13" transform="rotate(36 387 35)" fill="#c98a45" />
    <path d="M238,184L250,150H268L254,184ZM370,184L358,150H340L354,184ZM297,190V160H311V190Z" fill="#17191c" />
    <path d="M236,104H372C376,146 350,176 304,176C258,176 232,146 236,104Z" fill="#24272c" /><path d="M250,112C250,142 264,160 284,168C258,166 238,140 240,112Z" fill="#4a4f57" /><rect x="228" y="92" width="152" height="16" rx="8" fill="#33373d" />
    <path d="M-2000,202L40,196Q230,182 400,188V202Z" fill="#7d1522" />
    <g fill="#f58220"><path d="M262,196q-10,-16 6,-28q0,12 10,14q8,6 0,14ZM330,196q-8,-14 8,-26q-2,12 8,14q8,6 0,12Z" /></g><g fill="#ffc94d"><path d="M290,198q-8,-14 8,-22q-2,10 8,12q6,4 0,10ZM318,198q-4,-8 6,-14q0,6 6,8q2,4 0,6Z" /></g>
  </>
);

/** An enamel mug, as full as its owner feels, beside a notebook. */
const Mug = ({ level }: { level: Level }) => {
  const y = { low: 150, half: 124, full: 96 }[level];
  return (
    <>
      <path d={rays(300, 124)} fill="#6b3a80" />
      <path d="M-2000,202L20,198Q220,180 400,186V202Z" fill="#c98a45" /><path d="M-2000,206L20,202Q220,185 400,191V206Z" fill="#a86c2e" />
      <path d="M176,190L196,150L268,158L252,196Z" fill="#fdf3d8" /><path d="M186,190L205,152" stroke="#d8343f" strokeWidth="3" /><path d="M214,164l42,5M210,173l40,5M206,182l30,4" stroke="#b9a98a" strokeWidth="3" strokeLinecap="round" /><path d="M226,196L282,150" stroke="#ffc94d" strokeWidth="7" strokeLinecap="round" />
      <path d="M364,100h12a20,20 0 0 1 20,20v14a24,24 0 0 1 -26,24" fill="none" stroke="#fff" strokeWidth="10" strokeLinecap="round" />
      <path d="M282,78H372V172Q372,186 358,186H296Q282,186 282,172Z" fill="#fff" /><path d="M352,82H372V172Q372,186 358,186H338Q352,184 352,170Z" fill="#dccbe6" />
      <path d={`M291,${y}H363V168Q363,177 354,177H300Q291,177 291,168Z`} fill="#6b3f2a" /><path d={`M291,${y}H363V${y + 7}H291Z`} fill="#a86c2e" />
      <path d="M278,76H376V84H278Z" fill="#17191c" />
      {level !== "low" && <g fill="none" stroke="#e6d3f0" strokeWidth="6" strokeLinecap="round"><path d="M310,62q-10,-12 0,-22t0,-20" />{level === "full" && <path d="M342,62q-10,-12 0,-22t0,-20" />}</g>}
    </>
  );
};

export function Label({ tab, hour, level = "half" }: { tab: Tab; hour: number; level?: Level }) {
  const scene: Record<Tab, ReactNode> = { today: <Day hour={hour} />, mine: <Mug level={level} />, cal: <Farm />, meals: <Pot />, shop: <Crate /> };
  return <svg className="pic" viewBox="0 0 400 200" aria-hidden="true">{scene[tab]}</svg>;
}
