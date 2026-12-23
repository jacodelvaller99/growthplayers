/** Lo escrito queda en el equipo antes de tocar la red, y la apuesta nunca la pisa una copia vieja. */
const mockLocal = new Map<string, unknown>();
let mockRed = true;
const mockBase = new Map<string, Record<string, unknown>>();
jest.mock('@/storage/local', () => ({
  readLocal: jest.fn(async (k: string) => mockLocal.get(k) ?? null),
  writeLocal: jest.fn(async (k: string, v: unknown) => { mockLocal.set(k, JSON.parse(JSON.stringify(v))); }),
}));
jest.mock('@/lib/observability', () => ({ logSilentError: jest.fn() }));
jest.mock('@/lib/supabase', () => {
  const upsert = async (f: Record<string, unknown>) => {
    if (!mockRed) return { error: { message: 'Failed to fetch' } };
    mockBase.set(f.id as string, { ...mockBase.get(f.id as string), ...f });
    return { error: null };
  };
  const limit = async () => (mockRed ? { data: [...mockBase.values()], error: null } : { data: null, error: { message: 'Failed to fetch' } });
  const cadena = { eq: () => cadena, order: () => cadena, limit };
  const tabla = { upsert, insert: upsert, select: () => cadena };
  return { supabase: { from: () => tabla }, bio: { reflections: () => tabla } };
});

import { guardarEntrada, leerEntradas, marcarRespondida, ultimaRespondida } from '@/lib/metacognicion';
import type { Entrada } from '@/lib/metacognicionLogic';
import { flushQueue } from '@/lib/offlineQueue';

const e: Entrada = { id: 'a', title: '¿?', content: 'algo', created_at: '2026-12-22T20:00:00.000Z', energy_tag: null, linked_metric_date: null };
const asentar = async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve(); };
beforeEach(() => { mockLocal.clear(); mockBase.clear(); mockRed = true; });

it('responder tarde la de ayer no borra que hoy ya respondió', async () => {
  await marcarRespondida('u', '2026-12-22');
  await marcarRespondida('u', '2026-12-21');
  expect(await ultimaRespondida('u')).toBe('2026-12-22');
  expect(await ultimaRespondida('otra')).toBeNull();
});
it('con red llega a la base y no queda nada pendiente', async () => {
  await guardarEntrada('u', e);
  await asentar(); await flushQueue();
  expect(mockBase.get('a')).toMatchObject({ content: 'algo', user_id: 'u', entry_type: 'freeform' });
  expect((await leerEntradas('u')).entradas).toHaveLength(1);
});
it('sin red se sigue viendo, y al volver sube con la apuesta puesta', async () => {
  mockRed = false;
  await guardarEntrada('u', e);
  await asentar();
  expect(await leerEntradas('u')).toMatchObject({ completo: false, entradas: [{ content: 'algo' }] });
  mockRed = true;
  await guardarEntrada('u', { ...e, energy_tag: 'high', linked_metric_date: '2026-12-23' });
  await asentar(); await flushQueue(); await asentar(); await flushQueue();
  expect(mockBase.get('a')).toMatchObject({ energy_tag: 'high', linked_metric_date: '2026-12-23' });
  expect(mockBase.size).toBe(1);
});
