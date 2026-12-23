/**
 * offlineQueue — flushQueue con fallback 42P10: si el upsert con onConflict
 * falla porque la BD no tiene árbitro (índice ausente/parcial), reintenta como
 * insert simple para que el dato no quede atascado para siempre.
 */
const mockStore: Record<string, unknown> = {};
jest.mock('@/storage/local', () => ({
  readLocal: jest.fn(async (k: string) => mockStore[k] ?? null),
  writeLocal: jest.fn(async (k: string, v: unknown) => { mockStore[k] = v; }),
}));

const mockUpsert = jest.fn();
const mockInsert = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: { from: () => ({ upsert: mockUpsert, insert: mockInsert }) },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { conPendientes, enqueueWrite, flushQueue, initOfflineFlush, pendientesDe } = require('@/lib/offlineQueue');

const QUEUE = 'offline_queue_v1';
const item = {
  table: 'mentor_messages',
  payload: { user_id: 'u1', role: 'user', content: 'hola', client_id: 'c1' },
  onConflict: 'user_id,client_id',
};

beforeEach(() => {
  delete mockStore[QUEUE];
  mockUpsert.mockReset();
  mockInsert.mockReset();
});

describe('flushQueue', () => {
  it('upsert OK → la cola queda vacía', async () => {
    await enqueueWrite(item);
    mockUpsert.mockResolvedValue({ error: null });
    await flushQueue();
    expect(mockStore[QUEUE]).toEqual([]);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('42P10 (sin árbitro ON CONFLICT) → cae a insert simple y drena', async () => {
    await enqueueWrite(item);
    mockUpsert.mockResolvedValue({
      error: { message: 'there is no unique or exclusion constraint matching the ON CONFLICT specification' },
    });
    mockInsert.mockResolvedValue({ error: null });
    await flushQueue();
    expect(mockInsert).toHaveBeenCalledWith(item.payload);
    expect(mockStore[QUEUE]).toEqual([]);
  });

  it('42P10 y el insert también falla → el ítem se conserva', async () => {
    await enqueueWrite(item);
    mockUpsert.mockResolvedValue({ error: { message: '42P10' } });
    mockInsert.mockResolvedValue({ error: { message: 'rls denied' } });
    await flushQueue();
    expect((mockStore[QUEUE] as unknown[]).length).toBe(1);
  });

  it('error distinto (p.ej. red) → conserva el ítem sin intentar insert', async () => {
    await enqueueWrite(item);
    mockUpsert.mockResolvedValue({ error: { message: 'fetch failed' } });
    await flushQueue();
    expect(mockInsert).not.toHaveBeenCalled();
    expect((mockStore[QUEUE] as unknown[]).length).toBe(1);
  });

  it('lo que se encola mientras se está subiendo no se pierde', async () => {
    await enqueueWrite(item);
    mockUpsert.mockImplementationOnce(async () => {
      await enqueueWrite({ ...item, payload: { ...item.payload, client_id: 'c2' } });
      return { error: null };
    });
    await flushQueue();
    const cola = mockStore[QUEUE] as { payload: { client_id: string } }[];
    expect(cola.map((q) => q.payload.client_id)).toEqual(['c2']);
  });

  it('dos cambios a la misma fila se suman, no se pisan', async () => {
    const perfil = { table: 'user_profiles', onConflict: 'user_id' };
    await enqueueWrite({ ...perfil, payload: { user_id: 'u1', name: 'Ana', purpose: 'norte' } });
    await enqueueWrite({ ...perfil, payload: { user_id: 'u1', name: 'Ana María' } });
    const cola = mockStore[QUEUE] as { payload: unknown }[];
    expect(cola).toHaveLength(1);
    expect(cola[0].payload).toEqual({ user_id: 'u1', name: 'Ana María', purpose: 'norte' });
  });
});

describe('lo pendiente se sigue viendo al reabrir', () => {
  const checkin = (date: string, energy: number, user_id = 'u1') =>
    ({ table: 'daily_checkins', payload: { user_id, date, energy }, onConflict: 'user_id,date' });

  it('suma lo que falta, corrige lo que ya estaba e ignora a otra persona', async () => {
    await enqueueWrite(checkin('2026-12-22', 9));
    await enqueueWrite(checkin('2026-12-21', 7));
    await enqueueWrite(checkin('2026-12-20', 1, 'otra'));
    const cola = await pendientesDe('u1');
    const filas = conPendientes([{ id: 'a', user_id: 'u1', date: '2026-12-21', energy: 3 }], cola, 'daily_checkins');
    expect(filas.map((f: { date: string; energy: number }) => [f.date, f.energy])).toEqual([['2026-12-21', 7], ['2026-12-22', 9]]);
    expect(conPendientes([], cola, 'lesson_tasks')).toEqual([]);
  });
});

describe('initOfflineFlush', () => {
  it('reintenta solo cada minuto, sin reabrir la app', async () => {
    jest.useFakeTimers();
    try {
      await enqueueWrite(item);
      mockUpsert.mockResolvedValueOnce({ error: { message: 'fetch failed' } }).mockResolvedValue({ error: null });
      const parar = initOfflineFlush();
      await jest.advanceTimersByTimeAsync(0);
      expect((mockStore[QUEUE] as unknown[]).length).toBe(1);
      await jest.advanceTimersByTimeAsync(60_000);
      expect(mockStore[QUEUE]).toEqual([]);
      parar();
    } finally {
      jest.useRealTimers();
    }
  });
});
