/**
 * Tablero de ventas — las cuentas, sin pantalla ni base.
 * `null` es «sin dato» y nunca se convierte en cero.
 */
import { dayNumberOf } from '@/lib/utils';

export type Asistio = 'si' | 'no' | 'cancelo';
export type Resultado = 'cerro' | 'reserva' | 'seg' | 'no';
export type Motivo = 'pensar' | 'dinero' | 'familia' | 'confianza' | 'no_era';

export const ASISTIO: [Asistio, string][] = [['si', 'Sí'], ['no', 'No llegó'], ['cancelo', 'Canceló']];
export const RESULTADOS: [Resultado, string][] = [
  ['cerro', 'Compró'], ['reserva', 'Reservó el cupo'], ['seg', 'Hay que volver a llamar'], ['no', 'No compró'],
];
export const MOTIVOS: [Motivo, string][] = [
  ['pensar', 'Lo tiene que pensar'], ['dinero', 'No tiene el dinero'], ['familia', 'Pareja o familia'],
  ['confianza', 'No confía todavía'], ['no_era', 'No era para esta persona'],
];

export type QuePaso = 'no_contesta' | 'prometio' | 'sin_dinero' | 'reclamo';
export const QUE_PASO: [QuePaso, string][] = [
  ['no_contesta', 'No contesta'], ['prometio', 'Prometió pagar'], ['sin_dinero', 'No tiene el dinero'], ['reclamo', 'Tiene un reclamo'],
];
export interface Intento { intentos: number; ultimo_intento: string | null; que_paso: QuePaso | null }

export interface Campana { id: string; nombre: string; inversion: number | null; contactos: number | null }
export interface Llamada {
  id: string; fecha: string | null; campana_id: string | null; cliente: string | null;
  asistio: Asistio | null; oferta: boolean | null; resultado: Resultado | null; motivo: Motivo | null;
  vendido: number | null; pagado: number | null; seguimiento: string | null; programa_id: string | null;
  /** Su cuenta en la app. */
  user_id: string | null;
  /** El closer que la atiende. null o ausente = solo la ve el panel completo. */
  closer_id?: string | null;
}
export interface Cuota extends Partial<Intento> {
  id: string; call_id: string; nota: string | null; monto: number;
  vence: string | null; responsable: string | null; pagada_at: string | null;
}
export interface Programa { id: string; nombre: string; precio: number | null; vigencia: string; entregables: string[]; activo: boolean }
export interface Contrato {
  id: string; call_id: string | null; cliente: string; programa: string | null; valor: number | null; fecha: string | null;
  /** Hecho en el tablero; null si es un original que ya estaba en Drive. */
  texto: string | null; drive_url: string | null;
  /** null = sin dato. */
  firmado: boolean | null;
}
export interface Ventas {
  campanas: Campana[]; llamadas: Llamada[]; cuotas: Cuota[]; programas: Programa[]; contratos: Contrato[]; plantilla: string | null;
}

/** Lo que se sabe de una suma y cuántas partes faltan. `valor` null = no se sabe nada todavía. */
export interface Suma { valor: number | null; sinDato: number }

const centavos = (n: number) => Math.round(n * 100);

/** Suma en centavos. Si lo conocido da cero y falta algo, el total es «sin dato», no cero. */
export function sumar(partes: (number | null)[]): Suma {
  const sinDato = partes.filter((p) => p === null).length;
  const total = partes.reduce<number>((t, p) => t + (p === null ? 0 : centavos(p)), 0) / 100;
  return { valor: !partes.length || (sinDato > 0 && total === 0) ? null : total, sinDato };
}

export function monto(n: number | null): string {
  if (n === null) return 'sin dato';
  const [entero, dec] = (Math.abs(centavos(n)) / 100).toFixed(2).split('.') as [string, string];
  return `${n < 0 ? '-' : ''}${entero.replace(/\B(?=(\d{3})+$)/g, '.')}${dec === '00' ? '' : `,${dec}`}`;
}
export const usd = (n: number | null) => (n === null ? 'sin dato' : `${monto(n)} USD`);

