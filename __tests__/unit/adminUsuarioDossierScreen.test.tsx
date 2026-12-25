/**
 * Render smoke test del DOSSIER admin (app/admin/usuarios/[id].tsx) — iteración 59.
 * Era el único outlier sin red de render (1364 líneas, ~20 imports pesados);
 * es la pantalla central del Acto 2 de la demo → merece el arnés.
 *
 * Estrategia: los barrels de tarjetas se mockean con un Proxy (cualquier export
 * = componente dummy que renderiza children); el IO se mockea con formas mínimas
 * degradables (el dossier real degrada a vacío por diseño). El test monta el
 * dossier COMPLETO post-carga (sale del spinner) sin throw.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

// ── Barrels de componentes: cualquier export = dummy que renderiza children ──
// jest exige factory inline → cada mock repite el mismo Proxy (via helper global).
/* eslint-disable @typescript-eslint/no-require-imports */
const barrelProxy = () => {
  const RN = require('react-native');
  const R = require('react');
  return new Proxy({}, {
    get: (_t, prop) => {
      if (prop === '__esModule') return true;
      const C = ({ children }: { children?: unknown }) => R.createElement(RN.View, null, children ?? null);
      return C;
    },
  });
};
// @ts-expect-error — helper compartido para los factories inline (jest hoisting)
globalThis.__barrelProxy = barrelProxy;
jest.mock('@/components/admin-activity', () => (globalThis as never as { __barrelProxy: () => object }).__barrelProxy());
jest.mock('@/components/memory', () => (globalThis as never as { __barrelProxy: () => object }).__barrelProxy());
jest.mock('@/components/mentor-execution', () => (globalThis as never as { __barrelProxy: () => object }).__barrelProxy());
jest.mock('@/components/biometric', () => (globalThis as never as { __barrelProxy: () => object }).__barrelProxy());
jest.mock('@/components/coach-intelligence', () => (globalThis as never as { __barrelProxy: () => object }).__barrelProxy());
jest.mock('@/components/admin-decision', () => (globalThis as never as { __barrelProxy: () => object }).__barrelProxy());
/* eslint-enable @typescript-eslint/no-require-imports */
jest.mock('@/components/polaris', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const RN = require('react-native');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const R = require('react');
  const V = ({ children }: { children?: unknown }) => R.createElement(RN.View, null, children ?? null);
  return {
    GoldAccentCard: V, GoldDivider: () => R.createElement(RN.View), PremiumCard: V, StatusPill: () => R.createElement(RN.View),
    useScreen: () => ({ root: {}, content: {} }),
  };
});

