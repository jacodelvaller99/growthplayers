/** La Fábrica: guiones completos, a la vista y dentro de la voz. */
import { render } from '@testing-library/react-native';
import React from 'react';

import { PERFILES, TEMAS_LUNES } from '@/data/fabrica';
import { KITS_ANUNCIO } from '@/data/fabricaAnuncios';
import { GUIONES, PREGUNTAS_TEMA, PRIMERA_SESION, SEMANAS, SITUACIONES } from '@/data/fabricaMentorias';
import { MENTORSHIP_PROGRAM } from '@/data/mentorship';
import { SESSION_TOPICS } from '@/data/sessionTopics';
import { DESTINO_RIESGO, DESTINOS_FABRICA, HOJAS, textoDe, type Uso } from '@/lib/admin/fabricaLogic';
import { buscarDestinos } from '@/lib/admin/flujoLogic';

const mockNunca = () => new Promise(() => {});
jest.mock('@/lib/admin/queries', () => ({ fetchLoHablado: () => mockNunca(), fetchMentorBoard: () => mockNunca(), fetchSaleCalls: () => mockNunca() }));
jest.mock('@/hooks/use-lifeflow', () => ({ useLifeFlow: () => ({ userId: 'yo' }) }));
jest.mock('@/lib/admin/contenido', () => ({ fetchPiezas: () => mockNunca(), fetchLunes: () => mockNunca() }));
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Fabrica = require('@/app/admin/fabrica').default;
const todas = (Object.keys(HOJAS) as Uso[]).flatMap((u) => HOJAS[u].map((h, i) => [`${u} ${h.nombre}`, u, i] as const));

describe('contenido', () => {
  it.each(TEMAS_LUNES.map((t) => [t.nombre, t] as const))('%s: siete momentos, 45 minutos y la frase de cierre', (_n, t) => {
    expect(t.guion).toHaveLength(7);
    expect(t.guion.reduce((a, m) => a + m.minutos, 0)).toBe(45);
    expect(t.guion.every((m) => m.decir.length > 120)).toBe(true);
    expect(t.guion[6]!.decir).toContain('Persigue el estado, no el resultado.');
  });
  it('las mentorías duran 60 minutos y siguen el orden de los perfiles', () => {
    for (const g of [PRIMERA_SESION, ...GUIONES.map((x) => x.guion)]) expect(g.reduce((a, m) => a + m.minutos, 0)).toBe(60);
    const nombres = PERFILES.map((p) => p.nombre);
    expect(GUIONES.map((x) => x.nombre)).toEqual(nombres);
    expect(KITS_ANUNCIO.map((x) => x.nombre)).toEqual(nombres);
  });
  it('cubre los doce temas y las diez semanas del programa', () => {
    expect(TEMAS_LUNES.map((t) => t.nombre).sort()).toEqual([...SESSION_TOPICS].sort());
    expect(PREGUNTAS_TEMA.map((t) => t.nombre)).toEqual([...SESSION_TOPICS]);
    expect(SEMANAS).toHaveLength(MENTORSHIP_PROGRAM.filter((w) => /^(onboarding|modulo-)/.test(w.moduleId)).length);
  });
  it('la situación de riesgo es la última y lleva a emergencias', () => {
    const riesgo = SITUACIONES[SITUACIONES.length - 1]!;
    expect(riesgo.nombre).toMatch(/daño|violencia/);
    expect(riesgo.seguir).toMatch(/emergencias/);
  });
  it('sin lenguaje bélico, clínico ni cifras de facturación', () => {
    const todo = Object.values(HOJAS).flat().map(textoDe).join('\n').toLowerCase();
    expect(todo).not.toMatch(/batalla|guerra|enemig|patol|diagn|trauma|factur(a|ar) (más|\d)|usd|\$\s?\d|lifeflow/);
  });
});

describe('pantalla', () => {
  it.each(todas)('%s se ve completo sin abrir nada', (_n, u, i) => {
    mockParams = { u, i: String(i) };
    const { getByText, getAllByText } = render(<Fabrica />);
    for (const a of HOJAS[u][i]!.abierto) expect(getAllByText(a.parte[1]).length).toBeGreaterThan(0);
    for (const g of HOJAS[u][i]!.pliegues) expect(getByText(g.titulo)).toBeTruthy();
  });
  it.each(['se quiere suicidar', 'no quiere vivir', 'la golpean', 'suicidio', 'crisis', 'emergencia', 'maltrato', 'quiere morir', 'riesgo', 'violencia', 'hacerse daño'])('«%s» lleva a la hoja de riesgo', (q) => {
    expect(buscarDestinos(q, [DESTINO_RIESGO])).toHaveLength(1);
    expect(DESTINO_RIESGO.ruta).toBe(`/admin/fabrica?u=dificil&i=${SITUACIONES.length - 1}`);
  });
  it('toda hoja de mentoría tiene a mano qué hacer si hay riesgo', () => {
    const sin = [...HOJAS.primera, ...HOJAS.guion, ...HOJAS.semana, ...HOJAS.preguntas, ...HOJAS.dificil.slice(0, -1)]
      .filter((h) => !h.pliegues.some((g) => g.titulo === 'Si hay riesgo o violencia'));
    expect(sin).toEqual([]);
  });
  it('se encuentra desde Buscar por lo que está pasando', () => {
    expect(buscarDestinos('no hizo la tarea', DESTINOS_FABRICA)[0]!.titulo).toBe('Llegó sin hacer la tarea');
    expect(buscarDestinos('llora', DESTINOS_FABRICA)[0]!.ruta).toBe(`/admin/fabrica?u=dificil&i=${SITUACIONES.findIndex((s) => s.nombre === 'Llora')}`);
    expect(buscarDestinos('semana 3', DESTINOS_FABRICA)[0]!.ruta).toBe('/admin/fabrica?u=semana&i=2');
  });
});
