/**
 * Una cosa viva por pantalla. Cada figura dibuja un dato real de la persona
 * (sus días, su avance, su tiempo) o acompaña la práctica; ninguna es adorno
 * suelto. Trazos planos de marca, lienzo común de 226.
 *
 * Son decorativas para el lector de pantalla: el dato también va en texto.
 */
import { useEffect, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { useDecorStarColor } from '@/components/auth/AccessFrame';
import { PolarisLogo } from '@/components/PolarisLogo';
import { palette } from '@/constants/theme';
import { LIGHT_BACKDROPS } from '@/constants/themeColors';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { escalaEstrella, type Estrella } from '@/lib/estrellaLogic';

const L = 226;
const C = L / 2;

// El trazo que LLEVA dato: amarillo sobre Tinta, negro sobre blanco. Amarillo
// sobre blanco no se lee y el gris de la estrella decorativa se confunde con
// lo que falta por encender.
const TRAZO_VAR = '--c-viva';
function useTrazo() {
  if (Platform.OS !== 'web') return palette.gold;
  if (typeof document !== 'undefined' && !document.getElementById('polaris-viva')) {
    const style = document.createElement('style');
    style.id = 'polaris-viva';
    style.textContent = `:root{${TRAZO_VAR}:${palette.gold}}${LIGHT_BACKDROPS.map((b) => `[data-theme="${b}"]`).join(',')}{${TRAZO_VAR}:${palette.ink}}`;
    document.head.appendChild(style);
  }
  return `var(${TRAZO_VAR})`;
}

export function useLado(max?: number) {
  const { isDesktop } = useBreakpoint();
  const lado = isDesktop ? 400 : 200;
  return max ? Math.min(max, lado) : lado;
}

const pol = (r: number, a: number, cx = C, cy = C): [number, number] => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
const f = (n: number) => n.toFixed(1);
const limita = (n: number) => Math.min(1, Math.max(0, n));

/** Arco desde las 12, `p` de 0 a 1. */
function arco(r: number, p: number, cx = C, cy = C) {
  const [x0, y0] = pol(r, 0, cx, cy);
  const [x1, y1] = pol(r, Math.PI * 2 * Math.min(0.9999, p), cx, cy);
  return `M${f(x0)} ${f(y0)}A${r} ${r} 0 ${p > 0.5 ? 1 : 0} 1 ${f(x1)} ${f(y1)}`;
}

function Lienzo({ lado, children }: { lado?: number; children: ReactNode }) {
  const propio = useLado();
  const w = lado ?? propio;
  return (
    <View style={[s.lienzo, { width: w, height: w }]} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Svg width={w} height={w} viewBox={`0 0 ${L} ${L}`}>{children}</Svg>
    </View>
  );
}

// ─── Tu estrella ─────────────────────────────────────────────────────────────

/** 90 rayos y la estrella en medio, que crece con cada día encendido. */
export function EstrellaDias({
  estrella, sel, onSel, lado: ladoProp,
}: {
  estrella: Estrella;
  /** Día elegido (posición). Con `onSel` los rayos se pueden tocar. */
  sel?: number;
  onSel?: (i: number) => void;
  lado?: number;
}) {
  const propio = useLado();
  const lado = ladoProp ?? propio;
  const trazo = useTrazo();
  const decor = useDecorStarColor();
  const reduced = useReducedMotion();
  const meta = escalaEstrella(estrella);
  const k = useSharedValue(meta);
  useEffect(() => {
    k.value = reduced ? meta : withTiming(meta, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [k, meta, reduced]);
  const crece = useAnimatedStyle(() => ({ transform: [{ scale: k.value }] }));

  const rayos = (estados: (i: number) => boolean) => estrella.dias
    .map((_, i) => {
      if (!estados(i)) return '';
      const a = (i * Math.PI) / 45;
      const [x0, y0] = pol(97, a);
      const [x1, y1] = pol(110, a);
      return `M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}`;
    })
    .join('');
  const encendido = (i: number) => estrella.dias[i].estado === 'encendido';
  const marca = sel ?? estrella.hoy;
  const [mx0, my0] = pol(92, (marca * Math.PI) / 45);
  const [mx1, my1] = pol(113, (marca * Math.PI) / 45);

  const tocar = (x: number, y: number) => {
    const cx = (x / lado) * L - C;
    const cy = (y / lado) * L - C;
    if (Math.hypot(cx, cy) < 62) return;
    const a = (Math.atan2(cx, -cy) + Math.PI * 2) % (Math.PI * 2);
    onSel?.(Math.min(estrella.hoy, Math.round(a / (Math.PI / 45)) % 90));
  };

  const dibujo = (
    <>
      <Svg width={lado} height={lado} viewBox={`0 0 ${L} ${L}`}>
        <Path d={rayos((i) => !encendido(i))} stroke={palette.lineHard} strokeWidth={2.2} />
        <Path d={rayos(encendido)} stroke={trazo} strokeWidth={2.6} />
        <Path d={`M${f(mx0)} ${f(my0)}L${f(mx1)} ${f(my1)}`} stroke={palette.ivory} strokeWidth={3.4} />
      </Svg>
      <View style={s.centro} pointerEvents="none">
        <Animated.View style={crece}>
          <PolarisLogo size={Math.round(lado * 0.79)} color={decor} />
        </Animated.View>
      </View>
    </>
  );
  const caja = [s.lienzo, { width: lado, height: lado }];
  if (!onSel) {
    return <View style={caja} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{dibujo}</View>;
  }
  // Un solo blanco grande: 90 botones de 4 px no se pueden tocar. Con teclado
  // y lector de pantalla se usan las flechas de día que van debajo.
  return (
    <Pressable
      onPress={(e) => {
        const n = e.nativeEvent as unknown as { offsetX?: number; offsetY?: number; locationX: number; locationY: number };
        tocar(n.locationX ?? n.offsetX ?? 0, n.locationY ?? n.offsetY ?? 0);
      }}
      focusable={false}
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={caja}>
      <View pointerEvents="none">{dibujo}</View>
    </Pressable>
  );
}

/** Estrella sola a un tamaño de 0 a 1 (check-in: crece con lo que respondes). */
export function EstrellaValor({ valor, lado, color }: { valor: number; lado: number; color: string }) {
  const reduced = useReducedMotion();
  const meta = 0.3 + 0.7 * limita(valor);
  const k = useSharedValue(meta);
  useEffect(() => {
    k.value = reduced ? meta : withTiming(meta, { duration: 260, easing: Easing.out(Easing.cubic) });
  }, [k, meta, reduced]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: k.value }] }));
  return (
    <Animated.View style={st} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <PolarisLogo size={lado} color={color} />
    </Animated.View>
  );
}