// ── Router / contexto ─────────────────────────────────────────────────────────
const mockPush = jest.fn();
const mockAlerta = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: mockPush }),
  useLocalSearchParams: () => ({ id: 'u1' }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/hooks/use-lifeflow', () => ({ useLifeFlow: () => ({ userId: 'admin-1' }) }));

// ── IO: formas mínimas degradables ────────────────────────────────────────────
jest.mock('@/lib/admin/queries', () => ({
  fetchUserDetail: jest.fn().mockResolvedValue({
    id: 'u1', email: 'ana@x.com', name: 'Ana', role: 'Aprendiz', created_at: '2026-06-01',
    subscription_tier: 'premium', sovereign_score: 640, streak: 4,
    memberships: [], course_access: [],
  }),
  fetchUserEvents: jest.fn().mockResolvedValue([]),
  fetchMentorConversations: jest.fn().mockResolvedValue([]),
  fetchUserCheckIns: jest.fn().mockResolvedValue([]),
  fetchUserMentorship: jest.fn().mockResolvedValue({ sessions: [], tasks: [], notes: [] }),
  fetchUserAuditLog: jest.fn().mockResolvedValue([]),
  fetchUserMemory: jest.fn().mockResolvedValue({ profile: null, summaries: [], briefing: null, notes: [] }),
  fetchUserActivityBundle: jest.fn().mockResolvedValue({
    habits: [], habitLogs: [], fasting: [], body: [], nutrition: [], supplements: [],
    wellnessSessions: [], journal: [], posts: [], comments: [], dmMeta: null,
  }),
}));
jest.mock('@/lib/confrontation', () => ({
  fetchConfrontationItems: jest.fn().mockResolvedValue([]),
  dismissConfrontation: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@/lib/memory', () => ({
  addAdminNote: jest.fn().mockResolvedValue(undefined),
  fetchSessionDigests: jest.fn().mockResolvedValue([]),
}));
jest.mock('@/lib/mentorExecution', () => ({
  fetchUserExecution: jest.fn().mockResolvedValue({ tasks: [], reviews: [], scores: null, interventions: [], prep: null }),
  submitReview: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@/lib/biometric', () => ({
  fetchBiometricSnapshot: jest.fn().mockResolvedValue({ insight: null, series: [], connection: null, connections: [] }),
}));
jest.mock('@/components/admin/UsoDeLaApp', () => ({ UsoDeLaApp: () => null }));
jest.mock('@/components/admin/TrackingCalendar', () => ({ TrackingCalendar: () => null }));
jest.mock('@/lib/confirm', () => ({ showAlert: (...a: unknown[]) => mockAlerta(...a) }));
jest.mock('@/lib/coachIntelligence', () => ({
  fetchCoachIntelligence: jest.fn().mockResolvedValue({ ci: null }),
}));
jest.mock('@/lib/weekly-session-generator', () => ({
  generateWeeklySessionIfNeeded: jest.fn().mockResolvedValue({ created: false }),
}));
jest.mock('@/lib/admin/actions', () => ({
  deactivateMembership: jest.fn().mockResolvedValue({ success: true }),
  recalculateUserMLAction: jest.fn().mockResolvedValue({ success: true }),
  sendMessageAsNorman: jest.fn().mockResolvedValue({ success: true }),
  setUserRole: jest.fn().mockResolvedValue({ success: true }),
  updateUserProfile: jest.fn().mockResolvedValue({ success: true }),
  APP_ROLE_LABEL: { member: 'Miembro', admin: 'Admin' },
}));
jest.mock('@/constants/subscriptions', () => ({
  getTierColor: (t: string) => (t === 'premium' ? '#FFC804' : '#888888'),
  getTierLabel: (t: string) => t,
}));
jest.mock('@/lib/supabase', () => {
  const makeChain = () => {
    const c: Record<string, unknown> = {};
    for (const m of ['from', 'select', 'eq', 'in', 'order', 'limit', 'update', 'insert', 'maybeSingle', 'single', 'profiles']) c[m] = () => c;
    c.then = (resolve: (v: unknown) => unknown) => Promise.resolve({ data: null, error: null }).then(resolve);
    return c;
  };
  return { supabase: makeChain(), intel: makeChain(), db: makeChain() };
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const DossierScreen = require('@/app/admin/usuarios/[id]').default;

describe('Dossier admin usuarios/[id] — render smoke', () => {
  it('monta el dossier completo post-carga (11 fetches) sin throw', async () => {
    render(<DossierScreen />);
    // 'Ana' (nombre del detalle) solo aparece cuando salió del spinner y pintó el dossier.
    await waitFor(() => expect(screen.getAllByText(/Ana/).length).toBeGreaterThan(0), { timeout: 5000 });
  });

  /** Abre todo lo plegado, también lo que está dentro de otro pliegue. */
  const abrirTodo = () => {
    for (let vuelta = 0; vuelta < 4; vuelta++) {
      const cerrados = screen.getAllByRole('button').filter((b) => b.props.accessibilityState?.expanded === false);
      cerrados.forEach((b) => fireEvent.press(b));
    }
  };

  it('no perdió ninguna función al plegarse', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const q = require('@/lib/admin/queries');
    q.fetchUserDetail.mockResolvedValueOnce({
      id: 'u1', email: 'ana@x.com', name: 'Ana', role: 'Aprendiz', created_at: '2026-06-01', biometric_provider: 'oura', biometric_hrv_ms: 41,
      memberships: [{ id: 'm1', product: 'premium', status: 'active', activated_at: '2026-06-01', expires_at: null, price_paid: 900, currency: 'USD' }],
      course_access: [{ id: 'c1', course_id: 'guerrero_mentalidad', expires_at: null }],
    });
    q.fetchUserMentorship.mockResolvedValueOnce({ sessions: [{ id: 's1', week: 2, notes: 'Habló de su equipo', action_plan: ['Llamar a su socio'], session_date: '2026-06-10', created_at: '2026-06-10' }], tasks: [{ id: 't1', title: 'Escribir la oferta', completed: false, week: 2 }] });
    q.fetchMentorConversations.mockResolvedValueOnce([{ id: 'x', role: 'user', content: '¿Cómo delego?', created_at: '2026-06-11T10:00:00Z' }]);
    render(<DossierScreen />);
    await screen.findByText('TOMAR NOTAS');
    abrirTodo();
    ['Habló de su equipo', 'Llamar a su socio', 'Escribir la oferta', 'guerrero mentalidad', '41 ms', 'Agregarla a su plan', 'Que Norman arme el plan',
      'Borrar esta sesión', 'Enviar el mensaje', 'Calcular de nuevo', 'Generar la de esta semana', 'Su nivel', 'Su permiso', 'Contraseña y acceso',
      'Cambiar su nombre o etiqueta', 'Desactivar premium', 'Activar o cambiar una membresía',
    ].forEach((t) => expect(screen.getAllByText(t).length).toBeGreaterThan(0));
    expect(screen.getAllByText('¿Cómo delego?')).toHaveLength(2);
    expect(screen.getByText(/Pagó 900 USD/)).toBeTruthy();
    fireEvent.press(screen.getByText('Borrar esta sesión'));
    expect(mockAlerta).toHaveBeenCalledWith('Borrar sesión', expect.any(String), expect.any(Array));
    fireEvent.press(screen.getByText('Su nivel'));
    expect(mockPush).toHaveBeenCalledWith('/admin/cliente/u1?v=nivel');
  });

  it('si no carga lo dice y deja reintentar', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('@/lib/admin/queries').fetchUserDetail.mockResolvedValueOnce(null);
    render(<DossierScreen />);
    const boton = await screen.findByText('INTENTAR DE NUEVO');
  await act(async () => { fireEvent.press(boton); });
    expect(await screen.findByText('Ana.')).toBeTruthy();
  });
});
