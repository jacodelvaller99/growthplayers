/** La sesión del lunes: guion completo, abierto en pantalla y dentro de la voz. */
import { render } from '@testing-library/react-native';
import React from 'react';

import { SI_ALGUIEN_SE_QUIEBRA, TEMAS_LUNES } from '@/data/fabrica';

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Fabrica = require('@/app/admin/fabrica').default;

describe('guiones del lunes', () => {
  it.each(TEMAS_LUNES.map((t) => [t.nombre, t] as const))('%s: siete momentos, 45 minutos y la frase de cierre', (_n, t) => {
    expect(t.guion).toHaveLength(7);
    expect(t.guion.reduce((a, m) => a + m.minutos, 0)).toBe(45);
    expect(t.guion.every((m) => m.decir.length > 120)).toBe(true);
    expect(t.guion[6]!.decir).toContain('Persigue el estado, no el resultado.');
  });
  it('sin lenguaje bélico, clínico ni cifras de facturación', () => {
    const todo = JSON.stringify([TEMAS_LUNES, SI_ALGUIEN_SE_QUIEBRA]).toLowerCase();
    expect(todo).not.toMatch(/batalla|guerra|enemig|patol|diagn|trauma|factur(a|ar) (más|\d)|usd|\$\s?\d|lifeflow/);
  });
  it.each(TEMAS_LUNES.map((t, i) => [t.nombre, i] as const))('%s se ve completo sin abrir nada', (_n, i) => {
    mockParams = { u: 'lunes', i: String(i) };
    const { getByText } = render(<Fabrica />);
    for (const m of TEMAS_LUNES[i]!.guion) expect(getByText(m.decir)).toBeTruthy();
  });
  it('mentoría y anuncio siguen plegando el resto', () => {
    mockParams = { u: 'anuncio', i: '0' };
    expect(render(<Fabrica />).getByText('Ver el resto')).toBeTruthy();
  });
});