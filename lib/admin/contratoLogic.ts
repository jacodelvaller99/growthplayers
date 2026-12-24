/**
 * Contratos del tablero de ventas: llenar la plantilla y dejarla lista para imprimir.
 * El texto legal vive en la base (sales_contract_template), nunca aquí: este archivo es público.
 */
import { esFecha, type Cuota, type Llamada, type Programa } from '@/lib/admin/ventasLogic';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const LINEA = '______________________________';

export function fechaLarga(f: string): string {
  const [a, m, d] = f.split('-').map(Number) as [number, number, number];
  return `${d} de ${MESES[m - 1]} de ${a}`;
}

/** Como en los contratos de Polaris: «USD 2,500». */
export function dolares(n: number): string {
  const [entero, dec] = n.toFixed(2).split('.') as [string, string];
  return `USD ${entero.replace(/\B(?=(\d{3})+$)/g, ',')}${dec === '00' ? '' : `.${dec}`}`;
}

const UNIDADES = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE', 'DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE',
  'QUINCE', 'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE', 'VEINTE', 'VEINTIÚN', 'VEINTIDÓS', 'VEINTITRÉS', 'VEINTICUATRO',
  'VEINTICINCO', 'VEINTISÉIS', 'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE'];
const DECENAS = ['', '', '', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
const CENTENAS = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];

function hasta999(n: number): string {
  if (n === 100) return 'CIEN';
  const r = n % 100;
  const resto = r < 30 ? UNIDADES[r]! : `${DECENAS[Math.floor(r / 10)]}${r % 10 ? ` Y ${UNIDADES[r % 10]}` : ''}`;
  return [CENTENAS[Math.floor(n / 100)], resto].filter(Boolean).join(' ');
}

/** 1997 → «MIL NOVECIENTOS NOVENTA Y SIETE DÓLARES». Hasta 999.999, que cubre cualquier programa. */
export function enLetras(valor: number): string {
  const total = Math.round(valor * 100), n = Math.floor(total / 100), cent = total % 100;
  if (n < 1 || n > 999999) throw new Error('valor fuera de rango');
  const miles = Math.floor(n / 1000);
  const letras = [miles ? (miles === 1 ? 'MIL' : `${hasta999(miles)} MIL`) : '', hasta999(n % 1000)].filter(Boolean).join(' ');
  return `${letras} ${n === 1 ? 'DÓLAR' : 'DÓLARES'}${cent ? ` CON ${String(cent).padStart(2, '0')}/100` : ''}`;
}

export interface DatosContrato { cliente: string; documento: string; domicilio: string; fecha: string; programa: Programa | null }

/** Lo primero que impide hacer el contrato, o ''. Un contrato con las cuentas mal no se deja guardar. */
export function faltaEnContrato(d: DatosContrato, venta: Llamada, cuotas: Cuota[], plantilla: string | null): string {
  if (!plantilla) return 'Falta cargar la plantilla del contrato.';
  if (!d.cliente.trim()) return 'Escribe el nombre completo del cliente.';
  if (!d.programa) return 'Elige el programa.';
  if (!esFecha(d.fecha)) return 'Pon la fecha del acuerdo.';
  if (venta.vendido === null || venta.pagado === null) return 'A esta venta le falta el valor o lo que pagó.';
  const c = (n: number) => Math.round(n * 100);
  if (c(venta.pagado) + cuotas.reduce((t, x) => t + c(x.monto), 0) !== c(venta.vendido)) return 'El pago inicial y las cuotas no suman el valor vendido.';
  if (cuotas.some((x) => !x.vence)) return 'Hay cuotas sin fecha.';
  return '';
}

export function llenarContrato(plantilla: string, d: DatosContrato, venta: Llamada, cuotas: Cuota[]): string {
  const programa = d.programa!, valor = venta.vendido!;
  const plan = [
    ...(venta.pagado ? [`- **${dolares(venta.pagado)}** como pago inicial.`] : []),
    ...[...cuotas].sort((a, b) => a.vence!.localeCompare(b.vence!)).map((c) => `- **${dolares(c.monto)}** el ${fechaLarga(c.vence!)}.`),
  ];
  const campos: Record<string, string> = {
    CLIENTE: d.cliente.trim().toUpperCase(), DOCUMENTO: d.documento.trim() || LINEA, DOMICILIO: d.domicilio.trim() || LINEA,
    PROGRAMA: programa.nombre, PROGRAMA_MAYUS: programa.nombre.toUpperCase(), VIGENCIA: programa.vigencia,
    ENTREGABLES: programa.entregables.map((e) => `- ${e}`).join('\n'),
    VALOR: dolares(valor), VALOR_LETRAS: enLetras(valor), PLAN_PAGOS: plan.join('\n'), FECHA: fechaLarga(d.fecha),
  };
  // Función y no texto en replace: un «$&» escrito en el domicilio no se interpreta.
  return plantilla.replace(/\{\{(\w+)\}\}/g, (_, k: string) => {
    if (!(k in campos)) throw new Error(`la plantilla pide un dato desconocido: ${k}`);
    return campos[k]!;
  });
}

const escapar = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const sinMarcas = (t: string) => t.replace(/^#+ /gm, '').replace(/\*\*/g, '').replace(/^- /gm, '•  ');

/** Página lista para imprimir o guardar como PDF. */
export function contratoHtml(texto: string, cliente: string): string {
  const cuerpo = escapar(texto).split('\n').map((l) => {
    const t = l.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    if (t.startsWith('# ')) return `<h1>${t.slice(2)}</h1>`;
    if (t.startsWith('## ')) return `<h2>${t.slice(3)}</h2>`;
    if (t.startsWith('- ')) return `<p class="v">${t.slice(2)}</p>`;
    return t.trim() ? `<p>${t}</p>` : '';
  }).join('');
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapar(`Contrato - ${cliente}`)}</title><style>
@page{size:letter;margin:22mm 20mm}body{font:11pt/1.5 Georgia,serif;color:#111;background:#fff;max-width:720px;margin:0 auto;padding:24px}
h1{font-size:14pt;text-align:center;margin:0 0 18pt}h2{font-size:11pt;margin:16pt 0 6pt;break-after:avoid}p{margin:0 0 8pt}
.v{padding-left:16pt;text-indent:-10pt}.v:before{content:"•  "}.f{display:flex;gap:40pt;margin-top:60pt;break-inside:avoid}.f div{flex:1;border-top:1px solid #111;padding-top:6pt;font-weight:bold}
@media print{body{padding:0;max-width:none}}</style></head><body>${cuerpo}<div class="f"><div>POLARIS GROWTH INSTITUTE CORP</div><div>${escapar(cliente.toUpperCase())}</div></div></body></html>`;
}
