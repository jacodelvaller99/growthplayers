/** Preparar la mentoría, el lunes y el anuncio con lo que ya sabemos. */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

import { PERFILES } from '@/data/fabrica';
import { SESSION_TOPICS } from '@/data/sessionTopics';
import { mensajesParaPieza } from '@/lib/admin/contenidoLogic';
import { juntarAcuerdos } from '@/lib/admin/flujoLogic';
import {
  armarSesion, leerLunes, LUNES, mensajesParaLunes, perfilDe, quienSigue, sePauta, temaDelAnuncio, temaDelLunes, temasDe,
} from '@/lib/admin/prepararLogic';
import type { Periodo, TemaHablado } from '@/lib/memoryLogic';

const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@/hooks/use-lifeflow', () => ({ useLifeFlow: () => ({ userId: 'yo' }) }));
const mockHablado = jest.fn();
const mockTablero = jest.fn();
const mockLunes = jest.fn();
const mockEscribir = jest.fn();
const mockCrear = jest.fn();
jest.mock('@/lib/admin/queries', () => ({
  fetchLoHablado: () => mockHablado(), fetchMentorBoard: () => mockTablero(), fetchSaleCalls: () => Promise.resolve([1, 2, 3].map((n) => ({ summary: `Duda ${n}`, nombre: null }))),
}));
jest.mock('@/lib/admin/contenido', () => ({
  fetchPiezas: () => Promise.resolve([]), fetchLunes: () => mockLunes(), escribirLunes: (...a: unknown[]) => mockEscribir(...a), crearPieza: (...a: unknown[]) => mockCrear(...a),
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Pantalla = require('@/app/admin/fabrica').default;

const ahora = Date.parse('2026-12-24T12:00:00Z');
const hace = (d: number) => new Date(ahora - d * 86_400_000).toISOString();
const cliente = (user_id: string, dias: number | null, mentor_id = 'otro') => ({
  user_id, name: `Cliente ${user_id}`, mentor_id, joined_at: null, assigned_at: null, last_checkin_date: null, sessions_count: 1, last_session_date: dias == null ? null : hace(dias),
});
const ses = (user_id: string, key_topics: string[], d = 2, summary: string | null = `Marta teme cobrar ${user_id}`) => ({ user_id, key_topics, summary, created_at: hace(d), source_type: 'plaud', emotional_tone: null });
const t = (topic: string, n = 3): TemaHablado => ({ topic: topic as TemaHablado['topic'], personas: Array.from({ length: n }, (_, i) => `p${i}`), de: 'semana' });
const temas = (...x: string[]): Record<Periodo, TemaHablado[]> => ({ semana: x.map((y) => t(y)), mes: [], anio: [] });

describe('la mentoría', () => {
  it('primero los propios, luego a quien ya le toca; la grabación cuenta como sesión', () => {
    const q = quienSigue([cliente('a', 1), cliente('b', 9), cliente('c', null), cliente('d', 60), cliente('e', 2, 'yo'), cliente('f', 40)], [ses('f', ['Dinero', 'Familia y pareja'], 20)], 'yo', ahora);
    expect(q.map((x) => x.id)).toEqual(['e', 'f', 'b', 'a', 'd', 'c']);
    expect(q[1]!.detalle).toBe('Hace 20 días de su última sesión. Dinero y Familia y pareja');
    expect(q[5]!.detalle).toBe('Aún no tiene su primera sesión');
  });
  it('siempre dura 60 minutos y usa lo de esta persona', () => {
    const base = { primera: false, semana: 3, temas: temasDe([{ key_topics: ['libre', 'Dinero'] }]), abiertos: ['Llamar al contador'], preguntas: ['Nota para el mentor', '1. Destaparlo: ¿Qué evitas mirar? — Identidad'], proxima: 'Hablar del precio' };
    for (const i of [base, { ...base, semana: 14 }, { ...base, primera: true }, { ...base, temas: [], abiertos: [], preguntas: [] }]) {
      expect(armarSesion(i).reduce((a, m) => a + m.minutos, 0)).toBe(60);
    }
    const s = armarSesion(base);
    expect(s[0]!.decir).toContain('hablamos de dinero');
    expect(s[0]!.nota).toContain('Hablar del precio');
    expect(s[1]!.decir).toContain('Llamar al contador');
    expect(s[2]!.decir).toContain('¿Qué evitas mirar?');
    expect(s[2]!.decir).not.toMatch(/Nota para el mentor|Destaparlo|Identidad/);
  });
});

it('«ninguno registrado» no es un acuerdo', () => {
  const plan = ['Ninguno registrado con plazo explícito', 'Entrenar dos veces'];
  const sesion = { id: 's', week: 1, notes: '', action_plan: plan, session_date: null, created_at: hace(2) } as unknown as Parameters<typeof juntarAcuerdos>[0][number];
  expect(juntarAcuerdos([sesion], [], []).map((a) => a.texto)).toEqual(['Entrenar dos veces']);
});

describe('el lunes', () => {
  it('propone lo que más se repite, no repite el del mes ni propone el duelo', () => {
    const x = temas('Duelo y pérdidas', 'Dinero', 'Familia y pareja');
    expect(temaDelLunes(x, [], ahora).topic).toBe('Dinero');
    expect(temaDelLunes(x, [{ tema: `${LUNES}Dinero`, created_at: hace(14) }], ahora).topic).toBe('Familia y pareja');
    expect(temaDelLunes(x, [{ tema: `${LUNES}Dinero`, created_at: hace(2) }], ahora).topic).toBe('Dinero');
  });
  it('a la IA no va ninguna sesión: solo los temas que comparten tres o más', () => {
    const pedir = (ids: string[]) => JSON.stringify(mensajesParaLunes('Dinero', [...ids.map((i) => ses(i, ['Dinero', 'Familia y pareja'])), ses('z', ['Cuerpo y energía'])]));
    expect(pedir(['a', 'b', 'c'])).toContain('Familia y pareja, en 3 personas');
    expect(pedir(['a', 'b', 'c'])).not.toMatch(/teme cobrar|Cuerpo y energía/);
    expect(pedir(['a', 'a', 'b'])).not.toContain('Familia y pareja');
  });
  it('una respuesta cortada no se guarda', () => {
    const ok = JSON.stringify({ partes: [1, 2, 3, 4, 5].map((n) => ({ titulo: `P${n}`, decir: `D${n}`, nota: '' })) });
    expect(leerLunes(`x ${ok} y`)).toHaveLength(5);
    expect(leerLunes(ok.slice(0, -20))).toBeNull();
  });
});

describe('el anuncio', () => {
  it('cada tema tiene a quién hablarle, y nunca a quien no se pauta', () => {
    for (const x of SESSION_TOPICS) expect(sePauta(PERFILES[perfilDe(x)]!)).toBe(true);
    expect(temaDelAnuncio(temas('Dinero', 'Familia y pareja'), 0).topic).toBe('Familia y pareja');
  });
  it('usa las llamadas de venta sin nombres, desde tres', () => {
    const pedir = (n: number) => mensajesParaPieza({
      tema: 'Dinero', nombres: [], usados: [], sesiones: [],
      anuncio: { perfil: PERFILES[1]!, llamadas: Array.from({ length: n }, () => ({ summary: 'Rodrigo dice que no tiene tiempo', nombre: 'Rodrigo Paz' })) },
    })[1]!.content;
    expect(pedir(3)).toContain('no tiene tiempo');
    expect(pedir(3)).not.toContain('Rodrigo');
    expect(pedir(2)).not.toContain('no tiene tiempo');
    expect(pedir(0)).toContain('anuncio pagado');
  });
});

describe('pantallas', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHablado.mockResolvedValue({ temas: temas('Dinero'), sesiones: [ses('a', ['Dinero'])], nombres: {}, internas: new Set(['qa']) });
    mockTablero.mockResolvedValue([cliente('a', 9), cliente('qa', 9)]);
    mockLunes.mockResolvedValue([]);
  });
  it('de la lista a la sesión de esa persona', async () => {
    mockParams = { u: 'mentoria' };
    render(<Pantalla />);
    fireEvent.press(await screen.findByText('Cliente a'));
    expect(mockPush).toHaveBeenCalledWith('/admin/cliente/a?v=prep');
    expect(screen.queryByText('Cliente qa')).toBeNull();
  });
  it('el lunes abre con el tema propuesto, y lo adaptado queda a la vista', async () => {
    mockParams = { u: 'lunes' };
    mockEscribir.mockResolvedValue({ id: 'x', tema: `${LUNES}Dinero`, guion: [{ segundos: 'Para abrir', voz: 'Texto de esta semana', pantalla: '' }] });
    render(<Pantalla />);
    const boton = await screen.findByText('ADAPTARLO A LO QUE SE HABLÓ');
    await act(async () => { fireEvent.press(boton); });
    expect(mockEscribir).toHaveBeenCalledWith('Dinero', expect.anything(), undefined);
    expect(screen.getByText('Texto de esta semana')).toBeTruthy();
  });
  it('si la IA falla lo dice y el guion completo sigue ahí', async () => {
    mockParams = { u: 'lunes' };
    mockEscribir.mockRejectedValue(new Error('IA'));
    render(<Pantalla />);
    const boton = await screen.findByText('ADAPTARLO A LO QUE SE HABLÓ');
    await act(async () => { fireEvent.press(boton); });
    expect(screen.getByText(/No se pudo escribir/)).toBeTruthy();
    expect(screen.getByText(/^1\. /)).toBeTruthy();
  });
  it('el anuncio lleva el perfil y las llamadas; el que no se pauta no ofrece escribir', async () => {
    mockParams = { u: 'anuncio' };
    mockCrear.mockResolvedValue({ id: 'p1' });
    const r = render(<Pantalla />);
    const boton = await screen.findByText('ESCRIBIR UNO NUEVO');
    await screen.findByText(/3 llamadas de venta/);
    await act(async () => { fireEvent.press(boton); });
    expect(mockCrear.mock.calls[0]![3].perfil.nombre).toBe('Quien carga con todo');
    expect(mockPush).toHaveBeenCalledWith('/admin/fabrica?u=pieza&id=p1');
    r.unmount();
    mockParams = { u: 'anuncio', i: String(PERFILES.findIndex((p) => !sePauta(p))) };
    render(<Pantalla />);
    expect(await screen.findByText(/no le hacemos anuncios/)).toBeTruthy();
    expect(screen.queryByText('ESCRIBIR UNO NUEVO')).toBeNull();
  });
});
