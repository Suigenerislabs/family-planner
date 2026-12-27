// The header picture: a flat landscape in the spirit of old Cape fruit crate labels.
const rays = Array.from({ length: 13 }, (_, i) => { const a = (Math.PI / 12) * i, b = 0.055, p = (x: number) => `${300 - Math.cos(x) * 420},${150 - Math.sin(x) * 420}`; return `M300,150L${p(a - b)}L${p(a + b)}Z`; }).join("");
const Orange = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <g transform={`translate(${x} ${y})`}><circle r={r} fill="#f58220" /><path d={`M${-r * 0.2},${r * 0.98}A${r},${r} 0 0 0 ${r * 0.98},${-r * 0.2}A${r * 1.25},${r * 1.25} 0 0 1 ${-r * 0.2},${r * 0.98}Z`} fill="#d9610f" /><path d={`M0,${-r}q${r * 0.2},${-r * 0.8} ${r * 1.1},${-r * 0.55}q${-r * 0.3},${r * 0.6} ${-r * 1.1},${r * 0.55}Z`} fill="#8fc65a" /></g>
);
export function Label() {
  return (
    <svg className="pic" viewBox="0 0 400 200" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
      <path d={rays} fill="#1d6d49" /><circle cx="300" cy="150" r="46" fill="#ffc94d" />
      <path d="M120,200L190,128L222,146L262,104L300,132L322,118L400,176V200Z" fill="#0d432c" /><path d="M262,104L300,132L292,150L270,138L258,160L244,124Z" fill="#2c8159" />
      <path d="M150,200Q270,150 400,172V200Z" fill="#8fc65a" />
      <Orange x={352} y={176} r={19} /><Orange x={318} y={183} r={16} /><Orange x={384} y={186} r={17} />
    </svg>
  );
}
