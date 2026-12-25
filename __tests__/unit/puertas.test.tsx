/** Puertas y Avalon: qué se cierra, qué se dice del historial, las cuentas de los 21 días y la pantalla. Datos inventados. */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

import { cerradaEn, diaDelReto, diasCompletos, leerCambio, puertaDeRuta, type DiaDeVictorias, type Puerta } from '@/lib/puertasLogic';
import { localDateKey } from '@/lib/utils';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/hooks/use-lifeflow', () => ({ useLifeFlow: () => ({ userId: 'yo' }) }));
let mockPuertas: { puertas: Puerta[] | null; falla: boolean; leer: () => Promise<void> };
jest.mock('@/hooks/use-puertas', () => ({ usePuertas: () => mockPuertas }));
const mockPedir = jest.fn(); const mockMarcar = jest.fn(); const mockReto = jest.fn(); const mockSolicitud = jest.fn();
jest.mock('@/lib/puertas', () => ({
  miSolicitud: () => mockSolicitud(), pedirEntrada: (...a: unknown[]) => mockPedir(...a), marcarVictoria: (...a: unknown[]) => mockMarcar(...a),
  fetchReto: () => mockReto(), fetchGrupo: async () => [], fetchSala: async () => null, compartirAvance: jest.fn(),
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const AvalonScreen = require('@/app/avalon/index').default;

const p = (id: string, abierta: boolean): Puerta => ({ id, nombre: id, abierta, pide_entrada: false });
const dia = (d: string, todo = true): DiaDeVictorias => ({ dia: d, fisica: true, mental: true, espiritual: todo });

describe('qué puerta cuida cada ruta', () => {
  it.each([['/bienestar/sueno', 'bienestar'], ['/bienestar/comunidad', 'comunidad'], ['/comunidad/chat/1', 'comunidad'], ['/mentor', 'norman'], ['/mentoria', 'mentoria'],
    ['/lesson/3', 'programa'], ['/checkin', null], ['/perfil/ajustes', null], ['/admin/comunidad', null], ['/avalon', null]])('%s → %s', (ruta, id) => {
    expect(puertaDeRuta(ruta)).toBe(id);
  });
  it('solo cierra lo que la base dijo que está cerrado; sin lectura no cierra nada', () => {
    expect(cerradaEn('/bienestar', [p('bienestar', false)])?.id).toBe('bienestar');
    expect(cerradaEn('/bienestar', [p('bienestar', true)])).toBeNull();
    expect(cerradaEn('/bienestar', null)).toBeNull();
  });
});

describe('el historial, en una frase', () => {
  it('dice qué cambió', () => {
    const n = { avalon: 'Avalon' };
    expect(leerCambio({ action: 'acceso_access_door_people', metadata: { despues: { door_id: 'avalon', abierta: true } } }, n)).toBe('Avalon: abierta para esta persona');
    expect(leerCambio({ action: 'acceso_access_door_people', metadata: { antes: { door_id: 'avalon', abierta: true } } }, n)).toBe('Avalon: vuelve a la regla general');
    expect(leerCambio({ action: 'acceso_profiles', metadata: { antes: { is_mentor: false }, despues: { is_mentor: true } } })).toBe('Mentor: sí');
    expect(leerCambio({ action: 'set_user_role' })).toBeNull();
  });
});

describe('los 21 días', () => {
  it('el primer día es el 1', () => { expect([diaDelReto('2026-12-24', '2026-12-24'), diaDelReto('2026-12-24', '2027-01-13')]).toEqual([1, 21]); });
  it('cuentan solo los días con las tres, dentro del reto', () => {
    expect(diasCompletos([dia('2026-12-23'), dia('2026-12-24'), dia('2026-12-25', false), dia('2027-01-13'), dia('2027-01-14')], '2026-12-24')).toBe(2);
  });
});

describe('la pantalla', () => {
  beforeEach(() => { jest.clearAllMocks(); mockPuertas = { puertas: [p('avalon', true)], falla: false, leer: jest.fn() }; });
  it('afuera: pide las tres respuestas antes de enviar', async () => {
    mockPuertas.puertas = [p('avalon', false)]; mockSolicitud.mockResolvedValue(null); mockPedir.mockResolvedValue(undefined);
    render(<AvalonScreen />);
    fireEvent.press(await screen.findByText('PEDIR ENTRADA'));
    expect(mockPedir).not.toHaveBeenCalled();
    screen.getAllByPlaceholderText('Con tus palabras').forEach((x) => fireEvent.changeText(x, 'Mi equipo'));
    await act(async () => { fireEvent.press(screen.getByText('PEDIR ENTRADA')); });
    expect(mockPedir.mock.calls[0][1]).toHaveLength(3);
    expect(screen.getByText('Ya la recibimos.')).toBeTruthy();
  });
  it('adentro: si no se guardó, la desmarca y lo dice', async () => {
    mockReto.mockResolvedValue({ inicio: localDateKey(new Date()), comparte: false, dias: [] }); mockMarcar.mockRejectedValue(new Error('red'));
    render(<AvalonScreen />);
    const fisica = await screen.findByLabelText(/Física/);
    await act(async () => { fireEvent.press(fisica); });
    expect(screen.getByText('No se guardó. Inténtalo de nuevo.')).toBeTruthy();
    expect(screen.getByLabelText(/Física/).props.accessibilityState.checked).toBe(false);
  });
  it('si no se pudo leer, no dice que está cerrada', () => {
    mockPuertas = { puertas: null, falla: true, leer: jest.fn() };
    render(<AvalonScreen />);
    expect(screen.getByText('No pudimos abrirlo.')).toBeTruthy();
  });
});
