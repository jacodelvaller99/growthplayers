/** Tablero de ventas: las cuentas de dinero y las tres vistas. Todos los datos son inventados. */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import { contratoHtml, dolares, enLetras, faltaEnContrato, fechaLarga, llenarContrato, type DatosContrato } from '@/lib/admin/contratoLogic';
import { leerGuia, mensajesParaGuia, SECCIONES } from '@/lib/admin/guiaVentasLogic';
import {
  CIERRE_VACIO, cobros, cuando, datosDelCierre, enPeriodo, esFecha, faltaEnCierre, fechasDe, leerMonto, llamadasCsv, llamadasDe, pct, resumen, tasas, sumar, usd,
  ventaDelCliente, type Cierre, type Cuota, type Llamada, type Ventas,
} from '@/lib/admin/ventasLogic';

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn(), setParams: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@/hooks/use-lifeflow', () => ({ useLifeFlow: () => ({ userId: 'yo', state: { profile: { name: 'Equipo' } } }) }));
jest.mock('@/lib/supabase', () => ({ supabase: {}, intel: {} }));
let mockPanel = true;
jest.mock('@/hooks/use-admin-role', () => ({ useFullPanel: () => mockPanel }));
const mockClosers = jest.fn(async () => [] as unknown[]);
const mockAsignar = jest.fn();
const mockGuias = jest.fn(async () => [] as unknown[]);
const mockAprobar = jest.fn();
const mockGrabadas = jest.fn(async () => [] as unknown[]);
jest.mock('@/lib/admin/queries', () => ({ fetchSaleCalls: () => mockGrabadas() }));
const mockFetch = jest.fn();
const mockCerrar = jest.fn();
const mockDeshacer = jest.fn();
const mockCobrada = jest.fn();
const mockContrato = jest.fn();
const mockArmar = jest.fn();
const mockIntento = jest.fn();
const mockUnir = jest.fn();
const mockFirmado = jest.fn();
jest.mock('@/lib/admin/ventas', () => ({
  fetchVentas: (...a: unknown[]) => mockFetch(...a), fetchClosers: () => mockClosers(), asignarCloser: (...a: unknown[]) => mockAsignar(...a),
  fetchGuias: () => mockGuias(), escribirGuia: jest.fn(), aprobarGuia: (...a: unknown[]) => mockAprobar(...a), cerrarLlamada: (...a: unknown[]) => mockCerrar(...a),
  deshacerLlamada: (...a: unknown[]) => mockDeshacer(...a), marcarCobrada: (...a: unknown[]) => mockCobrada(...a),
  anotarIntento: (...a: unknown[]) => mockIntento(...a), armarCuotas: (...a: unknown[]) => mockArmar(...a), guardarContrato: (...a: unknown[]) => mockContrato(...a), marcarFirmado: (...a: unknown[]) => mockFirmado(...a), borrarContrato: jest.fn(), unirCuenta: (...a: unknown[]) => mockUnir(...a),
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Pantalla = require('@/app/admin/tablero').default;

const ll = (id: string, x: Partial<Llamada> = {}): Llamada => ({
  id, fecha: null, campana_id: null, cliente: null, asistio: null, oferta: null, resultado: null, motivo: null,
  vendido: null, pagado: null, seguimiento: null, programa_id: null, user_id: null, ...x,
});
const venta = (id: string, vendido: number | null, pagado: number | null, x: Partial<Llamada> = {}) =>
  ll(id, { asistio: 'si', oferta: true, resultado: 'cerro', vendido, pagado, ...x });
const cuota = (id: string, call_id: string, monto: number, x: Partial<Cuota> = {}): Cuota =>
  ({ id, call_id, monto, nota: null, vence: null, responsable: null, pagada_at: null, ...x });
const V = (x: Partial<Ventas>): Ventas => ({ campanas: [], llamadas: [], cuotas: [], programas: [], contratos: [], plantilla: null, ...x });
const camp = (id: string, x = {}) => ({ id, nombre: `Campaña ${id}`, inversion: null, contactos: null, ...x });

describe('sumar', () => {
  it('sin nada conocido es sin dato, nunca cero', () => {
    expect(sumar([]).valor).toBeNull();
    expect(sumar([null, null])).toEqual({ valor: null, sinDato: 2 });
    expect(sumar([0, null]).valor).toBeNull();
  });
  it('un cero dicho por alguien sí es cero, y los centavos no se pierden', () => {
    expect(sumar([0, 0])).toEqual({ valor: 0, sinDato: 0 });
    expect(sumar([0.1, 0.2]).valor).toBe(0.3);
    expect(sumar([5000, null])).toEqual({ valor: 5000, sinDato: 1 });
  });
});

describe('escribir y leer dinero', () => {
  it.each([['5000', 5000], ['5.000', 5000], ['5,000', 5000], ['$ 12.500', 12500], ['1.250.000', 1250000], ['1250,50', 1250.5], ['1250.5', 1250.5], ['0', 0]])(
    '%s', (t, n) => expect(leerMonto(t)).toBe(n));
  it.each(['', 'abc', '-5', '5.00.0', '1.250,50', '1e3'])('«%s» no es un valor', (t) => expect(leerMonto(t)).toBeNull());
  it('se muestra igual en todos los teléfonos', () => {
    expect([usd(5000), usd(1250000), usd(1250.5), usd(0), usd(null)]).toEqual(['5.000 USD', '1.250.000 USD', '1.250,50 USD', '0 USD', 'sin dato']);
  });
});

describe('resumen', () => {
  it('cobrado = lo del cierre más las cuotas pagadas; por cobrar es el resto', () => {
    const r = resumen(V({
      llamadas: [venta('a', 5000, 2500), venta('b', 3000, 0), ll('c', { asistio: 'no' })],
      cuotas: [cuota('1', 'a', 1000, { pagada_at: '2026-01-02' }), cuota('2', 'a', 1500), cuota('3', 'b', 3000)],
    }));
    expect([r.vendido.valor, r.cobrado.valor, r.porCobrar.valor]).toEqual([8000, 3500, 4500]);
    expect(r.vendido.valor).toBe(r.cobrado.valor! + r.porCobrar.valor!);
  });
  it('las llamadas sin anotar no cuentan como cero, tampoco por campaña', () => {
    const r = resumen(V({
      campanas: [camp('1', { contactos: 40 }), camp('2')],
      llamadas: [ll('a', { campana_id: '1' }), ll('b', { campana_id: '1' }), venta('c', 5000, 2500, { campana_id: '2' }), ll('d')],
    }));
    expect(r.campanas.map((c) => [c.nombre, c.llamadas, c.vendido.valor, c.cobrado.valor])).toEqual([
      ['Campaña 1', 2, null, null], ['Campaña 2', 1, 5000, 2500], ['Sin campaña anotada', 1, null, null]]);
    expect(r.embudo.map((e) => [e.n, e.sinDato])).toEqual([[4, 0], [1, 3], [1, 3], [1, 3]]);
    expect(r.contactos).toEqual({ valor: 40, sinDato: 1 });
  });
  it('si todas se anotaron y nadie compró, vendido sí es cero', () => {
    const r = resumen(V({ llamadas: [ll('a', { asistio: 'no' }), ll('b', { asistio: 'si', oferta: true, resultado: 'no', motivo: 'dinero' })] }));
    expect(r.vendido).toEqual({ valor: 0, sinDato: 0 });
    expect(r.motivos).toEqual([{ titulo: 'No tiene el dinero', n: 1 }]);
  });
  it('una venta sin lo pagado deja cobrado y por cobrar sin dato', () => {
    const r = resumen(V({ llamadas: [venta('a', 5000, null)] }));
    expect([r.vendido.valor, r.cobrado.valor, r.porCobrar.valor]).toEqual([5000, null, null]);
  });
});

describe('cobros', () => {
  const datos = V({
    llamadas: [venta('a', 10000, 1000, { cliente: 'A' }), venta('b', 2000, 500)],
    cuotas: [cuota('futura', 'a', 3000, { vence: '2026-02-10' }), cuota('sinfecha', 'a', 1000), cuota('vieja', 'a', 2000, { vence: '2026-01-01' }),
      cuota('vencida', 'a', 3000, { vence: '2026-01-30' }), cuota('pagada', 'b', 500, { vence: '2025-12-01', pagada_at: '2025-12-01' })],
  });
  it('vencidas primero, sin fecha al final, y las pagadas no salen', () => {
    expect(cobros(datos, '2026-02-01').map((c) => [c.id, c.dias])).toEqual([
      ['vieja', -31], ['vencida', -2], ['futura', 9], ['sinfecha', null], ['saldo-b', null]]);
  });
  it('un saldo sin cuota no se pierde: Cobros y Resumen suman lo mismo', () => {
    const lista = cobros(datos, '2026-02-01');
    expect(lista.at(-1)).toMatchObject({ cliente: 'Cliente sin nombre', monto: 1000, anotada: false });
    expect(sumar(lista.map((c) => c.monto)).valor).toBe(resumen(datos).porCobrar.valor);
  });
  it('el día que vence todavía no está vencida', () => {
    expect([0, 1, -1, null].map(cuando)).toEqual(['Vence hoy', 'Vence en 1 día', 'Vencida hace 1 día', 'Falta la fecha']);
  });
});

describe('las cuatro preguntas', () => {
  const c = (x: Partial<Cierre>): Cierre => ({ ...CIERRE_VACIO, ...x });
  const compro = { asistio: 'si', oferta: true, resultado: 'cerro' } as const;
  it.each<[Partial<Cierre>, string]>([
    [{}, 'Marca si la persona asistió.'],
    [{ asistio: 'no' }, ''],
    [{ asistio: 'si' }, 'Marca si hiciste una oferta.'],
    [{ asistio: 'si', oferta: false }, 'Marca cómo terminó la llamada.'],
    [{ asistio: 'si', oferta: true, resultado: 'no' }, 'Elige el motivo por el que no compró.'],
    [{ asistio: 'si', oferta: true, resultado: 'seg' }, 'Pon la fecha del seguimiento.'],
    [{ ...compro }, 'Escribe el valor vendido.'],
    [{ ...compro, vendido: '0', pagado: '0' }, 'Escribe el valor vendido.'],
    [{ ...compro, vendido: '5000' }, 'Escribe cuánto pagó hoy. Si no pagó nada, pon 0.'],
    [{ ...compro, vendido: '5000', pagado: '5001' }, 'Lo pagado hoy no puede ser mayor que el valor vendido.'],
    [{ ...compro, vendido: '5000', pagado: '2500' }, 'Pon la fecha de la próxima cuota.'],
    [{ ...compro, vendido: '5000', pagado: '2500', vence: '2026-02-30' }, 'Pon la fecha de la próxima cuota.'],
    [{ ...compro, vendido: '5000', pagado: '5000' }, ''],
  ])('%j', (x, falta) => expect(faltaEnCierre(c(x))).toBe(falta));
  it('lo escrito en un campo que se ocultó no se guarda', () => {
    expect(datosDelCierre(c({ ...compro, resultado: 'no', motivo: 'pensar', vendido: '5000', pagado: '10', vence: '2026-02-01' })))
      .toEqual({ asistio: 'si', oferta: true, resultado: 'no', motivo: 'pensar', vendido: null, pagado: null, seguimiento: null, vence: null, cuotas: null });
    expect(datosDelCierre(c({ ...compro, asistio: 'no' }))).toMatchObject({ oferta: null, resultado: null });
    expect(esFecha('2026-02-28')).toBe(true);
  });
});

describe('la pantalla', () => {
  const datos = V({ campanas: [camp('1')], llamadas: [ll('a', { campana_id: '1' })] });
  beforeEach(() => {
    jest.clearAllMocks(); mockParams = {};
    mockFetch.mockResolvedValue(datos); mockCerrar.mockResolvedValue(undefined);
    mockDeshacer.mockResolvedValue(undefined); mockCobrada.mockResolvedValue(undefined);
  });
  const toca = async (l: string) => { await act(async () => { fireEvent.press(screen.getByLabelText(l)); }); };

  it('el resumen dice «sin dato» y no 0 USD', async () => {
    render(<Pantalla />);
    await waitFor(() => screen.getByText('1 llamada, ventas sin dato.'));
    expect(screen.queryByText(/\b0 USD/)).toBeNull();
    expect(screen.getAllByText('sin dato').length).toBeGreaterThanOrEqual(5);
  });
  it('si no se pudo leer, lo dice en vez de mostrar un tablero vacío', async () => {
    mockFetch.mockRejectedValue(new Error('red'));
    render(<Pantalla />);
    await waitFor(() => screen.getByText('No pudimos leer las ventas.'));
  });
  it('no guarda incompleta; guarda y se puede deshacer', async () => {
    mockParams = { v: 'llamada' };
    render(<Pantalla />);
    await waitFor(() => screen.getByText('Cuatro preguntas al colgar'));
    await toca('GUARDAR LLAMADA');
    screen.getByText('Marca si la persona asistió.');
    expect(mockCerrar).not.toHaveBeenCalled();
    await toca('No llegó');
    await toca('GUARDAR LLAMADA');
    expect(mockCerrar).toHaveBeenCalledTimes(1);
    await toca('Deshacer');
    expect(mockDeshacer).toHaveBeenCalledWith(mockCerrar.mock.calls[0][0], null);
    expect(screen.queryByText('Llamada guardada.')).toBeNull();
  });
  it('si falla y se repite, usa el mismo id: no queda doble', async () => {
    mockParams = { v: 'llamada' };
    mockCerrar.mockRejectedValueOnce(new Error('red'));
    render(<Pantalla />);
    await waitFor(() => screen.getByText('Cuatro preguntas al colgar'));
    await toca('Canceló');
    await toca('GUARDAR LLAMADA');
    screen.getByText(/No se guardó/);
    await toca('GUARDAR LLAMADA');
    expect(mockCerrar.mock.calls[1][0]).toBe(mockCerrar.mock.calls[0][0]);
  });
});

const PROGRAMA = { id: 'p1', nombre: 'Programa de ejemplo', precio: 5000, vigencia: 'seis (06) meses', entregables: ['Doce sesiones', 'Caja'], activo: true };
const PLANTILLA = '# ACUERDO {{PROGRAMA_MAYUS}}\nCon **{{CLIENTE}}**, {{DOCUMENTO}}, {{DOMICILIO}}.\n{{ENTREGABLES}}\n{{VIGENCIA}}\n{{VALOR_LETRAS}} ({{VALOR}})\n{{PLAN_PAGOS}}\n{{FECHA}}';
const DATOS: DatosContrato = { cliente: 'Persona Inventada', documento: '', domicilio: '', fecha: '2026-12-22', programa: PROGRAMA };
const vendida = venta('a', 5000, 2000, { cliente: 'Persona Inventada', programa_id: 'p1', fecha: '2026-12-22' });
const dos = [cuota('q2', 'a', 1500, { vence: '2027-02-22' }), cuota('q1', 'a', 1500, { vence: '2027-01-22' })];

describe('contrato', () => {
  it.each([
    [1, 'UN DÓLAR'], [100, 'CIEN DÓLARES'], [497, 'CUATROCIENTOS NOVENTA Y SIETE DÓLARES'], [1000, 'MIL DÓLARES'],
    [1997, 'MIL NOVECIENTOS NOVENTA Y SIETE DÓLARES'], [4997, 'CUATRO MIL NOVECIENTOS NOVENTA Y SIETE DÓLARES'],
    [10000, 'DIEZ MIL DÓLARES'], [21000, 'VEINTIÚN MIL DÓLARES'], [31021, 'TREINTA Y UN MIL VEINTIÚN DÓLARES'],
    [100000, 'CIEN MIL DÓLARES'], [1250.5, 'MIL DOSCIENTOS CINCUENTA DÓLARES CON 50/100'],
  ])('%s en letras', (n, letras) => expect(enLetras(n)).toBe(letras));
  it('no inventa letras para un valor fuera de rango', () => {
    expect(() => enLetras(0)).toThrow(); expect(() => enLetras(1000000)).toThrow();
  });
  it('escribe el valor y la fecha como en los contratos', () => {
    expect([dolares(500), dolares(2500), dolares(1234567.5)]).toEqual(['USD 500', 'USD 2,500', 'USD 1,234,567.50']);
    expect(fechaLarga('2026-12-22')).toBe('22 de diciembre de 2026');
  });
  it('se llena solo con el nombre: lo demás sale de la venta y las cuotas van en orden', () => {
    expect(llenarContrato(PLANTILLA, DATOS, vendida, dos)).toBe([
      '# ACUERDO PROGRAMA DE EJEMPLO', 'Con **PERSONA INVENTADA**, ______________________________, ______________________________.',
      '- Doce sesiones', '- Caja', 'seis (06) meses', 'CINCO MIL DÓLARES (USD 5,000)',
      '- **USD 2,000** como pago inicial.', '- **USD 1,500** el 22 de enero de 2027.', '- **USD 1,500** el 22 de febrero de 2027.', '22 de diciembre de 2026',
    ].join('\n'));
  });
  it('sin pago inicial no dice que pagó cero', () => {
    const t = llenarContrato(PLANTILLA, DATOS, { ...vendida, vendido: 3000, pagado: 0 }, dos);
    expect(t).not.toContain('pago inicial');
  });
  it('un dato desconocido en la plantilla falla, no sale en blanco', () => {
    expect(() => llenarContrato('{{OTRO}}', DATOS, vendida, dos)).toThrow('OTRO');
  });
  it.each<[string, Partial<DatosContrato>, Llamada, Cuota[], string | null]>([
    ['Falta cargar la plantilla del contrato.', {}, vendida, dos, null],
    ['Escribe el nombre completo del cliente.', { cliente: ' ' }, vendida, dos, PLANTILLA],
    ['Elige el programa.', { programa: null }, vendida, dos, PLANTILLA],
    ['Pon la fecha del acuerdo.', { fecha: '2026-02-30' }, vendida, dos, PLANTILLA],
    ['A esta venta le falta el valor o lo que pagó.', {}, { ...vendida, pagado: null }, dos, PLANTILLA],
    ['El pago inicial y las cuotas no suman el valor vendido.', {}, vendida, [dos[0]!], PLANTILLA],
    ['Hay cuotas sin fecha.', {}, vendida, [dos[0]!, { ...dos[1]!, vence: null }], PLANTILLA],
    ['', {}, vendida, dos, PLANTILLA],
  ])('%s', (falta, d, v, q, p) => expect(faltaEnContrato({ ...DATOS, ...d }, v, q, p)).toBe(falta));
  it('lo que escribe la persona no se vuelve código en la página', () => {
    const h = contratoHtml('Con **<img src=x onerror=alert(1)>**', '<script>');
    expect(h).not.toMatch(/<img|<script/); expect(h).toContain('<b>&lt;img');
  });
});

describe('cuotas al cerrar', () => {
  const base: Cierre = { ...CIERRE_VACIO, asistio: 'si', oferta: true, resultado: 'cerro', vendido: '5000', pagado: '500', vence: '2027-01-05' };
  it.each(['0', '25', '', '2,5', '-1'])('«%s» cuotas no se acepta', (cuotas) => expect(faltaEnCierre({ ...base, cuotas })).toMatch('de 1 a 24'));
  it('pasa el número de cuotas, y ninguna si pagó completo', () => {
    expect(datosDelCierre({ ...base, cuotas: '5' }).cuotas).toBe(5);
    expect(datosDelCierre({ ...base, pagado: '5000', cuotas: '5' }).cuotas).toBeNull();
  });
});

describe('vista Contratos', () => {
  const abrir = async (x: Partial<Ventas>) => {
    mockParams = { v: 'contratos' };
    mockFetch.mockResolvedValue(V({ programas: [PROGRAMA], plantilla: PLANTILLA, ...x }));
    render(<Pantalla />);
    await screen.findByText(/^Cuando cierras una venta|Cuando cierras una venta/);
  };
  it('la venta sin contrato sale por hacer y se guarda llena', async () => {
    mockContrato.mockResolvedValue(undefined);
    await abrir({ llamadas: [vendida], cuotas: dos });
    expect(screen.getByText('1 contrato por hacer')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Ver contrato'));
    expect(screen.getByText(/CINCO MIL DÓLARES \(USD 5,000\)/)).toBeTruthy();
    await act(async () => { fireEvent.press(screen.getByLabelText('GUARDAR CONTRATO')); });
    expect(mockContrato).toHaveBeenCalledWith(expect.objectContaining({ call_id: 'a', cliente: 'Persona Inventada', valor: 5000, fecha: '2026-12-22', firmado: false }));
  });
  it('la firma que no se sabe dice sin dato, y se puede marcar', async () => {
    mockFirmado.mockResolvedValue(undefined);
    await abrir({ contratos: [{ id: 'k', call_id: null, cliente: 'Persona', programa: null, valor: null, fecha: null, texto: null, drive_url: 'https://docs.google.com/x', firmado: null }] });
    expect(screen.getByText(/Firma: sin dato/)).toBeTruthy();
    expect(screen.getByText('sin dato')).toBeTruthy();
    await act(async () => { fireEvent.press(screen.getByLabelText('Marcar firmado')); });
    expect(mockFirmado).toHaveBeenCalledWith('k', true);
  });
});

it('Cobros: un saldo sin fecha se reparte en cuotas, con las mismas validaciones', async () => {
  mockParams = { v: 'cobros' };
  mockArmar.mockResolvedValue(undefined);
  mockFetch.mockResolvedValue(V({ llamadas: [vendida] }));
  render(<Pantalla />);
  fireEvent.press(await screen.findByLabelText('Poner fechas'));
  fireEvent.press(screen.getByLabelText('GUARDAR FECHAS'));
  expect(screen.getByText('Pon la fecha de la próxima cuota.')).toBeTruthy();
  expect(mockArmar).not.toHaveBeenCalled();
  fireEvent.changeText(screen.getByLabelText('Fecha de la próxima cuota'), '2027-01-22');
  fireEvent.changeText(screen.getByLabelText('¿En cuántas cuotas paga el resto?'), '3');
  await act(async () => { fireEvent.press(screen.getByLabelText('GUARDAR FECHAS')); });
  expect(mockArmar).toHaveBeenCalledWith('a', '2027-01-22', 3, null);
});

describe('la venta unida al cliente', () => {
  const suya = { ...vendida, user_id: 'u1' };
  const contrato = { id: 'k', call_id: 'a', cliente: 'Persona', programa: null, valor: 5000, fecha: null, texto: 't', drive_url: null, firmado: true };
  it('resume lo que debe y su contrato; sin venta no dice nada', () => {
    expect(ventaDelCliente(V({ llamadas: [suya], cuotas: dos, contratos: [contrato] }), 'u1', '2027-02-01'))
      .toBe('Debe 3.000 USD, tiene cuotas vencidas, contrato firmado');
    expect(ventaDelCliente(V({ llamadas: [{ ...suya, pagado: 5000 }] }), 'u1', '2027-02-01')).toBe('Todo pagado, sin contrato');
    expect(ventaDelCliente(V({ llamadas: [{ ...suya, pagado: null }] }), 'u1', '2027-02-01')).toBe('Pagos: sin dato, sin contrato');
    expect(ventaDelCliente(V({ llamadas: [vendida] }), 'u1', '2027-02-01')).toBeNull();
  });
  it('con el contrato firmado se une la cuenta; sin firmar no se ofrece', async () => {
    mockParams = { v: 'contratos' };
    mockUnir.mockResolvedValue('u1');
    mockFetch.mockResolvedValue(V({ llamadas: [vendida], cuotas: dos, contratos: [contrato] }));
    const { unmount } = render(<Pantalla />);
    fireEvent.press(await screen.findByLabelText('Darle su cuenta'));
    fireEvent.changeText(screen.getByLabelText('Correo del cliente'), 'persona@example.test');
    await act(async () => { fireEvent.press(screen.getByLabelText('UNIR SU CUENTA')); });
    expect(mockUnir).toHaveBeenCalledWith({ venta: 'a', adminId: 'yo', correo: 'persona@example.test', nombre: 'Persona' });
    unmount();
    mockFetch.mockResolvedValue(V({ llamadas: [vendida], cuotas: dos, contratos: [{ ...contrato, firmado: false }] }));
    render(<Pantalla />);
    await screen.findByLabelText('Marcar firmado');
    expect(screen.queryByLabelText('Darle su cuenta')).toBeNull();
  });
});

describe('periodo, tasas y descarga', () => {
  it.each<[Parameters<typeof fechasDe>[0], string, string | null, string | null]>([
    ['mes', '2026-02-10', '2026-02-01', '2026-02-28'], ['pasado', '2027-01-15', '2026-12-01', '2026-12-31'],
    ['90', '2026-12-24', '2026-09-26', '2026-12-24'], ['todo', '2026-12-24', null, null],
  ])('%s desde %s', (p, hoy, desde, hasta) => expect(fechasDe(p, hoy)).toEqual([desde, hasta]));
  it('incluye los dos extremos, avisa las que no tienen fecha y no inventa la inversión del periodo', () => {
    const v = V({ campanas: [camp('x', { inversion: 900 })], llamadas: [ll('a', { fecha: '2026-12-01' }), ll('b', { fecha: '2026-12-31' }), ll('c', { fecha: '2027-01-01' }), ll('d')] });
    const p = enPeriodo(v, '2026-12-01', '2026-12-31');
    expect(p.ventas.llamadas.map((l) => l.id)).toEqual(['a', 'b']);
    expect([p.sinFecha, p.ventas.campanas[0]!.inversion]).toEqual([1, null]);
    expect(enPeriodo(v, null, null).ventas).toBe(v);
  });
  it('con llamadas sin anotar la tasa es un rango, no un número inventado', () => {
    const [asistencia, oferta, cierre] = tasas(V({ llamadas: [venta('a', 10, 10), ll('b', { asistio: 'si', resultado: 'no' }), ll('c', { asistio: 'no' }), ll('d')] })).map(pct);
    expect([asistencia, oferta, cierre]).toEqual(['entre 50 y 75 %', 'entre 50 y 100 %', '50 %']);
    expect(tasas(V({ llamadas: [ll('a')] })).map(pct)).toEqual(['sin dato', 'sin dato', 'sin dato']);
  });
  it('a quién volver a llamar: lo más atrasado primero, sin fecha al final', () => {
    const seg = (id: string, seguimiento: string | null) => ll(id, { asistio: 'si', resultado: 'seg', seguimiento });
    const l = llamadasDe(V({ llamadas: [seg('sin', null), seg('luego', '2027-01-05'), seg('ya', '2026-12-01'), ll('fut', { fecha: '2027-01-02' }), ll('hoy', { fecha: '2026-12-24' })] }), '2026-12-24');
    expect(l.volver.map((x) => x.id)).toEqual(['ya', 'luego', 'sin']);
    expect([l.anotar.map((x) => x.id), l.proximas.map((x) => x.id)]).toEqual([['hoy'], ['fut']]);
  });
  it('en el archivo un nombre no puede ser una fórmula, y lo desconocido no es cero', () => {
    const csv = llamadasCsv(V({ llamadas: [ll('a', { cliente: '=HYPERLINK("http://x")' }), venta('b', 1250.5, 100, { cliente: 'Persona; Dos' })] }));
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`);
    expect(csv).toContain('"Persona; Dos";"sin dato";"Compró";"Sí";"";"1250,5";"100"');
    expect(csv.split('\r\n')).toHaveLength(3);
  });
});

it('Llamadas: un seguimiento se vuelve a anotar sobre la misma llamada y deshacer lo devuelve', async () => {
  const antes = ll('s1', { cliente: 'Persona Inventada', fecha: '2026-12-10', asistio: 'si', oferta: true, resultado: 'seg', seguimiento: '2026-12-15' });
  mockCerrar.mockReset().mockResolvedValue(undefined);
  mockDeshacer.mockReset().mockResolvedValue(undefined);
  mockFetch.mockResolvedValue(V({ llamadas: [antes] }));
  mockParams = { v: 'llamadas' };
  const { rerender } = render(<Pantalla />);
  expect(await screen.findByText('1 persona por volver a llamar')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Anotar la nueva llamada'));
  mockParams = { v: 'llamada' };
  rerender(<Pantalla />);
  expect(screen.getByLabelText('Nombre del cliente (opcional)').props.value).toBe('Persona Inventada');
  fireEvent.press(screen.getByLabelText('Canceló'));
  await act(async () => { fireEvent.press(screen.getByLabelText('GUARDAR LLAMADA')); });
  expect(mockCerrar).toHaveBeenCalledWith('s1', expect.objectContaining({ asistio: 'cancelo' }), expect.anything());
  await act(async () => { fireEvent.press(screen.getByLabelText('Deshacer')); });
  expect(mockDeshacer).toHaveBeenCalledWith('s1', antes);
});

it('Cobros: anota el intento con su motivo y se puede deshacer', async () => {
  mockParams = { v: 'cobros' };
  mockIntento.mockResolvedValue(undefined);
  const conUno = cuota('q', 'a', 3000, { vence: '2026-01-22', intentos: 1, ultimo_intento: '2026-02-01', que_paso: 'prometio' });
  mockFetch.mockResolvedValue(V({ llamadas: [vendida], cuotas: [conUno] }));
  render(<Pantalla />);
  expect(await screen.findByText('1 intento de cobro · el último, 01/02/2026 · prometió pagar')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Anotar intento'));
  await act(async () => { fireEvent.press(screen.getByLabelText('No contesta')); });
  expect(mockIntento).toHaveBeenLastCalledWith('q', 1, { intentos: 2, ultimo_intento: expect.stringMatching(/^\d{4}-\d\d-\d\d$/), que_paso: 'no_contesta' });
  await act(async () => { fireEvent.press(screen.getByLabelText('Deshacer intento')); });
  expect(mockIntento).toHaveBeenLastCalledWith('q', 2, { intentos: 1, ultimo_intento: '2026-02-01', que_paso: 'prometio' });
});

describe('rango closer', () => {
  const SECCIONES_OK = Object.fromEntries(SECCIONES.map(([k]) => [k, `Texto de ${k}`]));
  const GUIA = { id: 'g', secciones: SECCIONES_OK, llamadas: 12, estado: 'aprobada', created_at: '2026-12-24T12:00:00Z', aprobada_at: '2026-12-24T12:00:00Z' };
  const datos = V({ campanas: [camp('c')], llamadas: [venta('a', 100, 40, { cliente: 'Ana Prueba', campana_id: 'c', user_id: 'u' })], cuotas: [cuota('q', 'a', 60, { vence: '2027-01-01' })],
    contratos: [{ id: 'k', call_id: 'a', cliente: 'Ana Prueba', programa: 'P', valor: 100, fecha: '2026-12-24', texto: 't', drive_url: null, firmado: false }] });
  const abrir = async (v: string) => { mockParams = { v }; render(<Pantalla />); await waitFor(() => expect(screen.queryByText('Leyendo las ventas…')).toBeNull()); };
  beforeEach(() => { mockPanel = false; mockFetch.mockResolvedValue(datos); mockGuias.mockResolvedValue([]); mockGrabadas.mockResolvedValue([]); mockClosers.mockResolvedValue([]); });
  afterEach(() => { mockPanel = true; });

  it('pide solo lo suyo y no ve campañas, ni la salida a Negocio', async () => {
    await abrir('resumen');
    expect(mockFetch).toHaveBeenLastCalledWith(true);
    expect(screen.queryByText('Qué campaña trajo la plata')).toBeNull();
    expect(screen.queryByLabelText('Volver a Negocio')).toBeNull();
    expect(screen.getByLabelText('Qué decir')).toBeTruthy();
  });
  it('ve sus cobros, pero no confirma dinero', async () => {
    await abrir('cobros');
    expect(screen.getByText('Ana Prueba')).toBeTruthy();
    for (const x of ['Marcar cobrada', 'Anotar intento']) expect(screen.queryByLabelText(x)).toBeNull();
  });
  it('ve su contrato, pero no lo firma ni abre la ficha del cliente', async () => {
    await abrir('contratos');
    expect(screen.getByLabelText('Guardar PDF')).toBeTruthy();
    for (const x of ['Marcar firmado', 'Abrir su ficha', 'Darle su cuenta']) expect(screen.queryByLabelText(x)).toBeNull();
  });
  it('lee la guía aprobada y no puede escribir otra', async () => {
    mockGuias.mockResolvedValue([GUIA]);
    await abrir('guia');
    expect(await screen.findByText('Texto de APERTURA')).toBeTruthy();
    expect(screen.queryByLabelText('Escribir otra con las llamadas')).toBeNull();
    expect(mockGrabadas).not.toHaveBeenCalled();
  });
  it('el panel corrige el borrador y aprueba lo corregido', async () => {
    mockPanel = true;
    mockGuias.mockResolvedValue([{ ...GUIA, estado: 'borrador', aprobada_at: null }]);
    await abrir('guia');
    fireEvent.changeText(await screen.findByLabelText('Cómo empezar'), 'Hola, ¿cómo estás?');
    await act(async () => { fireEvent.press(screen.getByLabelText('APROBAR PARA LOS CLOSERS')); });
    expect(mockAprobar).toHaveBeenCalledWith('g', { ...SECCIONES_OK, APERTURA: 'Hola, ¿cómo estás?' });
  });
  it('el panel le pasa una llamada a un closer; el que ya no entra no se ofrece', async () => {
    mockPanel = true;
    mockFetch.mockResolvedValue(V({ llamadas: [ll('x', { cliente: 'Beto', asistio: 'si', oferta: true, resultado: 'seg', seguimiento: '2027-01-01' })] }));
    mockClosers.mockResolvedValue([{ user_id: 'c1', nombre: 'Closer Uno', activo: true }, { user_id: 'c2', nombre: 'Closer Dos', activo: false }]);
    await abrir('llamadas');
    fireEvent.press(await screen.findByLabelText('Pasar a un closer'));
    expect(screen.queryByLabelText('Closer Dos')).toBeNull();
    await act(async () => { fireEvent.press(screen.getByLabelText('Closer Uno')); });
    expect(mockAsignar).toHaveBeenCalledWith('x', 'c1');
  });
  it('a la IA van las llamadas sin nombres, y una guía a medias no sirve', () => {
    const m = mensajesParaGuia([{ summary: 'Rodrigo dice que lo piensa', nombre: 'Rodrigo' }]);
    expect(m[1]!.content).not.toContain('Rodrigo');
    const salida = SECCIONES.map(([k]) => `===${k}===\nRodrigo, algo`).join('\n');
    expect(leerGuia(salida, ['Rodrigo'])!.LIMITE).not.toContain('Rodrigo');
    expect(leerGuia(salida.replace('===LIMITE===', ''), [])).toBeNull();
  });
});
