/** Aprobar una grabación: el mentor pone el tercer lado y solo entonces se guarda. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: mockReplace }),
  useLocalSearchParams: () => ({ id: 'g1' }),
}));
jest.mock('@/lib/admin/queries', () => ({ fetchUsers: jest.fn().mockResolvedValue([{ id: 'u1', name: 'Ana Ruiz', email: 'a@b.co' }]) }));
jest.mock('@/lib/plaud', () => ({
  assignPlaudImport: jest.fn(), ignorePlaudImport: jest.fn(),
  approvePlaudImport: jest.fn().mockResolvedValue({ ok: true, session_id: 's9' }),
  fetchPlaudImports: jest.fn().mockResolvedValue([{
    id: 'g1', status: 'ready', matched_user_id: 'u1', client_label: null,
    draft: {
      summary: 'Habló con su socio.', key_topics: [], commitments: ['Firmar el acuerdo'], questions: [], tone: '', focus: '',
      delicado: ['Salud de su hermana'],
      anteriores: [
        { texto: 'Llamar al socio', dijo: true, hizo: true, sesion: 's1', indice: 0 },
        { texto: 'Dormir temprano', dijo: true, hizo: false, sesion: 's1', indice: 1 },
        { texto: 'Soltar los pedidos', dijo: false, hizo: false, sesion: 's1', indice: 2 },
      ],
    },
  }]),
}));

/* eslint-disable @typescript-eslint/no-require-imports */
const GrabacionScreen = require('@/app/admin/grabacion/[id]').default;
const { approvePlaudImport } = require('@/lib/plaud');
const { cruzar } = require('@/lib/plaudLogic');
/* eslint-enable @typescript-eslint/no-require-imports */

it('muestra el cruce, deja fuera lo delicado y aprueba con lo que vio el mentor', async () => {
  render(<GrabacionScreen />);
  await waitFor(() => expect(screen.getByText('La sesión de Ana Ruiz.')).toBeTruthy());
  expect(screen.getByText('Lo dijo y lo marcó.')).toBeTruthy();
  expect(screen.queryByText('Soltar los pedidos')).toBeNull();
  expect(screen.queryByText(/hermana/)).toBeNull();
  expect(approvePlaudImport).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText('Dormir temprano'));
  fireEvent.press(screen.getByText('APROBAR LA FICHA'));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/admin/cliente/u1?v=ficha&s=s9'));
  expect(approvePlaudImport).toHaveBeenCalledWith('g1', {
    summary: 'Habló con su socio.', commitments: ['Firmar el acuerdo'], cumplidos: [0, 1],
  });
});

it('una contradicción nunca arranca dada por cierta', () => {
  expect(cruzar({ dijo: true, hizo: true }).visto).toBe(true);
  expect(cruzar({ dijo: true, hizo: false }).visto).toBe(false);
  expect(cruzar({ dijo: false, hizo: true }).visto).toBe(false);
  expect(cruzar({ dijo: false, hizo: false })).toBeNull();
});
