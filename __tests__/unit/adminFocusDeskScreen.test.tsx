/**
 * Render del panel del equipo: Hoy (una decisión a la vez) y la ficha de un
 * cliente. IO mockeado; la lógica de armado (boardLogic, flujoLogic) es la real.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@/hooks/use-lifeflow', () => ({ useLifeFlow: () => ({ userId: 'admin1', state: { profile: { name: 'Coach' } } }) }));
jest.mock('@/lib/mentorExecution', () => ({
  fetchExecutionDashboard: jest.fn().mockResolvedValue([]),
  fetchUserExecution: jest.fn().mockResolvedValue({ tasks: [], scores: null, reviews: [], prep: null }),
  updateTask: jest.fn().mockResolvedValue(true),
}));
jest.mock('@/lib/admin/queries', () => ({
  fetchMentorBoard: jest.fn().mockResolvedValue([
    { user_id: 'u1', name: 'Ana', protocol_start_date: null, mentor_id: null, last_checkin: null, sessions: 0, last_session_at: null },
  ]),
  fetchAllMemberships: jest.fn().mockResolvedValue([]),
  countPendingReports: jest.fn().mockResolvedValue(1),
  fetchLoHablado: jest.fn().mockResolvedValue({ temas: { semana: [], mes: [], anio: [] }, sesiones: [], nombres: {} }),
  fetchUserDetail: jest.fn().mockResolvedValue({ id: 'u1', name: 'Ana Ruiz', email: 'a@b.co', created_at: '', memberships: [] }),
  fetchUserMentorship: jest.fn().mockResolvedValue({
    sessions: [{ id: 's1', week: 3, session_date: '2026-12-10', notes: 'Hablamos', action_plan: [{ text: 'Llamar al socio', source: 'auto' }], created_at: '2026-12-10', client_id: null }],
    tasks: [],
  }),
  fetchUserCheckIns: jest.fn().mockResolvedValue([]),
  fetchMentorAssignments: jest.fn().mockResolvedValue([]),
  fetchMentorsList: jest.fn().mockResolvedValue([]),
}));
jest.mock('@/lib/admin/contenido', () => ({ fetchPiezas: jest.fn().mockResolvedValue([]) }));
jest.mock('@/lib/admin/ventas', () => ({ fetchVentas: jest.fn().mockResolvedValue({ campanas: [], llamadas: [], cuotas: [], programas: [], contratos: [], plantilla: null }) }));
jest.mock('@/lib/memory', () => ({
  fetchMemoryProfile: jest.fn().mockResolvedValue({ preferred_language_style: 'Directo y corto.' }),
  fetchAdminBriefing: jest.fn().mockResolvedValue(null), fetchAdminNotes: jest.fn().mockResolvedValue([]),
  fetchLatestSummaries: jest.fn().mockResolvedValue([]), fetchSessionDigests: jest.fn().mockResolvedValue([]),
  addAdminNote: jest.fn(), insertSummary: jest.fn(), upsertSessionDigest: jest.fn(),
}));
jest.mock('@/lib/plaud', () => ({
  fetchPlaudImports: jest.fn().mockResolvedValue([]), porUbicar: () => [], porAprobarFicha: () => [], fetchTranscriptOfSession: jest.fn().mockResolvedValue(null),
}));
jest.mock('@/lib/admin/actions', () => ({ adminUpdateActionPlan: jest.fn().mockResolvedValue({ success: true }) }));
jest.mock('@/lib/admin/niveles', () => ({}));
jest.mock('@/lib/admin/puertas', () => ({}));
jest.mock('@/components/admin/TrackingCalendar', () => ({ TrackingCalendar: () => null }));
jest.mock('@/components/memory', () => ({ AdminNotesCard: () => null, ConversationTimeline: () => null }));

/* eslint-disable @typescript-eslint/no-require-imports */
const HoyScreen = require('@/app/admin/index').default;
const ClienteScreen = require('@/app/admin/cliente/[id]').default;
const { AdminRoleProvider } = require('@/hooks/use-admin-role');
const { adminUpdateActionPlan } = require('@/lib/admin/actions');
/* eslint-enable @typescript-eslint/no-require-imports */

