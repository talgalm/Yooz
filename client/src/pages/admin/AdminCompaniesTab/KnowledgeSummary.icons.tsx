const WIDTH = 300;
const HEIGHT = 198;
const CX = 150;
const CY = 170;
const R = 120;
const STROKE = 22;
const STRONG_FROM = 80;
const ZONES = { weak: '#f7dede', ok: '#fde9cf', strong: '#d9f0e1' };
const TRACK = '#efedf7';

export interface GaugeMarker {
  value: number;
  label: string;
}

export function ScoreGauge({ value, color, rtl, zonesFrom, marker }: { value: number | null; color: string; rtl: boolean; zonesFrom?: number; marker?: GaugeMarker }) {
  const point = (v: number, radius = R) => {
    const angle = Math.PI * (rtl ? v / 100 : 1 - v / 100);
    return [CX + radius * Math.cos(angle), CY - radius * Math.sin(angle)];
  };
  const arc = (from: number, to: number) => {
    const [x1, y1] = point(from);
    const [x2, y2] = point(to);
    return `M ${x1} ${y1} A ${R} ${R} 0 0 ${rtl ? 0 : 1} ${x2} ${y2}`;
  };
  const zones = zonesFrom === undefined
    ? [{ from: 0, to: 100, color: TRACK }]
    : [
        { from: 0, to: zonesFrom, color: ZONES.weak },
        { from: zonesFrom, to: Math.max(zonesFrom, STRONG_FROM), color: ZONES.ok },
        { from: Math.max(zonesFrom, STRONG_FROM), to: 100, color: ZONES.strong },
      ].filter((zone) => zone.to > zone.from);
  const [tickX1, tickY1] = point(marker?.value ?? 0, R - STROKE / 2 - 6);
  const [tickX2, tickY2] = point(marker?.value ?? 0, R + STROKE / 2 + 6);
  const [labelX, labelY] = point(marker?.value ?? 0, R + STROKE / 2 + 20);
  const [knobX, knobY] = point(value ?? 0);
  return (
    <svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} style={{ display: 'block', width: '100%', height: 'auto' }} aria-hidden fontFamily="inherit">
      {zones.map((zone) => <path key={zone.from} d={arc(zone.from, zone.to)} fill="none" stroke={zone.color} strokeWidth={STROKE} />)}
      {value !== null && value > 0 && <path d={arc(0, value)} fill="none" stroke={color} strokeWidth={STROKE} strokeLinecap="round" />}
      {marker && <line x1={tickX1} y1={tickY1} x2={tickX2} y2={tickY2} stroke="#1d1a2e" strokeWidth={2.5} strokeLinecap="round" />}
      {marker && <text x={labelX} y={labelY} textAnchor="middle" fontSize={12} fontWeight={600} fill="#5f5c75">{marker.label}</text>}
      {value !== null && <circle cx={knobX} cy={knobY} r={13} fill="#fff" stroke={color} strokeWidth={5} />}
      <text x={point(0)[0]} y={HEIGHT - 6} textAnchor="middle" fontSize={12} fill="#8a86a0">0</text>
      <text x={point(100)[0]} y={HEIGHT - 6} textAnchor="middle" fontSize={12} fill="#8a86a0">100</text>
    </svg>
  );
}
