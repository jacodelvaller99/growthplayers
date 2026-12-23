/**
 * Render smoke test del Check-in (loop de pulido, iteración 5).
 * Monta mobile + desktop y verifica render sin throw. Incluye el
 * micro-ritual (Animated + timers) y el guard anti-doble-tap.
 */
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';

const mockSave = jest.fn().mockResolvedValue('synced');
let mockIsDesktop = false;

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn(), back: jest.fn() }),
  useFocusEffect: () => {},
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  selectionAsync: jest.fn().mockResolvedValue(undefined),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('@/context/ToastContext', () => ({ useToast: () => ({ showToast: jest.fn() }) }));
jest.mock('@/hooks/use-aviso-pregunta', () => ({ renovarAviso: jest.fn() }));
jest.mock('@/lib/analytics', () => ({ analytics: { checkinSubmit: jest.fn() } }));
jest.mock('@/hooks/use-breakpoint', () => ({
  useBreakpoint: () => ({ isDesktop: mockIsDesktop, isMobile: !mockIsDesktop, isTablet: false }),
}));
jest.mock('@/hooks/use-lifeflow', () => ({
  useLifeFlow: () => ({
    todayCheckIn: null,
    saveCheckIn: (...a: unknown[]) => mockSave(...a),
    saveWellnessSession: jest.fn().mockResolvedValue(undefined),
    protocolDay: 3,
    state: {
      checkIns: [], protocolStartDate: '2026-06-01', completedLessons: [], completedTasks: {}, wellnessSessions: [],
      profile: { name: 'Ana Ruiz', painPoint: '' }, northStar: { purpose: '', identity: '', dailyReminder: '' },
    },
  }),
}));
jest.mock('@/components/polaris', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const RN = require('react-native');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const R = require('react');
  const Wrap = ({ children }: { children?: React.ReactNode }) => R.createElement(RN.View, null, children);
  const Btn = ({ label, onPress }: { label?: string; onPress?: () => void }) =>
    R.createElement(RN.Text, { onPress }, label);
  return {
    AppHeader: Wrap,
    GoldAccentCard: Wrap,
    GoldDivider: () => R.createElement(RN.View),
    PremiumCard: Wrap,
    PremiumInput: (p: object) => R.createElement(RN.TextInput, p),
    PrimaryButton: Btn,
    ScaleSelector: () => R.createElement(RN.View),
    SecondaryButton: Btn,
    screen: {},
    useScreen: () => ({ root: {}, content: {} }),
  };
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const CheckInScreen = require('@/app/checkin').default;

describe('CheckInScreen — render smoke', () => {
  it('móvil renderiza sin throw', () => {
    mockIsDesktop = false;
    expect(() => render(<CheckInScreen />)).not.toThrow();
  });
  it('desktop renderiza sin throw', () => {
    mockIsDesktop = true;
    expect(() => render(<CheckInScreen />)).not.toThrow();
  });
});

describe('el check-in no contesta por el usuario', () => {
  // El invariante que faltaba cuando los deslizadores dejaron de venir
  // pre-rellenados en 7/7/4/7. Sin esto, cualquiera puede devolver los
  // defaults "para bajar la friccion" y el dato que alimenta a Norman, la
  // racha y el score soberano vuelve a ser ficcion sin que nada falle.
  it('abre sin valores puestos: no se puede guardar y no hay lectura', () => {
    mockIsDesktop = false;
    const { queryByText } = render(<CheckInScreen />);
    // Una pregunta por pantalla: abre en la primera, sin respuesta elegida.
    expect(queryByText('1 / 4 · ENERGÍA')).not.toBeNull();
    expect(queryByText('TOCA O DESLIZA')).not.toBeNull();
    expect(queryByText('GUARDAR')).toBeNull();
    // Y la lectura de capacidad no existe hasta que existan los cuatro.
    expect(queryByText(/INDICE DE CAPACIDAD|ÍNDICE DE CAPACIDAD/)).toBeNull();
  });
});

describe('responder de punta a punta', () => {
  it('las cuatro respuestas se guardan en la escala de siempre (respuesta × 2)', async () => {
    mockIsDesktop = false;
    const s = render(<CheckInScreen />);
    const subir = () => fireEvent(s.getByRole('adjustable'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    for (const siguiente of ['SIGUIENTE', 'SIGUIENTE', 'SIGUIENTE', 'GUARDAR']) {
      // Sin responder, el botón no avanza.
      fireEvent.press(s.getByText(siguiente));
      expect(s.queryByText('TOCA O DESLIZA')).not.toBeNull();
      subir(); // primera respuesta: el centro (3)
      subir(); // y sube a 4
      fireEvent.press(s.getByText(siguiente));
    }
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect(mockSave.mock.calls[0][0]).toMatchObject({ energy: 8, clarity: 8, sleep: 8, stress: 8 });
    expect(await s.findByText('CHECK-IN GUARDADO')).toBeTruthy();
  });
});