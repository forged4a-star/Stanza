/**
 * Draw a card scene with react-native-svg: the on-screen preview, the preset
 * thumbnails, and (on the phone) the PNG export.
 */
import { forwardRef, type ReactNode } from 'react';
import Svg, { Circle, Defs, G, Image, LinearGradient, Path, Pattern, RadialGradient, Rect, Stop, Text } from 'react-native-svg';
import type { Op } from '../../core/cards/scene';
import { familyFor, gradientLine, splitAlpha } from './fonts';

let uid = 0;

function patternTile(op: Extract<Op, { kind: 'pattern' }>, id: string): ReactNode {
  const { colour, opacity } = splitAlpha(op.colour);
  const s = Math.max(6, 36 * op.scale);
  const common = { fill: colour, opacity };
  let body: ReactNode;
  switch (op.pattern) {
    case 'dots':
      body = <Circle cx={s / 2} cy={s / 2} r={Math.max(0.8, s * 0.12)} {...common} />;
      break;
    case 'grid':
      body = <Path d={`M${s} 0V${s}M0 ${s}H${s}`} stroke={colour} strokeOpacity={opacity} strokeWidth={1.5} fill="none" />;
      break;
    case 'stripes':
      body = <Path d={`M0 ${s - 1}H${s}`} stroke={colour} strokeOpacity={opacity} strokeWidth={2} fill="none" />;
      break;
    case 'checker':
      body = (
        <>
          <Rect x={0} y={0} width={s / 2} height={s / 2} {...common} />
          <Rect x={s / 2} y={s / 2} width={s / 2} height={s / 2} {...common} />
        </>
      );
      break;
    case 'waves':
      body = <Path d={`M0 ${s / 2}Q${s / 4} ${s * 0.2} ${s / 2} ${s / 2}T${s} ${s / 2}`} stroke={colour} strokeOpacity={opacity} strokeWidth={2} fill="none" />;
      break;
  }
  return (
    <Pattern id={id} patternUnits="userSpaceOnUse" width={s} height={s}>
      {body}
    </Pattern>
  );
}

function TextOp({ op }: { op: Extract<Op, { kind: 'text' }> }) {
  const family = familyFor(op.font, op.weight);
  const base = {
    x: op.x,
    y: op.y,
    fontSize: op.size,
    fontFamily: family,
    fontWeight: family ? undefined : op.weight > 1 ? ('bold' as const) : ('normal' as const),
    letterSpacing: op.letterSpacing * op.size,
    textAnchor: op.anchor,
  };
  const { colour, opacity } = splitAlpha(op.fill);
  const fx = op.effect;
  const fxc = fx ? splitAlpha(fx.colour) : null;
  return (
    <G>
      {fx?.kind === 'shadow' && <Text {...base} x={op.x + op.size * 0.04} y={op.y + op.size * 0.06} fill={fxc!.colour} fillOpacity={Math.min(1, fxc!.opacity * 1.2)}>{op.text}</Text>}
      {fx?.kind === 'glow' && <Text {...base} fill="none" stroke={fxc!.colour} strokeOpacity={0.45} strokeWidth={op.size * 0.16} strokeLinejoin="round">{op.text}</Text>}
      <Text {...base} fill={colour} fillOpacity={opacity} stroke={fx?.kind === 'outline' ? fxc!.colour : undefined} strokeWidth={fx?.kind === 'outline' ? Math.max(2, op.size * 0.04) : undefined}>
        {op.text}
      </Text>
    </G>
  );
}

export const SceneSvg = forwardRef<unknown, { ops: Op[]; width: number; height: number; scale: number; testID?: string }>(function SceneSvg({ ops, width, height, scale, testID }, ref) {
  const key = `s${++uid}`;
  const defs: ReactNode[] = [];
  const body: ReactNode[] = ops.map((op, i) => {
    const id = `${key}-${i}`;
    switch (op.kind) {
      case 'rect': {
        const f = splitAlpha(op.fill);
        return <Rect key={i} x={op.x} y={op.y} width={op.w} height={op.h} rx={op.rx} fill={f.colour} fillOpacity={f.opacity * (op.opacity ?? 1)} stroke={op.stroke} strokeWidth={op.strokeWidth} />;
      }
      case 'linear': {
        const g = gradientLine(op.angle, op.w, op.h);
        defs.push(
          <LinearGradient key={id} id={id} gradientUnits="userSpaceOnUse" x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2}>
            {op.stops.map((s, k) => (
              <Stop key={k} offset={op.stops.length === 1 ? 0 : k / (op.stops.length - 1)} stopColor={splitAlpha(s).colour} stopOpacity={splitAlpha(s).opacity} />
            ))}
          </LinearGradient>
        );
        return <Rect key={i} x={op.x} y={op.y} width={op.w} height={op.h} fill={`url(#${id})`} />;
      }
      case 'radial':
        defs.push(
          <RadialGradient key={id} id={id} gradientUnits="userSpaceOnUse" cx={op.cx} cy={op.cy} r={op.r} fx={op.cx} fy={op.cy}>
            {op.stops.map((s, k) => (
              <Stop key={k} offset={op.stops.length === 1 ? 0 : k / (op.stops.length - 1)} stopColor={splitAlpha(s).colour} stopOpacity={splitAlpha(s).opacity} />
            ))}
          </RadialGradient>
        );
        return <Rect key={i} x={0} y={0} width={width} height={height} fill={`url(#${id})`} opacity={op.opacity ?? 1} />;
      case 'pattern':
        defs.push(<G key={id}>{patternTile(op, id)}</G>);
        return <Rect key={i} x={op.x} y={op.y} width={op.w} height={op.h} fill={`url(#${id})`} />;
      case 'image':
        return <Image key={i} href={{ uri: op.uri }} x={op.x} y={op.y} width={op.w} height={op.h} preserveAspectRatio="xMidYMid slice" />;
      case 'path':
        return <Path key={i} d={op.d} stroke={op.stroke} strokeWidth={op.strokeWidth} fill={op.fill ?? 'none'} opacity={op.opacity} strokeLinecap="round" />;
      case 'text':
        return <TextOp key={i} op={op} />;
    }
  });
  return (
    <Svg ref={ref as never} width={width * scale} height={height * scale} viewBox={`0 0 ${width} ${height}`} testID={testID}>
      <Defs>{defs}</Defs>
      {body}
    </Svg>
  );
});
