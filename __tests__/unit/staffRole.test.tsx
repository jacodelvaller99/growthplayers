/**
 * El botón ADMIN/CLIENTE no puede desaparecer por un arranque malo: ni un error
 * de red ni "perfil sin fila" (sesión a medio restaurar) cuentan como "no staff".
 */
import { renderHook, act } from '@testing-library/react-native';

let mockUserId: string | null = 'u1';
const mockMaybeSingle = jest.fn();
const mockDisk: Record<string, unknown> = {};

jest.mock('@/hooks/use-lifeflow', () => ({ useLifeFlow: () => ({ userId: mockUserId }) }));
jest.mock('@/lib/observability', () => ({ logSilentError: jest.fn() }));
jest.mock('@/storage/local', () => ({
  readLocalSync: (k: string) => mockDisk[k] ?? null,
  writeLocal: async (k: string, v: unknown) => { mockDisk[k] = v; },
}));
jest.mock('@/lib/supabase', () => ({
  intel: { profiles: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => mockMaybeSingle() }) }) }) },
}));

import { useStaffRole } from '@/hooks/useIsAdmin';

const ADMIN = { data: { is_admin: true, is_mentor: false }, error: null };
const flush = (ms = 0) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  jest.useFakeTimers();
  mockMaybeSingle.mockReset();
  Object.keys(mockDisk).forEach((k) => delete mockDisk[k]);
});
afterEach(() => jest.useRealTimers());

it.each([
  ['sin fila', () => Promise.resolve({ data: null, error: null })],
  ['error', () => Promise.resolve({ data: null, error: new Error('red') })],
  ['promesa rechazada', () => Promise.reject(new Error('red'))],
])('%s al arrancar: reintenta y el rol aparece', async (name, fail) => {
  mockUserId = `retry-${name}`;
  mockMaybeSingle.mockImplementationOnce(fail).mockResolvedValue(ADMIN);
  const { result } = renderHook(() => useStaffRole());
  await flush();
  expect(result.current.isAdmin).toBe(false);
  await flush(1500);
  expect(result.current.isAdmin).toBe(true);
});

it('sin red usa el último rol confirmado en el dispositivo', async () => {
  mockUserId = 'offline';
  mockDisk['staff-role-offline'] = { isAdmin: true, isMentor: false };
  mockMaybeSingle.mockResolvedValue({ data: null, error: new Error('red') });
  const { result } = renderHook(() => useStaffRole());
  expect(result.current.isAdmin).toBe(true);
  await flush(60000);
  expect(result.current.isAdmin).toBe(true);
});

it('una fila real que quita el rol sí lo quita', async () => {
  mockUserId = 'revocado';
  mockDisk['staff-role-revocado'] = { isAdmin: true, isMentor: false };
  mockMaybeSingle.mockResolvedValue({ data: { is_admin: false, is_mentor: false }, error: null });
  const { result } = renderHook(() => useStaffRole());
  await flush();
  expect(result.current.isAdmin).toBe(false);
  expect(mockDisk['staff-role-revocado']).toEqual({ isAdmin: false, isMentor: false });
});