describe('Hoy', () => {
  it('una decisión a la vez; dejarla pasa a la siguiente y al final se acaba', async () => {
    render(<AdminRoleProvider role="admin" fullPanel><HoyScreen /></AdminRoleProvider>);
    await waitFor(() => expect(screen.getByText(/Ana\.$/)).toBeTruthy());
    expect(screen.queryByText('Alguien reportó una publicación.')).toBeNull();
    fireEvent.press(screen.getByText('Dejar para después (1 de 2)'));
    expect(screen.getByText('Alguien reportó una publicación.')).toBeTruthy();
    fireEvent.press(screen.getByText('Dejar para después (2 de 2)'));
    expect(screen.getByText('Eso era todo por hoy.')).toBeTruthy();
  });
});

describe('Cliente', () => {
  it('la portada dice cómo hablarle y lleva a preparar', async () => {
    mockParams = { id: 'u1' };
    render(<AdminRoleProvider role="admin" fullPanel><ClienteScreen /></AdminRoleProvider>);
    await waitFor(() => expect(screen.getByText('Ana Ruiz.')).toBeTruthy());
    expect(screen.getByText('Directo y corto.')).toBeTruthy();
    fireEvent.press(screen.getByText('PREPARAR LA MENTORÍA'));
    expect(mockPush).toHaveBeenCalledWith('/admin/cliente/u1?v=prep');
  });

  it('la ficha muestra lo que falta y aprobarla confirma los acuerdos', async () => {
    mockParams = { id: 'u1', v: 'ficha', s: 's1', revisar: '1' };
    render(<AdminRoleProvider role="admin" fullPanel><ClienteScreen /></AdminRoleProvider>);
    await waitFor(() => expect(screen.getByText('Semana 3.')).toBeTruthy());
    expect(screen.getByText('Llamar al socio')).toBeTruthy();
    expect(screen.getAllByText('Por llenar').length).toBe(3);
    fireEvent.press(screen.getByText('APROBAR LA FICHA'));
    await waitFor(() => expect(screen.getByText('Listo.')).toBeTruthy());
    expect(adminUpdateActionPlan).toHaveBeenCalledWith(expect.objectContaining({
      sessionId: 's1', actionPlan: [expect.objectContaining({ text: 'Llamar al socio', source: 'manual' })],
    }));
  });

  it('a un mentor no se le finge que el cliente no registró', async () => {
    mockParams = { id: 'u1', v: 'como' };
    render(<AdminRoleProvider role="mentor"><ClienteScreen /></AdminRoleProvider>);
    await waitFor(() => expect(screen.getByText('Su registro diario es privado.')).toBeTruthy());
  });
});

it('la venta unida al cliente sale en Hoy y en su ficha; sin panel completo, en ninguna', async () => {
  const { fetchVentas } = jest.requireMock('@/lib/admin/ventas') as { fetchVentas: jest.Mock };
  fetchVentas.mockResolvedValue({
    campanas: [], programas: [], contratos: [], plantilla: null,
    llamadas: [{ id: 'v', cliente: 'Ana Ruiz', user_id: 'u1', asistio: 'si', oferta: true, resultado: 'cerro', vendido: 900, pagado: 400 }],
    cuotas: [{ id: 'q', call_id: 'v', nota: null, monto: 500, vence: '2026-01-10', responsable: null, pagada_at: null }],
  });
  const hoy = render(<AdminRoleProvider role="admin" fullPanel><HoyScreen /></AdminRoleProvider>);
  // Hoy recuerda lo que saltó la primera prueba: queda solo el cobro.
  expect(await screen.findByText('Cóbrale a Ana Ruiz.')).toBeTruthy();
  hoy.unmount();
  mockParams = { id: 'u1' };
  const ficha = render(<AdminRoleProvider role="admin" fullPanel><ClienteScreen /></AdminRoleProvider>);
  await waitFor(() => expect(screen.getByText('Debe 500 USD, tiene cuotas vencidas, sin contrato')).toBeTruthy());
  ficha.unmount();
  fetchVentas.mockClear();
  render(<AdminRoleProvider role="mentor"><ClienteScreen /></AdminRoleProvider>);
  await waitFor(() => expect(screen.getByText('Ana Ruiz.')).toBeTruthy());
  expect(screen.queryByText('Su compra')).toBeNull();
  expect(fetchVentas).not.toHaveBeenCalled();
});
