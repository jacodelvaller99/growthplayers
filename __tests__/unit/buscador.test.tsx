/** Buscador y barra de arriba: escribir, elegir, y las salidas de crisis y «no lo encontré». */
import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockPath = '/mentoria';
jest.mock('expo-router', () => ({
  usePathname: () => mockPath,
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));
jest.mock('@/hooks/use-lifeflow', () => ({ useLifeFlow: () => ({ state: { completedLessons: [] } }) }));
jest.mock('@/components/ModeSwitch', () => ({ ModeSwitch: () => null }));
jest.mock('@/components/PolarisLogo', () => ({ PolarisLogo: () => null }));
jest.mock('@/components/auth/AccessFrame', () => ({ useDecorStarColor: () => 'gray' }));

// eslint-disable-next-line import/first
import { BarraSuperior } from '@/components/BarraSuperior';
// eslint-disable-next-line import/first
import { Buscador } from '@/components/Buscador';

const campo = () => screen.getByLabelText('Buscar en Polaris');
beforeEach(() => { mockPush.mockClear(); mockReplace.mockClear(); });

describe('Buscador (teléfono)', () => {
  it('lleva al lugar que ayuda, sin dejar el buscador atrás', () => {
    render(<Buscador />);
    fireEvent.changeText(campo(), 'no puedo dormir');
    fireEvent.press(screen.getByText('Sueño'));
    expect(mockReplace).toHaveBeenCalledWith('/bienestar/sueno');
  });
  it('Enter abre el primero', () => {
    render(<Buscador />);
    fireEvent.changeText(campo(), 'ansiedad');
    fireEvent(campo(), 'submitEditing');
    expect(mockReplace).toHaveBeenCalledWith('/bienestar/respiracion');
  });
  it('lo que no encuentra se lo pasa a Norman con el texto', () => {
    render(<Buscador />);
    fireEvent.changeText(campo(), 'xyzzy');
    fireEvent.press(screen.getByText('HABLAR CON NORMAN'));
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/(tabs)/mentor', params: { initialPrompt: 'xyzzy' } });
  });
  it('en crisis no ofrece prácticas y Enter no navega', () => {
    render(<Buscador />);
    fireEvent.changeText(campo(), 'no quiero vivir');
    expect(screen.getByText('No tienes que cargar esto a solas.')).toBeTruthy();
    expect(screen.queryByText('HABLAR CON NORMAN')).toBeNull();
    fireEvent(campo(), 'submitEditing');
    expect(mockReplace).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('Ver las líneas de ayuda de mi país'));
    expect(mockReplace).toHaveBeenCalledWith('/legal/salud');
  });
});

describe('BarraSuperior (computador)', () => {
  it('muestra las cuatro pestañas y marca YO dentro de Mentoría (no Norman)', () => {
    render(<BarraSuperior />);
    expect(['HOY', 'NORMAN', 'PROGRESO', 'YO'].every((l) => screen.queryByText(l))).toBe(true);
    expect(screen.getByLabelText('YO').props['aria-current']).toBe('page');
    expect(screen.getByLabelText('NORMAN').props['aria-current']).toBeUndefined();
  });
  it('la lista está cerrada hasta que se usa el buscador', () => {
    render(<BarraSuperior />);
    expect(screen.queryByText('Sueño')).toBeNull();
    fireEvent(campo(), 'focus');
    fireEvent.press(screen.getByText('Sueño'));
    expect(mockPush).toHaveBeenCalledWith('/bienestar/sueno');
  });
});
