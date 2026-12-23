/** Cómo piensas: la pregunta del día, la apuesta y el aviso (uno por noche, sin duplicar ni perseguir). */
const mockAgenda = new Map<string, { identifier: string; content: { body?: string; data?: object }; trigger: { date?: Date } }>();
jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DATE: 'date', DAILY: 'daily', TIME_INTERVAL: 'timeInterval' },
  scheduleNotificationAsync: jest.fn(async (n) => { const id = n.identifier ?? `x${mockAgenda.size}`; mockAgenda.set(id, { ...n, identifier: id }); return id; }),
  cancelScheduledNotificationAsync: jest.fn(async (id) => { mockAgenda.delete(id); }),
  getAllScheduledNotificationsAsync: jest.fn(async () => [...mockAgenda.values()]),
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
}));

import {
  APUESTAS, PREGUNTAS, aciertos, compararHoy, diaDePregunta, entradaDe, momentoDe, sumarDias, horaEnTexto, nivelDe, preguntaDe, type Entrada,
} from '@/lib/metacognicionLogic';
import { cancelarPreguntas, hayRecordatorioCheckin, programarPreguntas, scheduleCheckinReminder } from '@/services/notifications';

const e = (p: Partial<Entrada>): Entrada =>
  ({ id: 'a', title: '¿?', content: 'x', created_at: '2026-12-21T20:00:00', energy_tag: null, linked_metric_date: null, ...p });

describe('la pregunta', () => {
  it('no se repite en cuatro semanas seguidas, ni al cruzar de mes', () => {
    const dias = Array.from({ length: PREGUNTAS.length }, (_, i) => `2026-12-${i + 1}`).map((d) => d.replace(/-(\d)$/, '-0$1'));
    expect(new Set(dias.map(preguntaDe)).size).toBe(PREGUNTAS.length);
    expect(preguntaDe('2026-12-31')).not.toBe(preguntaDe('2027-01-01'));
  });
  it('todas preguntan; ninguna empuja, culpa ni suena a guerra', () => {
    for (const p of PREGUNTAS) { expect(p).toMatch(/\?/); expect(p.length).toBeLessThan(110); }
    expect(PREGUNTAS.join(' ').toLowerCase()).not.toMatch(/guerr|batalla|excusa|fracas|racha|deberías/);
  });
});

describe('la apuesta', () => {
  it('compara con el check-in del día, y calla si falta alguno', () => {
    const ayer = e({ energy_tag: 'low', linked_metric_date: '2026-12-22' });
    expect(compararHoy('2026-12-22', [ayer], [{ date: '2026-12-22', energy: 8 }])).toContain('¿Qué no viste venir?');
    expect(compararHoy('2026-12-22', [ayer], [{ date: '2026-12-22', energy: 3 }])).toContain('Te leíste bien');
    expect(compararHoy('2026-12-22', [ayer], [])).toBe('');
    expect(compararHoy('2026-12-22', [], [{ date: '2026-12-22', energy: 3 }])).toBe('');
  });
  it('cuenta aciertos solo de lo que ya se puede comprobar', () => {
    const lista = [
      e({ energy_tag: 'high', linked_metric_date: '2026-12-20' }), e({ energy_tag: 'low', linked_metric_date: '2026-12-21' }),
      e({ energy_tag: 'low', linked_metric_date: '2026-12-25' }), e({}),
    ];
    expect(aciertos(lista, [{ date: '2026-12-20', energy: 9 }, { date: '2026-12-21', energy: 6 }])).toEqual({ bien: 1, total: 2 });
  });
  it('los tres escalones cubren del 1 al 10', () => {
    expect([1, 4, 5, 7, 8, 10].map(nivelDe)).toEqual(['low', 'low', 'medium', 'medium', 'high', 'high']);
    expect(APUESTAS).toHaveLength(3);
  });
  it('encuentra la entrada de hoy por el día local', () => {
    const noche = new Date(2026, 11, 22, 23, 30).toISOString();
    expect(entradaDe('2026-12-22', [e({ created_at: noche })])).toBeTruthy();
    expect(entradaDe('2026-12-23', [e({ created_at: noche })])).toBeUndefined();
  });
  it('la madrugada sigue siendo la noche anterior, y guardar tarde no cambia de día', () => {
    expect(diaDePregunta(new Date(2027, 0, 1, 0, 30))).toBe('2026-12-31');
    expect(diaDePregunta(new Date(2027, 0, 1, 4, 0))).toBe('2027-01-01');
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
    for (const ahora of [new Date(2026, 11, 23, 0, 3), new Date(2026, 11, 23, 9, 0)]) {
      expect(entradaDe('2026-12-22', [e({ created_at: momentoDe('2026-12-22', ahora) })])).toBeTruthy();
    }
  });
  it('dice la hora como se habla', () => expect([horaEnTexto(20), horaEnTexto(7), horaEnTexto(12)]).toEqual(['8:00 p. m.', '7:00 a. m.', '12:00 p. m.']));
});

describe('el aviso', () => {
  beforeEach(() => { mockAgenda.clear(); jest.useFakeTimers().setSystemTime(new Date(2026, 11, 22, 10, 0)); });
  afterEach(() => jest.useRealTimers());
  const preguntas = () => [...mockAgenda.values()].filter((n) => n.identifier.startsWith('pregunta-'));

  it('uno por noche durante dos semanas, con la misma pregunta que verá en pantalla', async () => {
    await programarPreguntas(20, null);
    expect(preguntas()).toHaveLength(14);
    for (const n of preguntas()) {
      expect(n.trigger.date!.getHours()).toBe(20);
      expect(n.content.body).toBe(preguntaDe(n.identifier.slice('pregunta-'.length)));
      expect(n.content.data).toEqual({ route: `/bienestar/pensar?dia=${n.identifier.slice('pregunta-'.length)}` });
    }
  });
  it('volver a abrir la app o cambiar la hora no duplica', async () => {
    await programarPreguntas(20, null);
    await programarPreguntas(21, null);
    expect(preguntas()).toHaveLength(14);
    expect(new Set(preguntas().map((n) => n.trigger.date!.getHours()))).toEqual(new Set([21]));
  });
  it('si ya respondió, o si pasó la hora, hoy no suena', async () => {
    await programarPreguntas(20, null);
    await programarPreguntas(20, '2026-12-22');
    expect(mockAgenda.has('pregunta-2026-12-22')).toBe(false);
    mockAgenda.clear();
    jest.setSystemTime(new Date(2026, 11, 22, 22, 0));
    await programarPreguntas(20, null);
    expect(mockAgenda.has('pregunta-2026-12-22')).toBe(false);
    expect(preguntas()).toHaveLength(13);
  });
  it('pasar por una hora futura y volver a una que ya pasó no deja un aviso suelto', async () => {
    jest.setSystemTime(new Date(2026, 11, 22, 20, 30));
    await programarPreguntas(22, null);
    await programarPreguntas(18, null);
    expect(mockAgenda.has('pregunta-2026-12-22')).toBe(false);
  });
  it('responder de madrugada la de anoche no calla la de esta noche', async () => {
    jest.setSystemTime(new Date(2026, 11, 22, 0, 30));
    await programarPreguntas(20, '2026-12-21');
    expect(mockAgenda.has('pregunta-2026-12-22')).toBe(true);
  });
  it('apagar la pregunta no toca el check-in ni los hábitos', async () => {
    await scheduleCheckinReminder(1);
    await programarPreguntas(20, null);
    await cancelarPreguntas();
    expect(preguntas()).toHaveLength(0);
    expect(await hayRecordatorioCheckin()).toBe(true);
  });
});
