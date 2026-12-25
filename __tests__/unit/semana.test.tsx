/** La semana: la clase del lunes solo manda conteos, y un fallo nunca se lee como «no hay nada». Datos inventados. */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));
const mockLeer = jest.fn(); const mockIA = jest.fn();
jest.mock('@/lib/admin/queries', () => ({
  leerResumenes: () => mockLeer(),
  fetchUsers: async () => ['a', 'b', 'c'].map((id) => ({ id, name: `Persona ${id}`, email: `${id}@correo.co`, subscription_tier: 'premium' })),
}));
jest.mock('@/lib/mentorExecution', () => ({ fetchExecutionDashboard: async () => [{ user_id: 'a', overdue: 2 }] }));
jest.mock('@/lib/memorySummarizer', () => ({ makeMinimalContext: () => ({}) }));
jest.mock('@/lib/mentor', () => ({ streamMentorResponse: (...a: unknown[]) => mockIA(...a) }));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Semana = require('@/app/admin/semana').default;

const fila = (user_id: string, topic: string) => ({
  user_id, source_type: 'plaud', summary: 'Contó algo privado de su socio', key_topics: [topic], created_at: new Date().toISOString(),
});

it('la clase manda conteos, nunca un resumen', async () => {
  mockLeer.mockResolvedValue([fila('a', 'Dinero'), fila('b', 'Dinero'), fila('c', 'Dinero'), fila('a', 'Familia y pareja')]);
  mockIA.mockImplementation(async (_c, _p, _h, dar: (t: string) => void) => { dar('Tema: dinero'); });
  render(<Semana />);
  const boton = await screen.findByText('PREPARAR LA CLASE DEL LUNES');
  await act(async () => { fireEvent.press(boton); });
  expect(mockIA.mock.calls[0][1]).toContain('Dinero 3');
  expect(mockIA.mock.calls[0][1]).not.toMatch(/privado|socio|Familia|Persona/);
  expect(screen.getByText('Tema: dinero')).toBeTruthy();
});

it('con menos de tres personas no hay clase', async () => {
  mockLeer.mockResolvedValue([fila('a', 'Dinero'), fila('b', 'Dinero')]);
  render(<Semana />);
  expect(await screen.findByText(/necesita un tema que compartan 3 personas/)).toBeTruthy();
  expect(screen.queryByText('PREPARAR LA CLASE DEL LUNES')).toBeNull();
});

it('si no se pudo leer, lo dice', async () => {
  mockLeer.mockRejectedValue(new Error('red'));
  render(<Semana />);
  expect(await screen.findByText('No pudimos leer la semana.')).toBeTruthy();
});