/** La estrella respira: abre 4 segundos, cierra 6. */
export function EstrellaRespira() {
  const lado = useLado();
  const decor = useDecorStarColor();
  const reduced = useReducedMotion();
  const k = useSharedValue(0.6);
  useEffect(() => {
    if (reduced) { k.value = 0.8; return; }
    k.value = withRepeat(withSequence(
      withTiming(1, { duration: 4000, easing: Easing.inOut(Easing.sin) }),
      withTiming(0.5, { duration: 6000, easing: Easing.inOut(Easing.sin) }),
    ), -1);
    return () => cancelAnimation(k);
  }, [k, reduced]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: k.value }] }));
  return (
    <View style={[s.lienzo, s.medio, { width: lado, height: lado }]} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Animated.View style={st}><PolarisLogo size={lado} color={decor} /></Animated.View>
    </View>
  );
}

// ─── Prácticas ───────────────────────────────────────────────────────────────

/** Meditación: el sol baja con el tiempo que pasa (`p` de 0 a 1). */
export function SolQueBaja({ p, lado }: { p: number; lado?: number }) {
  const trazo = useTrazo();
  return (
    <Lienzo lado={lado}>
      <Circle cx={C} cy={108 + 170 * limita(p)} r={78} fill={trazo} />
      {/* El suelo tapa el sol: mismo color del fondo. */}
      <Path d="M0 197H226V400H0Z" fill={palette.black} />
      <Path d="M0 196H226" stroke={palette.lineHard} strokeWidth={2} />
    </Lienzo>
  );
}

