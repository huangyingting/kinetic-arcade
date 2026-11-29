import type { GameMeta, Icon } from "@/games/catalog";

/** Original neon line-art for each game, drawn as SVG so it is crisp at any size. */
const GLYPHS: Record<Icon, React.ReactNode> = {
  boxing: (
    <>
      <circle cx="58" cy="45" r="16" />
      <circle cx="58" cy="45" r="7" />
      <circle cx="106" cy="34" r="11" />
      <circle cx="106" cy="34" r="20" strokeDasharray="3 5" />
      <path d="M78 58 l14 -10 m-4 14 l12 -8" />
    </>
  ),
  grid: (
    <>
      {[[44, 30], [64, 22], [96, 22], [116, 30], [40, 52], [120, 52], [56, 70], [104, 70]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i === 2 ? 8 : 6} strokeOpacity={i === 2 ? 1 : 0.45} />
      ))}
      <circle cx="96" cy="22" r="14" strokeDasharray="2 4" />
      <path d="M80 50 v-8 m0 16 v8 m-8 -12 h-8 m16 0 h8" strokeOpacity=".6" />
    </>
  ),
  laser: (
    <>
      <path d="M80 18 L22 82 M80 18 L138 82" strokeOpacity=".35" />
      <path d="M50 58 H110" strokeWidth="4" />
      <path d="M36 70 H124" strokeWidth="2" strokeOpacity=".6" />
      <path d="M62 44 H98" strokeOpacity=".5" />
      <circle cx="50" cy="58" r="3" /><circle cx="110" cy="58" r="3" />
    </>
  ),
  squat: (
    <>
      <circle cx="80" cy="20" r="6" />
      <path d="M80 26 L84 46 L68 56 L78 74 M84 46 L98 58 L90 74 M80 32 L106 36" />
      <path d="M40 46 H122" strokeDasharray="6 5" strokeOpacity=".6" />
      <path d="M130 30 v30 m-5 -6 l5 6 l5 -6" strokeOpacity=".8" />
    </>
  ),
  lotus: (
    <>
      <circle cx="80" cy="46" r="30" strokeOpacity=".35" />
      <circle cx="80" cy="46" r="20" strokeOpacity=".6" />
      <circle cx="80" cy="24" r="5" />
      <path d="M80 30 V58 M80 36 L64 22 M80 36 L96 22 M80 58 L72 76 M80 58 L94 64 L80 66" />
    </>
  ),
  bolt: (
    <>
      <path d="M88 14 L62 50 H80 L72 78 L100 40 H82 Z" />
      <path d="M30 70 h14 M116 26 h14 M122 70 h10 M28 30 h10" strokeOpacity=".5" />
      <circle cx="80" cy="46" r="34" strokeDasharray="2 6" strokeOpacity=".4" />
    </>
  ),
};

export function GameArt({ g, className = "" }: { g: Pick<GameMeta, "id" | "icon" | "accent">; className?: string }) {
  const [a, b] = g.accent, id = `ga-${g.id}`;
  return (
    <svg viewBox="0 0 160 90" className={className} role="img" aria-hidden preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={a} stopOpacity=".28" />
          <stop offset="1" stopColor={b} stopOpacity=".06" />
        </linearGradient>
        <linearGradient id={`${id}-st`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
        <filter id={`${id}-glow`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.2" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <pattern id={`${id}-grid`} width="10" height="10" patternUnits="userSpaceOnUse">
          <path d="M10 0 H0 V10" fill="none" stroke="white" strokeOpacity=".05" strokeWidth=".5" />
        </pattern>
      </defs>
      <rect width="160" height="90" fill="#070914" />
      <rect width="160" height="90" fill={`url(#${id}-bg)`} />
      <rect width="160" height="90" fill={`url(#${id}-grid)`} />
      <g fill="none" stroke={`url(#${id}-st)`} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" filter={`url(#${id}-glow)`}>
        {GLYPHS[g.icon]}
      </g>
    </svg>
  );
}

export function IntensityBars({ level, color = "var(--color-lime)" }: { level: number; color?: string }) {
  return (
    <span className="inline-flex items-end gap-0.5" aria-label={`Intensity ${level} of 3`}>
      {[1, 2, 3].map((i) => (
        <span key={i} className="w-1 rounded-sm" style={{ height: 4 + i * 3, background: i <= level ? color : "rgb(255 255 255 / .15)" }} />
      ))}
    </span>
  );
}