/** «5000», «5.000», «5,000» y «1250,50» se leen como la persona los escribió. null = no es un valor. */
export function leerMonto(texto: string): number | null {
  const t = texto.replace(/[\s$]/g, '');
  const n = /^\d{1,3}([.,])\d{3}(\1\d{3})*$/.test(t) ? t.replace(/[.,]/g, '')
    : /^\d+([.,]\d{1,2})?$/.test(t) ? t.replace(',', '.') : null;
  return n === null ? null : Number(n);
}

export const esFecha = (t: string) => {
  const d = new Date(`${t}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(t);
};

/** Una llamada sin resultado no vendió cero: no se sabe. Quien no llegó o no compró, sí es cero. */
const sinResultado = (l: Llamada) => l.asistio === null || (l.asistio === 'si' && l.resultado === null);
const vendidoDe = (l: Llamada) => (sinResultado(l) ? null : l.resultado === 'cerro' ? l.vendido : 0);

function dinero(llamadas: Llamada[], cuotas: Cuota[]) {
  const pagadas = new Map<string, number>();
  for (const c of cuotas) if (c.pagada_at) pagadas.set(c.call_id, (pagadas.get(c.call_id) ?? 0) + centavos(c.monto));
  const cobradoDe = (l: Llamada) => {
    if (sinResultado(l)) return null;
    if (l.resultado !== 'cerro') return 0;
    return l.pagado === null ? null : (centavos(l.pagado) + (pagadas.get(l.id) ?? 0)) / 100;
  };
  const restaDe = (l: Llamada) => {
    const v = vendidoDe(l), c = cobradoDe(l);
    return v === null || c === null ? null : (centavos(v) - centavos(c)) / 100;
  };
  return { vendido: sumar(llamadas.map(vendidoDe)), cobrado: sumar(llamadas.map(cobradoDe)), porCobrar: sumar(llamadas.map(restaDe)), restaDe, cobradoDe };
}

export function resumen({ campanas, llamadas, cuotas }: Ventas) {
  const si = llamadas.filter((l) => l.asistio === 'si');
  const cuenta = (f: (l: Llamada) => boolean) => llamadas.filter(f).length;
  const sinAsistencia = cuenta((l) => l.asistio === null);
  const ventas = cuenta((l) => l.resultado === 'cerro');
  const embudo = [
    { titulo: 'Agendadas', n: llamadas.length, sinDato: 0 },
    { titulo: 'Asistieron', n: si.length, sinDato: sinAsistencia },
    { titulo: 'Con oferta', n: si.filter((l) => l.oferta).length, sinDato: sinAsistencia + si.filter((l) => l.oferta === null).length },
    { titulo: 'Compraron', n: ventas, sinDato: cuenta(sinResultado) },
  ];
  const filas = [
    ...campanas.map((c) => ({ id: c.id, nombre: c.nombre, inversion: c.inversion, suyas: llamadas.filter((l) => l.campana_id === c.id) })),
    { id: '', nombre: 'Sin campaña anotada', inversion: null, suyas: llamadas.filter((l) => !l.campana_id) },
  ].filter((f) => f.id || f.suyas.length);
  return {
    embudo, ventas, sinAsistencia,
    contactos: sumar(campanas.map((c) => c.contactos)),
    ...dinero(llamadas, cuotas),
    campanas: filas.map(({ suyas, ...f }) => {
      const d = dinero(suyas, cuotas);
      return { ...f, llamadas: suyas.length, vendido: d.vendido, cobrado: d.cobrado };
    }),
    motivos: MOTIVOS.map(([k, titulo]) => ({ titulo, n: cuenta((l) => l.motivo === k) }))
      .filter((m) => m.n > 0).sort((a, b) => b.n - a.n),
    sinMotivo: cuenta((l) => l.resultado === 'no' && l.motivo === null),
  };
}

/** Solo las llamadas entre dos fechas. La inversión y los contactos son de toda la campaña: en un periodo no se saben. */
export function enPeriodo(v: Ventas, desde: string | null, hasta: string | null): { ventas: Ventas; sinFecha: number } {
  if (!desde && !hasta) return { ventas: v, sinFecha: 0 };
  return {
    ventas: {
      ...v, llamadas: v.llamadas.filter((l) => l.fecha && (!desde || l.fecha >= desde) && (!hasta || l.fecha <= hasta)),
      campanas: v.campanas.map((c) => ({ ...c, inversion: null, contactos: null })),
    },
    sinFecha: v.llamadas.filter((l) => !l.fecha).length,
  };
}

export type Periodo = 'todo' | 'mes' | 'pasado' | '90' | 'otro';
export const PERIODOS: [Periodo, string][] = [['todo', 'Todo'], ['mes', 'Este mes'], ['pasado', 'Mes pasado'], ['90', 'Últimos 90 días'], ['otro', 'Otras fechas']];
export function fechasDe(p: Periodo, hoy: string): [string | null, string | null] {
  const [a, m] = hoy.split('-').map(Number) as [number, number];
  const dia = (t: number) => new Date(t).toISOString().slice(0, 10); // solo fechas en UTC: no hay hora local de por medio
  if (p === 'mes') return [dia(Date.UTC(a, m - 1, 1)), dia(Date.UTC(a, m, 0))];
  if (p === 'pasado') return [dia(Date.UTC(a, m - 2, 1)), dia(Date.UTC(a, m - 1, 0))];
  if (p === '90') return [dia((dayNumberOf(hoy) - 89) * 86_400_000), hoy];
  return [null, null];
}

/** Con llamadas sin anotar no hay un porcentaje exacto: se dice entre cuáles dos está. */
export interface Tasa { titulo: string; explica: string; min: number | null; max: number | null; casos: number }
export const POCOS = 10;
export function tasas({ llamadas }: Ventas): Tasa[] {
  const si = llamadas.filter((l) => l.asistio === 'si');
  const tasa = (titulo: string, explica: string, de: Llamada[], dato: (l: Llamada) => boolean | null): Tasa => {
    const n = de.filter((l) => dato(l) === true).length, sin = de.filter((l) => dato(l) === null).length, casos = de.length;
    const nada = !casos || sin === casos;
    return { titulo, explica, casos, min: nada ? null : Math.round((n / casos) * 100), max: nada ? null : Math.round(((n + sin) / casos) * 100) };
  };
  return [
    tasa('Asistencia', 'De las agendadas, cuántas personas llegaron.', llamadas, (l) => (l.asistio === null ? null : l.asistio === 'si')),
    tasa('Oferta', 'De quienes llegaron, a cuántos se les hizo una oferta.', si, (l) => l.oferta),
    tasa('Cierre', 'De quienes llegaron, cuántos compraron.', si, (l) => (l.resultado === null ? null : l.resultado === 'cerro')),
  ];
}
export const pct = (t: Tasa) => (t.min === null ? 'sin dato' : t.min === t.max ? `${t.min} %` : `entre ${t.min} y ${t.max} %`);

/** Quedó en volver a llamar o reservó el cupo: todavía puede comprar. */
export const abierta = (l: Llamada) => l.resultado === 'seg' || l.resultado === 'reserva';

export type Cuales = 'volver' | 'anotar' | 'proximas' | 'todas';
export function llamadasDe({ llamadas }: Ventas, hoy: string): Record<Cuales, Llamada[]> {
  const por = (k: 'fecha' | 'seguimiento', signo: number) => (a: Llamada, b: Llamada) =>
    (a[k] === b[k] ? 0 : !a[k] ? 1 : !b[k] ? -1 : a[k]! < b[k]! ? -signo : signo);
  return {
    volver: llamadas.filter(abierta).sort(por('seguimiento', 1)),
    anotar: llamadas.filter((l) => l.asistio === null && (!l.fecha || l.fecha <= hoy)).sort(por('fecha', 1)),
    proximas: llamadas.filter((l) => l.asistio === null && !!l.fecha && l.fecha > hoy).sort(por('fecha', 1)),
    todas: [...llamadas].sort(por('fecha', -1)),
  };
}

export function estadoDe(l: Llamada): string {
  if (l.asistio === null) return 'Sin anotar';
  if (l.asistio !== 'si') return ASISTIO.find(([k]) => k === l.asistio)![1];
  return RESULTADOS.find(([k]) => k === l.resultado)?.[1] ?? 'Sin resultado';
}
export function cuandoLlamar(fecha: string | null, hoy: string): string {
  if (!fecha) return 'Falta la fecha';
  const n = dayNumberOf(fecha) - dayNumberOf(hoy), d = `${Math.abs(n)} ${Math.abs(n) === 1 ? 'día' : 'días'}`;
  return n === 0 ? 'Hoy' : n < 0 ? `Atrasada ${d}` : `En ${d}`;
}

/** Para Excel en español. Un texto que empieza como fórmula se guarda como texto: el nombre lo escribe cualquiera. */
export function llamadasCsv(v: Ventas): string {
  const { cobradoDe } = dinero(v.llamadas, v.cuotas);
  const num = (n: number | null) => (n === null ? 'sin dato' : String(n).replace('.', ','));
  const celda = (t: string) => `"${(/^[=+\-@\t\r]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`;
  const filas = llamadasDe(v, '').todas.map((l) => [
    l.fecha ?? 'sin dato', l.cliente ?? 'sin dato', v.campanas.find((c) => c.id === l.campana_id)?.nombre ?? 'sin dato', estadoDe(l),
    l.oferta === null ? 'sin dato' : l.oferta ? 'Sí' : 'No', MOTIVOS.find(([k]) => k === l.motivo)?.[1] ?? '',
    num(vendidoDe(l)), num(cobradoDe(l)), l.seguimiento ?? '',
  ]);
  return '\ufeff' + [['Fecha', 'Cliente', 'Campaña', 'Estado', 'Oferta', 'Motivo', 'Vendido USD', 'Cobrado USD', 'Volver a llamar'], ...filas]
    .map((f) => f.map(celda).join(';')).join('\r\n');
}

const SIN_INTENTOS: Intento = { intentos: 0, ultimo_intento: null, que_paso: null };
export function intentosDe({ intentos, ultimo_intento, que_paso }: Intento): string {
  if (!intentos) return '';
  return [
    `${intentos} ${intentos === 1 ? 'intento' : 'intentos'} de cobro`, ultimo_intento && `el último, ${ultimo_intento.split('-').reverse().join('/')}`,
    QUE_PASO.find(([k]) => k === que_paso)?.[1].toLowerCase(),
  ].filter(Boolean).join(' · ');
}

export interface Cobro {
  id: string; venta: string; cliente: string; nota: string; monto: number; responsable: string | null;
  /** Días hasta el vencimiento; negativo = vencida; null = sin fecha. */
  dias: number | null;
  /** false = la venta tiene saldo pero nadie anotó la cuota. */
  anotada: boolean;
  intento: Intento;
}

/** Las vencidas primero (la más vieja arriba), luego por fecha, y al final las que no la tienen. */
export function cobros({ llamadas, cuotas }: Ventas, hoy: string): Cobro[] {
  const pendientes = cuotas.filter((c) => !c.pagada_at);
  const deQuien = new Map(llamadas.map((l) => [l.id, l.cliente?.trim() || 'Cliente sin nombre']));
  const { restaDe } = dinero(llamadas, cuotas);
  const sueltos = llamadas.flatMap((l): Cobro[] => {
    if (l.resultado !== 'cerro') return [];
    const resta = restaDe(l);
    if (resta === null) return [];
    const falta = centavos(resta) - pendientes.filter((c) => c.call_id === l.id).reduce((t, c) => t + centavos(c.monto), 0);
    return falta > 0 ? [{ id: `saldo-${l.id}`, venta: l.id, cliente: deQuien.get(l.id)!, nota: 'Saldo sin cuota anotada', monto: falta / 100, responsable: null, dias: null, anotada: false, intento: SIN_INTENTOS }] : [];
  });
  return [
    ...pendientes.map((c): Cobro => ({
      id: c.id, venta: c.call_id, cliente: deQuien.get(c.call_id) ?? 'Cliente sin nombre', nota: c.nota?.trim() || 'Cuota', monto: c.monto,
      responsable: c.responsable?.trim() || null, dias: c.vence ? dayNumberOf(c.vence) - dayNumberOf(hoy) : null, anotada: true,
      intento: { intentos: c.intentos ?? 0, ultimo_intento: c.ultimo_intento ?? null, que_paso: c.que_paso ?? null },
    })),
    ...sueltos,
  ].sort((a, b) => (a.dias ?? Infinity) === (b.dias ?? Infinity) ? 0 : (a.dias ?? Infinity) - (b.dias ?? Infinity));
}

export function cuando(dias: number | null): string {
  if (dias === null) return 'Falta la fecha';
  if (dias === 0) return 'Vence hoy';
  const n = Math.abs(dias), d = `${n} ${n === 1 ? 'día' : 'días'}`;
  return dias < 0 ? `Vencida hace ${d}` : `Vence en ${d}`;
}

export interface Cierre {
  asistio: Asistio | null; oferta: boolean | null; resultado: Resultado | null; motivo: Motivo | null;
  vendido: string; pagado: string; vence: string; cuotas: string; seguimiento: string;
}
export const CIERRE_VACIO: Cierre = {
  asistio: null, oferta: null, resultado: null, motivo: null, vendido: '', pagado: '', vence: '', cuotas: '1', seguimiento: '',
};

/** De 1 a 24, o null. */
export const cuotasDe = (c: { cuotas: string }) => (/^([1-9]|1\d|2[0-4])$/.test(c.cuotas.trim()) ? Number(c.cuotas) : null);

/** Lo primero que falta para poder guardar, o '' si está completo. */
export function faltaEnCierre(c: Cierre): string {
  if (!c.asistio) return 'Marca si la persona asistió.';
  if (c.asistio !== 'si') return '';
  if (c.oferta === null) return 'Marca si hiciste una oferta.';
  if (!c.resultado) return 'Marca cómo terminó la llamada.';
  if (c.resultado === 'no' && !c.motivo) return 'Elige el motivo por el que no compró.';
  if (c.resultado === 'seg' && !esFecha(c.seguimiento)) return 'Pon la fecha del seguimiento.';
  if (c.resultado === 'cerro') {
    const v = leerMonto(c.vendido), p = leerMonto(c.pagado);
    if (!v) return 'Escribe el valor vendido.';
    if (p === null) return 'Escribe cuánto pagó hoy. Si no pagó nada, pon 0.';
    if (p > v) return 'Lo pagado hoy no puede ser mayor que el valor vendido.';
    if (p < v && !esFecha(c.vence)) return 'Pon la fecha de la próxima cuota.';
    if (p < v && !cuotasDe(c)) return 'Escribe en cuántas cuotas paga el resto, de 1 a 24.';
  }
  return '';
}

/** Solo lo que corresponde a las respuestas: lo que quedó escrito en un campo ya oculto no se guarda. */
export function datosDelCierre(c: Cierre) {
  const si = c.asistio === 'si', r = si ? c.resultado : null, cerro = r === 'cerro';
  const vendido = cerro ? leerMonto(c.vendido) : null, pagado = cerro ? leerMonto(c.pagado) : null;
  const resta = vendido !== null && pagado !== null && pagado < vendido;
  return {
    asistio: c.asistio, oferta: si ? c.oferta : null, resultado: r, motivo: r === 'no' ? c.motivo : null,
    vendido, pagado, seguimiento: r === 'seg' ? c.seguimiento : null,
    vence: resta ? c.vence : null, cuotas: resta ? cuotasDe(c) : null,
  };
}

/** Lo que se ve de la venta en la ficha del cliente, o null si no hay una venta unida a su cuenta. */
export function ventaDelCliente(v: Ventas, userId: string, hoy: string): string | null {
  const suyas = v.llamadas.filter((l) => l.user_id === userId && l.resultado === 'cerro');
  if (!suyas.length) return null;
  const debe = cobros({ ...v, llamadas: suyas, cuotas: v.cuotas.filter((c) => suyas.some((l) => l.id === c.call_id)) }, hoy);
  const contrato = v.contratos.find((c) => suyas.some((l) => l.id === c.call_id));
  return [
    suyas.some((l) => l.vendido === null || l.pagado === null) ? 'Pagos: sin dato'
      : debe.length ? `Debe ${usd(sumar(debe.map((x) => x.monto)).valor)}` : 'Todo pagado',
    debe.some((x) => x.dias !== null && x.dias < 0) ? 'tiene cuotas vencidas' : '',
    !contrato ? 'sin contrato' : contrato.firmado === null ? 'firma sin dato' : contrato.firmado ? 'contrato firmado' : 'contrato sin firmar',
  ].filter(Boolean).join(', ');
}
