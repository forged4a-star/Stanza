/**
 * Draw a card scene with react-native-svg: the on-screen preview, the preset
 * thumbnails, and (on the phone) the PNG export.
 */
import { forwardRef, type ReactNode } from 'react';
import { Platform } from 'react-native';
import Svg, { Circle, Defs, G, Image, LinearGradient, Path, Pattern, RadialGradient, Rect, Stop, Text, TSpan } from 'react-native-svg';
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

type TextOpT = Extract<Op, { kind: 'text' }>;

/** Text runs on one row that only differ in colour or weight. */
const sameRow = (a: TextOpT, b: TextOpT) =>
  a.y === b.y && a.size === b.size && a.font === b.font && a.letterSpacing === b.letterSpacing && a.anchor === 'start' && b.anchor === 'start' && !!a.italic === !!b.italic && a.effect?.kind === b.effect?.kind && a.effect?.colour === b.effect?.colour;

/**
 * Phone: draw a row of words as one text with a span per run, so the font
 * spaces the words itself (the layout's widths there are estimates). The
 * browser measures exactly and draws each run where the layout put it.
 */
function RowOp({ ops }: { ops: TextOpT[] }) {
  const op = ops[0];
  const fx = op.effect;
  const fxc = fx ? splitAlpha(fx.colour) : null;
  const base = { x: op.x, y: op.y, fontSize: op.size, letterSpacing: op.letterSpacing * op.size };
  const spans = (mode: 'fill' | 'shadow' | 'glow') =>
    ops.map((o, k) => {
      const family = familyFor(o.font, o.weight);
      const c = splitAlpha(o.fill);
      const font = { fontFamily: family, fontWeight: family ? undefined : o.weight > 1 ? ('bold' as const) : ('normal' as const) };
      const text = (k ? ' ' : '') + o.text;
      if (mode === 'shadow') return <TSpan key={k} {...font} fill={fxc!.colour} fillOpacity={Math.min(1, fxc!.opacity * 1.2)}>{text}</TSpan>;
      if (mode === 'glow') return <TSpan key={k} {...font} fill="none" stroke={fxc!.colour} strokeOpacity={0.45} strokeWidth={o.size * 0.16} strokeLinejoin="round">{text}</TSpan>;
      return (
        <TSpan key={k} {...font} fill={c.colour} fillOpacity={c.opacity} stroke={fx?.kind === 'outline' ? fxc!.colour : undefined} strokeWidth={fx?.kind === 'outline' ? Math.max(2, o.size * 0.04) : undefined}>
          {text}
        </TSpan>
      );
    });
  return (
    <G>
      {fx?.kind === 'shadow' && <Text {...base} x={op.x + op.size * 0.04} y={op.y + op.size * 0.06}>{spans('shadow')}</Text>}
      {fx?.kind === 'glow' && <Text {...base}>{spans('glow')}</Text>}
      <Text {...base}>{spans('fill')}</Text>
    </G>
  );
}

const GROUP_ROWS = Platform.OS !== 'web';

export const SceneSvg = forwardRef<unknown, { ops: Op[]; width: number; height: number; scale: number; testID?: string }>(function SceneSvg({ ops, width, height, scale, testID }, ref) {
  const key = `s${++uid}`;
  const defs: ReactNode[] = [];
  const draw = (op: Op, i: number): ReactNode => {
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
  };
  const body: ReactNode[] = [];
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    if (GROUP_ROWS && op.kind === 'text') {
      let j = i + 1;
      while (j < ops.length && ops[j].kind === 'text' && sameRow(op, ops[j] as TextOpT)) j++;
      if (j - i > 1) {
        body.push(<RowOp key={i} ops={ops.slice(i, j) as TextOpT[]} />);
        i = j - 1;
        continue;
      }
    }
    body.push(draw(op, i));
  }
  return (
    <Svg ref={ref as never} width={width * scale} height={height * scale} viewBox={`0 0 ${width} ${height}`} testID={testID}>
      <Defs>{defs}</Defs>
      {body}
    </Svg>
  );
});
