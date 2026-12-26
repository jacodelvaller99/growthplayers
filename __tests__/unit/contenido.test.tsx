/** Contenido y mentorías: de lo que se habla a un video publicado. */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import { SESSION_TOPICS } from '@/data/sessionTopics';
import {
  enCamino, esEnlace, leerPieza, mensajesParaPieza, resumenTomas, temasSinPieza, type Pieza,
} from '@/lib/admin/contenidoLogic';
import { decisionesDeHoy } from '@/lib/admin/flujoLogic';
import { conteoHablado, temasHablados } from '@/lib/memoryLogic';

const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}));
const mockHablado = jest.fn();
const mockPiezas = jest.fn();
const mockCrear = jest.fn();
const mockMover = jest.fn();
jest.mock('@/lib/admin/queries', () => ({ fetchLoHablado: () => mockHablado(), fetchMentorBoard: () => Promise.resolve([]), fetchSaleCalls: () => Promise.resolve([]) }));
jest.mock('@/hooks/use-lifeflow', () => ({ useLifeFlow: () => ({ userId: 'yo' }) }));
jest.mock('@/lib/admin/contenido', () => ({
  fetchLunes: () => Promise.resolve([]), fetchPiezas: () => mockPiezas(), crearPieza: (...a: unknown[]) => mockCrear(...a), moverPieza: (...a: unknown[]) => mockMover(...a),
  comandoClaude: jest.fn().mockResolvedValue('comando'),
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Pantalla = require('@/app/admin/fabrica').default;

const ahora = Date.parse('2026-12-23T12:00:00Z');
const s = (user_id: string, key_topics: string[], dias = 2, source_type = 'mentorship') =>
  ({ user_id, key_topics, source_type, created_at: new Date(ahora - dias * 86_400_000).toISOString() });
const GUION = {
  titulo: 'La cena en silencio',
  guion: [1, 2, 3].map((n) => ({ segundos: `${n} s`, voz: `Voz ${n}`, pantalla: '' })),
  tomas: [
    { que: 'Norman habla', camara: 1, plano: 'medio', movimiento: 'fija', segundos: 6 },
    { que: 'Las manos', camara: 2, plano: 'detalle', movimiento: 'lento', segundos: 4 },
    { que: 'Una mesa vacía', camara: 0, plano: 'abierto', movimiento: 'avanza', segundos: 4 },
  ],
  carrusel: ['Uno'], texto: 'Texto',
};
const pieza = (estado: Pieza['estado'], extra: Partial<Pieza> = {}): Pieza => ({
  ...(GUION as unknown as Pieza), id: `p-${estado}`, tema: 'Dinero', estado, material: null, tomas_ia: null, enlace: null, nota: null,
  created_at: new Date().toISOString(), ...extra,
});

describe('los tres temas', () => {
  const internas = new Set(['qa']);
  it('cuenta personas, no sesiones; fuera chats y cuentas internas', () => {
    const { semana } = temasHablados([
      s('a', ['Dinero']), s('a', ['Dinero'], 1, 'plaud'), s('b', ['Dinero', 'Familia y pareja']), s('c', ['Familia y pareja', 'libre']), s('d', ['Dinero']),
      s('a', ['Liderazgo y límites']), s('a', ['Liderazgo y límites'], 1), s('b', ['Liderazgo y límites'], 1, 'chat'), s('qa', ['Liderazgo y límites']),
    ], internas, ahora);
    expect(semana[0]).toEqual({ topic: 'Dinero', personas: ['a', 'b', 'd'], de: 'semana' });
    expect(semana[1]).toMatchObject({ topic: 'Familia y pareja', de: 'semana' });
    expect(semana[2]!.de).toBe('base');
  });
  it('lo que falta en la semana se completa con el mes y el año, sin repetir', () => {
    const t = temasHablados([
      s('a', ['Dinero']), s('b', ['Dinero']), s('a', ['Familia y pareja'], 20), s('b', ['Familia y pareja'], 20),
      s('a', ['Propósito e identidad'], 200), s('b', ['Propósito e identidad', 'Dinero'], 200),
    ], internas, ahora);
    expect(t.semana.map((x) => [x.topic, x.de])).toEqual([['Dinero', 'semana'], ['Familia y pareja', 'mes'], ['Propósito e identidad', 'anio']]);
    expect(t.mes.map((x) => x.de)).toEqual(['mes', 'mes', 'anio']);
  });
  it('sin sesiones siempre hay tres, y el duelo nunca es relleno', () => {
    const t = temasHablados([s('a', ['Dinero'])], internas, ahora);
    for (const l of Object.values(t)) { expect(l).toHaveLength(3); expect(l.every((x) => x.de === 'base' && x.topic !== 'Duelo y pérdidas')).toBe(true); }
  });
});

describe('cuánto se habló', () => {
  it('la grabación y la ficha del mismo día son una sola mentoría, también de noche', () => {
    const noche = { user_id: 'a', key_topics: ['Dinero'], commitments: ['x', 'y'], created_at: '2026-12-22T01:00:00Z' };
    const ficha = { user_id: 'a', key_topics: ['Familia y pareja'], commitments: ['x'], unresolved_questions: ['q'], created_at: '2026-12-21' };
    const c = conteoHablado([noche, ficha, s('b', ['Dinero'])], 'semana', ahora);
    expect(c).toMatchObject({ mentorias: 2, personas: 2, acuerdos: 2, preguntas: 1, antes: 0, sinTema: 0 });
    expect(c.temas).toHaveLength(12);
    expect(c.temas[0]).toEqual({ topic: 'Dinero', mentorias: 2, personas: 2, antes: 0 });
  });
  it('compara con el periodo anterior; el año no tiene con qué', () => {
    const l = [s('a', ['Dinero']), s('a', ['libre'], 4), s('a', ['Dinero'], 9), s('b', ['Dinero'], 10), s('c', ['Dinero'], 15)];
    const semana = conteoHablado(l, 'semana', ahora);
    expect(semana).toMatchObject({ mentorias: 2, personas: 1, antes: 2, sinTema: 1 });
    expect(semana.temas[0]).toMatchObject({ mentorias: 1, antes: 2 });
    expect(conteoHablado(l, 'anio', ahora)).toMatchObject({ mentorias: 5, personas: 3, antes: null });
  });
  it('sin cuenta, dos grabaciones con la misma etiqueta no se funden', () => {
    const x = (h: string) => ({ user_id: 'plaud:sin nombre', key_topics: [], created_at: `2026-12-22T${h}:00:00Z` });
    expect(conteoHablado([x('15'), x('18')], 'semana', ahora).mentorias).toBe(2);
  });
});

describe('lo que se le pide a la IA', () => {
  const pedir = (ids: string[]) => mensajesParaPieza({
    tema: 'Dinero', nombres: ['Marta Quintero'], usados: ['Vieja'], sesiones: ids.map((user_id) => ({ user_id, summary: `Marta teme cobrar (${user_id})` })),
  })[1]!.content;
  it('nunca viajan nombres, y con menos de tres personas no viaja ninguna sesión', () => {
    expect(pedir(['a', 'b', 'c'])).toContain('teme cobrar');
    expect(pedir(['a', 'b', 'c'])).not.toMatch(/marta|quintero/i);
    expect(pedir(['a', 'a', 'b'])).not.toContain('teme cobrar');
    expect(pedir([])).toContain('Vieja');
    // Tres personas, pero solo una con resumen: sus palabras no viajan.
    expect(mensajesParaPieza({ tema: 'Dinero', nombres: [], usados: [], sesiones: [{ user_id: 'a', summary: 'teme cobrar' }, { user_id: 'b', summary: null }, { user_id: 'c', summary: ' ' }] })[1]!.content).not.toContain('teme cobrar');
  });
  it('lee la pieza aunque venga con texto alrededor; cortada o con una sola cámara, no', () => {
    const json = JSON.stringify(GUION);
    expect(leerPieza(`Aquí está:\n\`\`\`json\n${json}\n\`\`\``)).toEqual(GUION);
    expect(leerPieza(json.slice(0, -40))).toBeNull();
    expect(leerPieza(JSON.stringify({ ...GUION, tomas: GUION.tomas.filter((t) => t.camara !== 2) }))).toBeNull();
    expect(leerPieza('')).toBeNull();
  });
});

describe('el recorrido', () => {
  it('cuenta tomas y lo que está en camino', () => {
    expect(resumenTomas(GUION.tomas as Pieza['tomas'])).toBe('3 tomas: 1 con la cámara 1, 1 con la cámara 2 y 1 de Claude');
    expect(enCamino([pieza('propuesta'), pieza('propuesta'), pieza('por_editar'), pieza('publicada')])).toBe('2 por aprobar y 1 por editar');
    expect(enCamino([])).toBe('');
    expect([esEnlace('https://drive.google.com/x'), esEnlace('javascript:alert(1)'), esEnlace('http://a.co')]).toEqual([true, false, false]);
  });
  it('un tema con video de esta semana no se vuelve a escribir', () => {
    const temas = [{ topic: 'Dinero' }, { topic: 'Familia y pareja' }];
    expect(temasSinPieza(temas, [pieza('publicada')])).toEqual([{ topic: 'Familia y pareja' }]);
    expect(temasSinPieza(temas, [pieza('publicada', { created_at: '2026-01-01T00:00:00Z' })])).toHaveLength(2);
  });
  it('Hoy avisa de lo que espera a una persona, no de lo que está grabándose', () => {
    const hoy = (piezas: Pieza[]) => decisionesDeHoy({ clientes: [], piezas }).map((d) => [d.titulo, d.ruta]);
    expect(hoy([pieza('por_grabar'), pieza('publicada')])).toEqual([]);
    expect(hoy([pieza('propuesta'), pieza('propuesta', { id: 'x' }), pieza('por_publicar')])).toEqual([
      ['Hay un video listo.', '/admin/fabrica?u=pieza&id=p-por_publicar'], ['Hay 2 videos por aprobar.', '/admin/fabrica?u=camino'],
    ]);
  });
});

describe('pantallas', () => {
  const tema = (topic: string, personas: string[], de: string) => ({ topic, personas, de });
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = {};
    const semana = [tema('Dinero', ['a', 'b', 'c'], 'semana'), tema('Familia y pareja', ['a', 'b'], 'mes'), tema('Liderazgo y límites', [], 'base')];
    mockHablado.mockResolvedValue({ temas: { semana, mes: semana.slice(1), anio: semana.slice(0, 1) }, sesiones: [{ user_id: 'a', key_topics: ['Dinero'] }], nombres: { a: 'Ana Ruiz' } });
    mockPiezas.mockResolvedValue([]);
  });
  it('dice los tres temas, de dónde salen, y cambia de periodo', async () => {
    render(<Pantalla />);
    expect(await screen.findByText('De qué se habló esta semana.')).toBeTruthy();
    expect(screen.getByText('3 personas esta semana')).toBeTruthy();
    expect(screen.getByText('2 personas este mes')).toBeTruthy();
    fireEvent.press(screen.getByText('Año'));
    expect(screen.getByText('De qué se habló este año.')).toBeTruthy();
    expect(screen.queryByText('Familia y pareja')).toBeNull();
    fireEvent.press(screen.getByText('Dinero'));
    expect(mockPush).toHaveBeenCalledWith(`/admin/fabrica?u=tema&i=${SESSION_TOPICS.indexOf('Dinero')}`);
  });
  it('todo lo hablado: cifras, cambio, temas sin video y los que no salieron', async () => {
    const hace = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();
    mockHablado.mockResolvedValue({ temas: { semana: [], mes: [], anio: [] }, nombres: { a: 'Ana Ruiz' }, sesiones: [
      { user_id: 'a', key_topics: ['Dinero'], commitments: ['Llamar al socio'], created_at: hace(1) }, { user_id: 'b', key_topics: ['Dinero', 'Familia y pareja'], created_at: hace(2) },
      { user_id: 'a', key_topics: ['Dinero'], created_at: hace(9) },
    ] });
    mockPiezas.mockResolvedValue([pieza('publicada')]);
    mockParams = { u: 'todo', p: 'semana' };
    render(<Pantalla />);
    expect(await screen.findByText('2 mentorías con 2 personas.')).toBeTruthy();
    expect(screen.getByText(/^1 acuerdo y 0 preguntas abiertas\./)).toBeTruthy();
    expect(await screen.findByText('2 mentorías con 2 personas. 1 más que la semana anterior.')).toBeTruthy();
    expect(screen.getByText('1 mentoría con 1 persona. 1 más que la semana anterior. Sin video.')).toBeTruthy();
    expect(screen.getByText('10 temas sin salir esta semana')).toBeTruthy();
    expect(screen.queryByText(/Ana|socio/)).toBeNull();
    fireEvent.press(screen.getByText('Año'));
    expect(screen.getAllByText('3 mentorías con 2 personas.')).toHaveLength(2); // el total y Dinero
  });
  it('todo lo hablado: si no carga, no dice cero', async () => {
    mockHablado.mockRejectedValue(new Error('red'));
    mockParams = { u: 'todo' };
    render(<Pantalla />);
    expect(await screen.findByText(/No pudimos leer las mentorías/)).toBeTruthy();
    expect(screen.queryByText(/Ninguna mentoría/)).toBeNull();
  });
  it('escribe los que faltan; si uno falla, conserva los anteriores y lo dice', async () => {
    mockCrear.mockResolvedValueOnce(pieza('propuesta')).mockRejectedValueOnce(new Error('IA'));
    render(<Pantalla />);
    const boton = await screen.findByText('ESCRIBIR 3 VIDEOS');
    await act(async () => { fireEvent.press(boton); });
    expect(await screen.findByText(/Lo que alcanzó quedó guardado/)).toBeTruthy();
    expect(mockCrear).toHaveBeenCalledTimes(2);
    expect(screen.getByText('REVISAR 1 VIDEO')).toBeTruthy();
  });
  it('si no carga, lo dice y no ofrece escribir', async () => {
    mockHablado.mockRejectedValue(new Error('red'));
    mockPiezas.mockRejectedValue(new Error('red'));
    render(<Pantalla />);
    expect(await screen.findByText(/No pudimos leer las mentorías/)).toBeTruthy();
    expect(screen.queryByText(/ESCRIBIR/)).toBeNull();
    expect(screen.getByText('La sesión del lunes')).toBeTruthy();
  });
  it('para pasar a edición pide el enlace de lo grabado', async () => {
    mockPiezas.mockResolvedValue([pieza('por_grabar')]);
    mockMover.mockImplementation((p: Pieza, estado: Pieza['estado'], c: object) => Promise.resolve({ ...p, ...c, estado }));
    mockParams = { u: 'pieza', id: 'p-por_grabar' };
    render(<Pantalla />);
    fireEvent.press(await screen.findByText('YA ESTÁ GRABADA'));
    expect(screen.getByText('Pega un enlace que empiece por https://')).toBeTruthy();
    expect(mockMover).not.toHaveBeenCalled();
    fireEvent.changeText(screen.getByPlaceholderText('https://'), ' https://drive.google.com/abc ');
    fireEvent.press(screen.getByText('YA ESTÁ GRABADA'));
    await waitFor(() => expect(mockMover).toHaveBeenCalledWith(expect.anything(), 'por_editar', { material: 'https://drive.google.com/abc' }));
    expect(await screen.findByText('YA ESTÁ EDITADA')).toBeTruthy();
  });
});