/** Sonidos: tres ondas; `amp` de 0 a 1 es el volumen. */
export function Ondas({ amp = 0.7, lado }: { amp?: number; lado?: number }) {
  const trazo = useTrazo();
  const onda = (a: number, fase: number) => Array.from({ length: 57 }, (_, i) => {
    const x = i * 4;
    return `${i ? 'L' : 'M'}${x} ${f(C + a * limita(amp) * Math.sin(x / 22 + fase))}`;
  }).join('');
  return (
    <Lienzo lado={lado}>
      <Path d={onda(14, 1.4)} stroke={palette.lineHard} strokeWidth={3} fill="none" />
      <Path d={onda(28, 0.7)} stroke={palette.smoke} strokeWidth={3} fill="none" />
      <Path d={onda(52, 0)} stroke={trazo} strokeWidth={4} fill="none" />
    </Lienzo>
  );
}

/** Sueño: la luna se llena con cómo dormiste (0 a 10, tu check-in). Sin dato, luna fina. */
export function Luna({ sueno }: { sueno: number | null }) {
  const trazo = useTrazo();
  const corre = 24 + limita((sueno ?? 0) / 10) * 140;
  return (
    <Lienzo>
      <Circle cx={C} cy={C} r={84} fill={trazo} />
      <Circle cx={C + corre} cy={C - corre / 3} r={80} fill={palette.black} />
    </Lienzo>
  );
}

/** Movimiento: un camino. `p` es cuánto llevas. */
export function Camino({ p = 0, lado }: { p?: number; lado?: number }) {
  const trazo = useTrazo();
  const d = 'M30 212C230 200 210 158 110 146S-10 96 100 82 230 62 190 22';
  return (
    <Lienzo lado={lado}>
      <Path d={d} stroke={palette.line} strokeWidth={12} strokeLinecap="round" fill="none" />
      <Path d={d} stroke={trazo} strokeWidth={12} strokeLinecap="round" fill="none" strokeDasharray="620" strokeDashoffset={620 * (1 - Math.max(0.04, limita(p)))} />
    </Lienzo>
  );
}

/** Grito: la voz sale en ondas. `fuerza` de 0 a 3 = cuántas van encendidas. */
export function OndasVoz({ fuerza, lado }: { fuerza: number; lado?: number }) {
  const trazo = useTrazo();
  return (
    <Lienzo lado={lado}>
      {[48, 76, 104].map((r, i) => (
        <Circle key={r} cx={C} cy={C} r={r} fill="none" stroke={i < fuerza ? trazo : palette.lineHard} strokeWidth={i < fuerza ? 5 : 2} />
      ))}
      <Circle cx={C} cy={C} r={22} fill={trazo} />
    </Lienzo>
  );
}

/** Tapping: dónde tocar ahora. Mismo orden que TAPPING_POINTS (app/bienestar/tapping). */
const PUNTOS: [number, number][] = [
  [202, 146], // karate: borde de la mano
  [98, 62], [64, 76], [90, 92], [113, 106], [113, 132], // ceja, lado y debajo del ojo, nariz, barbilla
  [86, 182], [40, 214], [113, 14], // clavícula, axila, coronilla
];
export function CaraPuntos({ activo, lado }: { activo: number; lado?: number }) {
  const trazo = useTrazo();
  return (
    <Lienzo lado={lado}>
      <Path d="M113 14C70 14 52 46 52 82C52 122 80 150 113 150S174 122 174 82C174 46 156 14 113 14Z" fill="none" stroke={palette.lineHard} strokeWidth={2.5} />
      <Path d="M28 226C32 186 70 172 92 164M198 226C194 186 156 172 134 164" fill="none" stroke={palette.lineHard} strokeWidth={2.5} />
      <Path d="M202 168V126Q202 116 211 116T220 126V168" fill="none" stroke={palette.lineHard} strokeWidth={2.5} />
      {PUNTOS.map(([x, y], i) => (
        <Circle key={i} cx={x} cy={y} r={i === activo ? 11 : 4} fill={i === activo ? trazo : palette.smoke} />
      ))}
    </Lienzo>
  );
}

