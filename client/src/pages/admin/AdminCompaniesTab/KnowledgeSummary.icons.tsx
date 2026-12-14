const WIDTH = 300;
const HEIGHT = 198;
const CX = 150;
const CY = 170;
const R = 120;
const STROKE = 22;
const STRONG_FROM = 80;
const ZONES = { weak: '#f7dede', ok: '#fde9cf', strong: '#d9f0e1' };

export function ScoreGauge({ value, passMark, color, rtl }: { value: number; passMark: number; color: string; rtl: boolean }) {
  const point = (v: number, radius = R) => {
    const angle = Math.PI * (rtl ? v / 100 : 1 - v / 100);
    return [CX + radius * Math.cos(angle), CY - radius * Math.sin(angle)];
  };
  const arc = (from: number, to: number) => {
    const [x1, y1] = point(from);
    const [x2, y2] = point(to);
    return `M ${x1} ${y1} A ${R} ${R} 0 0 ${rtl ? 0 : 1} ${x2} ${y2}`;
  };
  const strongFrom = Math.max(passMark, STRONG_FROM);
  const zones = [
    { from: 0, to: passMark, color: ZONES.weak },
    { from: passMark, to: strongFrom, color: ZONES.ok },
    { from: strongFrom, to: 100, color: ZONES.strong },
  ].filter((zone) => zone.to > zone.from);
  const [tickX1, tickY1] = point(passMark, R - STROKE / 2 - 6);
  const [tickX2, tickY2] = point(passMark, R + STROKE / 2 + 6);
  const [labelX, labelY] = point(passMark, R + STROKE / 2 + 20);
  const [knobX, knobY] = point(value);
  return (
    <svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden fontFamily="inherit">
      {zones.map((zone) => <path key={zone.from} d={arc(zone.from, zone.to)} fill="none" stroke={zone.color} strokeWidth={STROKE} />)}
      {value > 0 && <path d={arc(0, value)} fill="none" stroke={color} strokeWidth={STROKE} strokeLinecap="round" />}
      <line x1={tickX1} y1={tickY1} x2={tickX2} y2={tickY2} stroke="#1d1a2e" strokeWidth={2.5} strokeLinecap="round" />
      <text x={labelX} y={labelY} textAnchor="middle" fontSize={12} fontWeight={600} fill="#5f5c75">{passMark}</text>
      <circle cx={knobX} cy={knobY} r={13} fill="#fff" stroke={color} strokeWidth={5} />
      <text x={point(0)[0]} y={HEIGHT - 6} textAnchor="middle" fontSize={12} fill="#8a86a0">0</text>
      <text x={point(100)[0]} y={HEIGHT - 6} textAnchor="middle" fontSize={12} fill="#8a86a0">100</text>
    </svg>
  );
}
