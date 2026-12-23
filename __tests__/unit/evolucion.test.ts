/** La evolución se guarda: prácticas a medias, ayuno, rachas y tiempo por área. */
import { ayunoEnCurso, cerrarAyuno, type AyunoFila } from '@/lib/ayunoLogic';
import { rachaDeHabito } from '@/lib/habitosLogic';
import { cuentaHoy, practicaDe, RESPIRACION_ENTRADA, unirPracticas } from '@/lib/practicaLogic';
import { areaDe, duracion, miTiempo } from '@/lib/tiempoLogic';
import type { WellnessSession } from '@/types/lifeflow';

const T0 = Date.parse('2026-12-22T15:00:00Z');
const base = { type: 'meditation' as const, sessionName: 'Calma', elapsedSeconds: 200, targetSeconds: 600, startedAt: T0 };

describe('practicaDe', () => {
  it('parar a la mitad guarda el tiempo hecho y dice que no fue entera', () => {
    const s = practicaDe(base, T0 + 200_000)!;
    expect(s).toMatchObject({ id: `ws-${T0}`, durationSeconds: 200, metadata: { completed: false } });
  });
  it('entera cuando llega a la meta o cuando la pantalla lo dice', () => {
    expect(practicaDe({ ...base, elapsedSeconds: 599 }, T0)!.metadata!.completed).toBe(true);
    expect(practicaDe({ ...base, targetSeconds: 0 }, T0, { completed: true })!.metadata!.completed).toBe(true);
  });
  it('abrir y cerrar no es practicar', () => {
    expect(practicaDe({ ...base, elapsedSeconds: 9 }, T0)).toBeNull();
    expect(practicaDe({ ...base, type: null }, T0)).toBeNull();
  });
  it('para el día cuenta entera o desde un minuto; la de entrada no', () => {
    expect(cuentaHoy({ sessionName: 'x', durationSeconds: 30, metadata: { completed: false } })).toBe(false);
    expect(cuentaHoy({ sessionName: 'x', durationSeconds: 60, metadata: { completed: false } })).toBe(true);
    expect(cuentaHoy({ sessionName: 'x', durationSeconds: 30 })).toBe(true);
    expect(cuentaHoy({ sessionName: RESPIRACION_ENTRADA, durationSeconds: 64, metadata: { completed: true } })).toBe(false);
  });
});

describe('unirPracticas', () => {
  const s = (id: string, completedAt: string): WellnessSession => ({ id, type: 'breathing', sessionName: 'a', durationSeconds: 60, completedAt });
  it('conserva lo que aún no subió y no duplica lo que ya está', () => {
    const nube = [s('ws-1', '2026-12-22T10:00:00+00:00'), s('uuid', '2026-12-21T10:00:00+00:00')];
    const local = [s('ws-3', '2026-12-22T12:00:00.000Z'), s('ws-1', '2026-12-22T10:00:00.000Z'), s('ws-2', '2026-12-21T10:00:00.000Z')];
    expect(unirPracticas(nube, local, T0).map((x) => x.id)).toEqual(['ws-3', 'ws-1', 'uuid']);
  });
});

describe('ayuno', () => {
  const f: AyunoFila = { id: 'a', user_id: 'u', type: '16:8', target_hours: 16, started_at: '2026-12-22T00:00:00Z', ended_at: null, completed: false, actual_hours: null, breaking_food: null };
  it('al volver sigue el que estaba, salvo que la nube diga que ya terminó', () => {
    expect(ayunoEnCurso(f, null, 'u')).toBe(f);
    expect(ayunoEnCurso(f, [], 'u')).toBe(f);
    expect(ayunoEnCurso(f, [{ ...f, ended_at: 'x' }], 'u')).toBeNull();
    expect(ayunoEnCurso(null, [f], 'u')).toBe(f);
    expect(ayunoEnCurso(f, null, 'otra persona')).toBeNull();
  });
  it('al cerrar calcula horas y si llegó a la meta', () => {
    expect(cerrarAyuno(f, new Date('2026-12-22T16:30:00Z'), ' caldo ')).toMatchObject({ completed: true, actual_hours: 16.5, breaking_food: 'caldo' });
    expect(cerrarAyuno(f, new Date('2026-12-22T10:00:00Z'), '')).toMatchObject({ completed: false, breaking_food: null });
  });
});

describe('rachaDeHabito', () => {
  it('cuenta días seguidos, tolera que hoy falte y vuelve a cero al saltar', () => {
    expect(rachaDeHabito(['2026-12-22', '2026-12-21', '2026-12-20', '2026-12-18'], '2026-12-22')).toBe(3);
    expect(rachaDeHabito(['2026-12-21', '2026-12-20'], '2026-12-22')).toBe(2);
    expect(rachaDeHabito(['2026-12-20', '2026-12-19'], '2026-12-22')).toBe(0);
    expect(rachaDeHabito(['2027-01-01', '2026-12-31'], '2027-01-01')).toBe(2);
  });
});

describe('miTiempo', () => {
  const ahora = new Date(T0);
  const hace = (d: number) => new Date(T0 - d * 86_400_000).toISOString();
  const sale = (screen: string, min: number, d: number) => ({ screen, metadata: { dwell_ms: min * 60_000 }, created_at: hace(d) });
  it('suma por área sin contar doble las prácticas ni el panel del equipo', () => {
    const t = miTiempo(
      [sale('/mentor', 12, 1), sale('/lesson/1-1', 20, 2), sale('/bienestar/meditacion', 15, 1), sale('/admin', 30, 1), sale('/mentor', 7, 9)],
      [{ completedAt: hace(1), durationSeconds: 600 }], ahora);
    expect(t).toEqual({
      semana: 42, anterior: 7,
      areas: [{ nombre: 'Lecciones', minutos: 20 }, { nombre: 'Norman IA', minutos: 12 }, { nombre: 'Prácticas', minutos: 10 }],
    });
  });
  it('una pantalla olvidada abierta no pasa de 30 minutos; un dato roto no rompe', () => {
    expect(miTiempo([sale('/mentor', 600, 1), { screen: null, metadata: null, created_at: 'x' }], [], ahora).semana).toBe(30);
  });
  it('rutas y duración', () => {
    expect(areaDe('/mentoria/3')).toBe('Mentoría');
    expect(areaDe('mentor')).toBe('Norman IA');
    expect(areaDe('/ritual')).toBeNull();
    expect(duracion(45)).toBe('45\u00A0min');
    expect(duracion(95)).toBe('1\u00A0h 35\u00A0min');
    expect(duracion(120)).toBe('2\u00A0h');
  });
});