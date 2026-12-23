/** El registro central: todo lo que pasa por el store queda guardado una sola vez. */
import { act, render, waitFor } from '@testing-library/react-native';
import React from 'react';

const mockGuardar = jest.fn().mockResolvedValue(undefined);
const mockDisco: Record<string, unknown> = {};
jest.mock('@/hooks/use-lifeflow', () => ({
  useLifeFlow: () => ({ saveWellnessSession: mockGuardar, userId: 'u1', isLoaded: true }),
}));
jest.mock('@/storage/local', () => ({
  readLocal: async (k: string) => mockDisco[k] ?? null,
  writeLocal: async (k: string, v: unknown) => { mockDisco[k] = v; },
  removeLocal: async (k: string) => { delete mockDisco[k]; },
}));

import { RegistroPracticas } from '@/components/RegistroPracticas';
import { useWellnessStore } from '@/store/wellnessStore';

const st = () => useWellnessStore.getState();
const CLAVE = 'practica:enCurso';

beforeEach(() => { mockGuardar.mockClear(); delete mockDisco[CLAVE]; });

describe('RegistroPracticas', () => {
  it('guarda al parar antes de tiempo, una sola vez, y limpia la copia', async () => {
    const r = render(<RegistroPracticas />);
    act(() => { st().startSession({ type: 'sleep', sessionName: 'Lluvia', targetSeconds: 600, metadata: { sleepId: 'x' } }); st().setElapsed(45); });
    await waitFor(() => expect(mockDisco[CLAVE]).toBeTruthy());
    act(() => { st().stopSession(); st().stopSession(); });
    expect(mockGuardar).toHaveBeenCalledTimes(1);
    expect(mockGuardar.mock.calls[0][0]).toMatchObject({ type: 'sleep', durationSeconds: 45, metadata: { sleepId: 'x', completed: false } });
    await waitFor(() => expect(mockDisco[CLAVE]).toBeUndefined());
    r.unmount();
  });

  it('empezar otra práctica guarda la que iba', () => {
    const r = render(<RegistroPracticas />);
    act(() => { st().startSession({ type: 'binaural', sessionName: 'Foco' }); st().setElapsed(30); st().startSession({ type: 'breathing', sessionName: 'Caja' }); });
    expect(mockGuardar).toHaveBeenCalledTimes(1);
    expect(mockGuardar.mock.calls[0][0]).toMatchObject({ sessionName: 'Foco', durationSeconds: 30 });
    act(() => st().stopSession());
    r.unmount();
  });

  it('si la app se cerró a la mitad, al volver guarda lo hecho', async () => {
    const practica = { type: 'meditation', sessionName: 'Calma', elapsedSeconds: 120, targetSeconds: 600, startedAt: 111 };
    mockDisco[CLAVE] = { uid: 'u1', en: Date.parse('2026-12-21T10:00:00Z'), practica };
    const r = render(<RegistroPracticas />);
    await waitFor(() => expect(mockGuardar).toHaveBeenCalledTimes(1));
    expect(mockGuardar.mock.calls[0][0]).toMatchObject({ id: 'ws-111', durationSeconds: 120, completedAt: '2026-12-21T10:00:00.000Z' });
    expect(mockDisco[CLAVE]).toBeUndefined();
    r.unmount();
  });

  it('no guarda a mi nombre la práctica de otra cuenta', async () => {
    mockDisco[CLAVE] = { uid: 'u2', en: 1, practica: { type: 'meditation', sessionName: 'x', elapsedSeconds: 99, targetSeconds: 0, startedAt: 5 } };
    const r = render(<RegistroPracticas />);
    await act(async () => { await Promise.resolve(); });
    expect(mockGuardar).not.toHaveBeenCalled();
    r.unmount();
  });
});