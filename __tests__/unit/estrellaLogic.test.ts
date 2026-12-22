/** Tu estrella y la regla del día local: un check-in de noche cuenta HOY. */
import { armarEstrella, describirDia, escalaEstrella, fechaLarga } from '@/lib/estrellaLogic';
import { protocolSnapshot } from '@/lib/protocolSnapshot';
import { computeStreak, dayKeyOf, localDateKey } from '@/lib/utils';

const L = { energy: 8, clarity: 6, stress: 4, sleep: 6 };
/** Fecha a la hora local que se pida, sea cual sea la zona de quien corre el test. */
const local = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h, 30);

describe('dayKeyOf — el día es el día local', () => {
  it('un instante de las 8 p. m. pertenece a ese día, no al siguiente', () => {
    expect(dayKeyOf(local(2026, 6, 10, 20).toISOString())).toBe('2026-06-10');
    expect(dayKeyOf(local(2026, 6, 10, 1).toISOString())).toBe('2026-06-10');
  });
  it('la fecha plana de Supabase no se convierte', () => {
    expect(dayKeyOf('2026-06-10')).toBe('2026-06-10');
    expect(dayKeyOf('2026-06-10T00:00:00.000Z')).toBe('2026-06-10');
    expect(dayKeyOf('2026-06-10T00:00:00Z')).toBe('2026-06-10');
  });
  it('racha y «hoy ya leí» funcionan de noche, mezclando los dos formatos', () => {
    const now = local(2026, 6, 10, 21);
    const checkIns = [{ ...L, date: local(2026, 6, 10, 20).toISOString() }, { ...L, date: '2026-06-09' }, { ...L, date: '2026-06-08' }];
    expect(computeStreak(checkIns, now)).toBe(3);
    const s = protocolSnapshot({ protocolStartDate: '2026-06-08', checkIns, completedLessons: 0, completedTasks: 0, now });
    expect(s.readingToday).toBe(true);
    expect(s.protocolDay).toBe(3);
  });
  it('la racha pasa de 30', () => {
    const now = local(2026, 6, 10);
    const checkIns = Array.from({ length: 45 }, (_, i) => ({ date: localDateKey(new Date(2026, 5, 10 - i, 12)) }));
    expect(computeStreak(checkIns, now)).toBe(45);
  });
});

describe('armarEstrella', () => {
  const now = local(2026, 6, 10, 22);
  const base = { inicio: '2026-06-01', now };

  it('enciende los días con check-in, también el de esta noche', () => {
    const e = armarEstrella({ ...base, checkIns: [{ ...L, date: now.toISOString() }, { ...L, date: '2026-06-03' }] });
    expect(e.dias).toHaveLength(90);
    expect(e.hoy).toBe(9);
    expect(e.encendidos).toBe(2);
    expect(e.hoyEncendido).toBe(true);
    expect(e.dias[2].estado).toBe('encendido');
    expect(e.dias[0].estado).toBe('apagado');
    expect(e.dias[10].estado).toBe('futuro');
  });
  it('pasado el día 90 muestra los últimos 90, con hoy al final', () => {
    const e = armarEstrella({ inicio: '2025-01-01', now, checkIns: [{ ...L, date: '2026-06-10' }] });
    expect(e.hoy).toBe(89);
    expect(e.dias[89].key).toBe('2026-06-10');
    expect(e.hoyEncendido).toBe(true);
  });
  it('no se rompe con inicio inválido, futuro o lecturas con fecha de mañana', () => {
    for (const inicio of ['', 'nada', '2027-01-01']) {
      expect(armarEstrella({ inicio, now, checkIns: [] }).hoy).toBe(0);
    }
    expect(armarEstrella({ ...base, checkIns: [{ ...L, date: '2026-06-11' }] }).encendidos).toBe(0);
  });
  it('crece con los días y nunca se sale del anillo', () => {
    expect(escalaEstrella({ encendidos: 0, hoyEncendido: false })).toBeLessThan(escalaEstrella({ encendidos: 1, hoyEncendido: true }));
    expect(escalaEstrella({ encendidos: 90, hoyEncendido: true })).toBeLessThanOrEqual(0.72);
  });
  it('describe cada día con las palabras del check-in y sin culpa', () => {
    const e = armarEstrella({ ...base, checkIns: [{ ...L, date: '2026-06-03' }] });
    expect(describirDia(e.dias[2])).toBe('Buena energía, dormiste normal, poca presión.');
    expect(describirDia(e.dias[3])).toMatch(/no pasa nada/);
    expect(describirDia(e.dias[9])).toBe('Todavía no lo has encendido.');
    expect(describirDia(e.dias[40])).toMatch(/no llega/);
    expect(fechaLarga('2026-06-10')).toBe('Miércoles 10 de junio');
  });
});