/** Tu calma: cuatro anillos que se cierran con lo que marcas. */
export function AnillosCalma({ n, total }: { n: number; total: number }) {
  const trazo = useTrazo();
  const p = limita(n / Math.max(1, total));
  return (
    <Lienzo>
      {[0, 1, 2, 3].map((i) => (
        <G key={i}>
          <Circle cx={C} cy={C} r={100 - 24 * i} fill="none" stroke={palette.line} strokeWidth={6} />
          {p > 0 && <Path d={arco(100 - 24 * i, limita(p * (1 + i * 0.5)))} fill="none" stroke={trazo} strokeWidth={6} strokeLinecap="round" />}
        </G>
      ))}
    </Lienzo>
  );
}

/** Tu reloj: recuperación, sueño y pasos, de afuera hacia adentro. `null` = sin dato. */
export function ArcosReloj({ valores }: { valores: (number | null)[] }) {
  const trazo = useTrazo();
  const color = [trazo, palette.ivory, palette.smoke];
  return (
    <Lienzo>
      {valores.slice(0, 3).map((v, i) => {
        const r = 100 - 22 * i;
        return (
          <G key={i}>
            <Circle cx={C} cy={C} r={r} fill="none" stroke={palette.line} strokeWidth={12} />
            {v !== null && v > 0 && <Path d={arco(r, limita(v))} fill="none" stroke={color[i]} strokeWidth={12} strokeLinecap="round" />}
          </G>
        );
      })}
    </Lienzo>
  );
}

/** Hábitos: un rayo por hábito; se enciende al hacerlo. */
export function SolHabitos({ hechos, total }: { hechos: number; total: number }) {
  const trazo = useTrazo();
  const n = Math.max(total, 8);
  return (
    <Lienzo>
      <Circle cx={C} cy={C} r={34} fill={hechos > 0 ? trazo : palette.lineHard} />
      {Array.from({ length: n }, (_, i) => {
        const a = (i * Math.PI * 2) / n;
        const [x0, y0] = pol(56, a);
        const [x1, y1] = pol(94, a);
        return <Path key={i} d={`M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}`} stroke={i < hechos ? trazo : palette.line} strokeWidth={10} strokeLinecap="round" />;
      })}
    </Lienzo>
  );
}

/** Un anillo que se llena (ayuno, avance de una lección…). */
export function Anillo({ p, lado, grosor = 14 }: { p: number; lado?: number; grosor?: number }) {
  const trazo = useTrazo();
  return (
    <Lienzo lado={lado}>
      <Circle cx={C} cy={C} r={96} fill="none" stroke={palette.line} strokeWidth={grosor} />
      {p > 0 && <Path d={arco(96, limita(p))} fill="none" stroke={trazo} strokeWidth={grosor} strokeLinecap="round" />}
    </Lienzo>
  );
}

/** Nutrición: el plato. Servido cuando ya hay perfil o plan. */
export function Plato({ servido }: { servido: boolean }) {
  const trazo = useTrazo();
  return (
    <Lienzo>
      <Circle cx={C} cy={C} r={102} fill="none" stroke={palette.lineHard} strokeWidth={3} />
      {servido ? (
        <>
          <Path d="M110 37A76 76 0 0 0 110 189Z" fill={trazo} />
          <Path d="M116 37A76 76 0 0 1 192 110H116Z" fill={palette.ivory} />
          <Path d="M192 116A76 76 0 0 1 116 189V116Z" fill={palette.smoke} />
        </>
      ) : (
        <Circle cx={C} cy={C} r={76} fill="none" stroke={palette.line} strokeWidth={3} />
      )}
    </Lienzo>
  );
}

/** Medidas: la línea de tu peso, del más antiguo al más nuevo. */
export function LineaMedidas({ valores }: { valores: number[] }) {
  const trazo = useTrazo();
  const v = valores.slice(-12);
  const min = Math.min(...v);
  const alto = Math.max(...v) - min || 1;
  const pts = v.map((n, i): [number, number] => [v.length === 1 ? C : 12 + (i * 202) / (v.length - 1), 170 - ((n - min) / alto) * 110]);
  const ultimo = pts[pts.length - 1];
  return (
    <Lienzo>
      <Path d="M8 196H218" stroke={palette.lineHard} strokeWidth={2} />
      {pts.length > 1 && <Path d={pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f(x)} ${f(y)}`).join('')} fill="none" stroke={trazo} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />}
      {ultimo && <Circle cx={ultimo[0]} cy={ultimo[1]} r={10} fill={trazo} />}
    </Lienzo>
  );
}

/** Suplementos: una cápsula por lo que tomas (hasta seis). */
export function Capsulas({ n }: { n: number }) {
  const trazo = useTrazo();
  return (
    <Lienzo>
      {Array.from({ length: 6 }, (_, i) => {
        const x = 24 + (i % 3) * 64;
        const y = i < 3 ? 8 : 122;
        const llena = i < n;
        return (
          <G key={i}>
            <Path d={`M${x} ${y + 48}V${y + 25}A25 25 0 0 1 ${x + 50} ${y + 25}V${y + 48}Z`} fill={llena ? trazo : palette.line} />
            <Path d={`M${x} ${y + 52}V${y + 73}A25 25 0 0 0 ${x + 50} ${y + 73}V${y + 52}Z`} fill={llena ? palette.ivory : palette.line} />
          </G>
        );
      })}
    </Lienzo>
  );
}

/** Tu salud: un rango normal y dónde cae un resultado. */
export function Rango() {
  const trazo = useTrazo();
  return (
    <Lienzo>
      <Path d="M14 113H212" stroke={palette.line} strokeWidth={18} strokeLinecap="round" />
      <Path d="M74 113H152" stroke={trazo} strokeWidth={18} />
      <Path d="M126 78V148" stroke={palette.ivory} strokeWidth={5} strokeLinecap="round" />
    </Lienzo>
  );
}

/** Diario: los renglones se llenan con lo que escribes. */
export function Renglones({ palabras }: { palabras: number }) {
  const trazo = useTrazo();
  const largos = [190, 168, 196, 120, 180, 92];
  return (
    <Lienzo>
      {largos.map((w, i) => {
        const lleno = limita(palabras / 10 - i);
        const y = 34 + i * 32;
        return (
          <G key={i}>
            <Path d={`M14 ${y}H${14 + w}`} stroke={palette.line} strokeWidth={9} strokeLinecap="round" />
            {lleno > 0 && <Path d={`M14 ${y}H${f(14 + w * lleno)}`} stroke={trazo} strokeWidth={9} strokeLinecap="round" />}
          </G>
        );
      })}
    </Lienzo>
  );
}

/** Programa y mentoría: un anillo por tramo; se cierra al terminarlo. */
export function Anillos({ partes }: { partes: number[] }) {
  const trazo = useTrazo();
  const paso = Math.min(12, 92 / Math.max(1, partes.length));
  return (
    <Lienzo>
      {partes.map((p, i) => {
        const r = 14 + i * paso + paso / 2;
        return (
          <G key={i}>
            <Circle cx={C} cy={C} r={r} fill="none" stroke={palette.line} strokeWidth={paso * 0.5} />
            {p > 0 && (p >= 1
              ? <Circle cx={C} cy={C} r={r} fill="none" stroke={trazo} strokeWidth={paso * 0.5} />
              : <Path d={arco(r, p)} fill="none" stroke={trazo} strokeWidth={paso * 0.5} strokeLinecap="round" />)}
          </G>
        );
      })}
    </Lienzo>
  );
}

const s = StyleSheet.create({
  lienzo: { alignSelf: 'center' },
  medio: { alignItems: 'center', justifyContent: 'center' },
  centro: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
});
