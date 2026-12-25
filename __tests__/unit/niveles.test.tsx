/** Niveles y permisos: las cuentas, el orden en que se escribe y las dos pantallas. Todos los datos son inventados. */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import {
  actualDe, cicloDe, comoSeLlama, compradoPor, cuantoDura, faltaEnFecha, hastaPropuesta, leFalta, mesesDe, nivelesDe, permisoDe, personasDe,
  puedeCambiar, sumarMeses, type Nivel,
} from '@/lib/admin/nivelesLogic';
import type { UserMembership } from '@/lib/admin/types';
import type { Contrato, Llamada, Programa } from '@/lib/admin/ventasLogic';

// ─── Base simulada: anota cada operación en orden y responde lo que se le diga ───
type Op = { t: string; op: string; v?: any; filtros: any[] };
const mockOps: Op[] = [];
let mockRespuesta: (o: Op) => any = () => [];
jest.mock('@/lib/supabase', () => {
  const tabla = (t: string) => {
    const o: Op = { t, op: 'select', filtros: [] };
    let anotada = false;
    const q: any = {};
    for (const m of ['eq', 'neq', 'or', 'limit', 'order', 'in']) q[m] = (...a: any[]) => { o.filtros.push([m, ...a]); return q; };
    for (const m of ['insert', 'update']) q[m] = (v: any) => { o.op = m; o.v = v; return q; };
    for (const m of ['select', 'single', 'throwOnError']) q[m] = () => q;
    q.then = (ok: any, mal: any) => {
      if (!anotada) { anotada = true; mockOps.push(o); }
      return Promise.resolve().then(() => ({ data: mockRespuesta(o), error: null })).then(ok, mal);
    };
    return q;
  };
  return {
    intel: {},
    supabase: {
      from: tabla,
      rpc: (n: string, v: any) => {
        const o: Op = { t: n, op: 'rpc', v, filtros: [] };
        const p: any = Promise.resolve().then(() => { mockOps.push(o); return { data: mockRespuesta(o), error: null }; });
        p.throwOnError = () => p;
        return p;
      },
      functions: { invoke: async () => ({}) },
    },
  };
});
const mockAlertas: any[] = [];
jest.mock('@/lib/confirm', () => ({ showAlert: (...a: unknown[]) => { mockAlertas.push(a); } }));
let mockPanel = true;
jest.mock('@/hooks/use-admin-role', () => ({ useFullPanel: () => mockPanel }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }) }));
const mockVentas = jest.fn();
jest.mock('@/lib/admin/ventas', () => ({ fetchVentas: () => mockVentas() }));

/* eslint-disable @typescript-eslint/no-require-imports */
const { cambiarPermiso, darNivel, fetchEquipo, ponerCloser, ponerPanel, quitarNivel } = require('@/lib/admin/niveles');
const { SuNivel, SuPermiso } = require('@/components/admin/niveles');
/* eslint-enable @typescript-eslint/no-require-imports */

const AHORA = new Date('2026-12-24T15:00:00Z').getTime();
const m = (p: Partial<UserMembership>): UserMembership => ({
  id: 'm1', user_id: 'ana', product: 'premium' as never, status: 'active' as never, activated_by: 'admin', activated_at: '2026-01-01T00:00:00Z', expires_at: null, ...p,
});
const programa = (p: Partial<Programa>): Programa => ({ id: 'a', nombre: 'Uno', precio: 100, vigencia: '', entregables: [], activo: true, ...p });
const PROGRAMAS = [
  programa({ id: 'c', nombre: 'Tres', precio: 900, entregables: ['Acceso **vitalicio** a LifeFlow'] }),
  programa({ id: 'a', nombre: 'Uno', precio: 100, entregables: ['LifeFlow por tres (3) meses'] }),
  programa({ id: 'b', nombre: 'Dos', precio: 500, entregables: ['Life Flow por un (1) año'] }),
  programa({ id: 'z', nombre: 'Viejo', activo: false }),
];
const NIVELES = nivelesDe(PROGRAMAS);
const llamada = (p: Partial<Llamada>): Llamada => ({
  id: 'l1', fecha: '2026-10-01', campana_id: null, cliente: 'Ana', asistio: 'si', oferta: true, resultado: 'cerro', motivo: null,
  vendido: 100, pagado: 100, seguimiento: null, programa_id: 'a', user_id: 'ana', ...p,
});
const contrato = (p: Partial<Contrato>): Contrato => ({
  id: 'k1', call_id: 'l1', cliente: 'Ana', programa: 'Uno', valor: 100, fecha: null, texto: null, drive_url: null, firmado: true, ...p,
});

beforeEach(() => { mockOps.length = 0; mockAlertas.length = 0; mockRespuesta = () => []; mockPanel = true; });

describe('niveles', () => {
  it('salen de los programas activos, del más pequeño al más grande', () => {
    expect(NIVELES.map((n) => [n.nombre, n.meses, n.tier])).toEqual([['Uno', 3, 'premium'], ['Dos', 12, 'premium_plus'], ['Tres', null, 'premium_plus']]);
    expect(NIVELES[2].incluye).toEqual(['Acceso vitalicio a LifeFlow']);
  });
  it('«no lo dice» y «de por vida» son distintos', () => {
    expect(mesesDe(['Diez mentorías'])).toBeUndefined();
    expect([undefined, null, 1, 6, 12, 24].map(cuantoDura)).toEqual(['Tú pones hasta cuándo', 'De por vida', '1 mes', '6 meses', '1 año', '2 años']);
  });
  it('suma meses sin saltarse el fin de mes', () => {
    expect(sumarMeses('2026-01-31', 1)).toBe('2026-02-28');
    expect(sumarMeses('2027-11-30', 3)).toBe('2028-02-29');
    expect(sumarMeses('2026-12-24', 12)).toBe('2027-12-24');
  });
});

describe('lo que tiene hoy', () => {
  it('lo vigente manda sobre lo vencido, y el nivel sobre el acceso de antes', () => {
    const vencido = m({ id: 'v', activated_by: 'nivel', notes: 'Dos', expires_at: '2026-12-01T00:00:00Z' });
    const antes = m({ id: 'x' });
    const nivel = m({ id: 'n', activated_by: 'nivel', notes: 'Uno', expires_at: '2027-03-01T00:00:00Z' });
    expect(actualDe([vencido, antes], AHORA)?.fila.id).toBe('x');
    expect(actualDe([antes, nivel, vencido], AHORA)).toMatchObject({ nivel: 'Uno', vencido: false });
    expect(actualDe([vencido], AHORA)).toMatchObject({ nivel: 'Dos', vencido: true });
  });
  it('un acceso de antes no inventa un nivel, y lo gratis no cuenta', () => {
    expect(actualDe([m({ notes: 'lo pasó el equipo' })], AHORA)?.nivel).toBeNull();
    expect(actualDe([m({ product: 'lifeflow_free' as never }), m({ status: 'cancelled' as never })], AHORA)).toBeNull();
  });
  it('vence en el instante exacto', () => {
    const iso = new Date(AHORA).toISOString();
    expect(actualDe([m({ expires_at: iso })], AHORA)?.vencido).toBe(true);
    expect(actualDe([m({ expires_at: iso })], AHORA - 1)?.vencido).toBe(false);
  });
  it('renovar el mismo nivel suma a lo que le queda; cambiarlo o renovarlo vencido cuenta desde hoy', () => {
    const dia = (i: string) => i.slice(0, 10);
    const con = (nombre: string, hasta: string) => actualDe([m({ activated_by: 'nivel', notes: nombre, expires_at: hasta })], AHORA);
    const uno = NIVELES[0] as Nivel;
    expect(hastaPropuesta(uno, con('Uno', '2027-01-31T00:00:00Z'), '2026-12-24', dia)).toBe('2027-04-30');
    expect(hastaPropuesta(uno, con('Dos', '2027-01-31T00:00:00Z'), '2026-12-24', dia)).toBe('2027-03-24');
    expect(hastaPropuesta(uno, con('Uno', '2026-11-30T00:00:00Z'), '2026-12-24', dia)).toBe('2027-03-24');
    expect(hastaPropuesta(NIVELES[2] as Nivel, null, '2026-12-24', dia)).toBe('');
  });
  it('la fecha se escribe bien y no puede haber pasado', () => {
    expect(faltaEnFecha('2027-02-30', false, '2026-12-24')).toMatch(/Escribe la fecha/);
    expect(faltaEnFecha('2026-12-23', false, '2026-12-24')).toBe('Esa fecha ya pasó.');
    expect(faltaEnFecha(' 2026-12-24 ', false, '2026-12-24')).toBe('');
    expect(faltaEnFecha('', true, '2026-12-24')).toBe('');
  });
});

describe('lo que compró', () => {
  const v = (llamadas: Llamada[], contratos: Contrato[] = []) => ({ llamadas, contratos, programas: PROGRAMAS });
  it('gana la venta más reciente, y en ella el contrato', () => {
    const dos = [llamada({}), llamada({ id: 'l2', fecha: '2026-12-01', programa_id: 'b' })];
    expect(compradoPor(v(dos), 'ana')).toBe('Dos');
    expect(compradoPor(v(dos, [contrato({ call_id: 'l2', programa: 'Tres' })]), 'ana')).toBe('Tres');
  });
  it('una llamada que no cerró, o de otra persona, no es una compra', () => {
    expect(compradoPor(v([llamada({ resultado: 'seg' }), llamada({ user_id: 'beto' })]), 'ana')).toBeNull();
  });
  it('le falta si no lo tiene, tiene otro o se le venció; no si el programa ya no existe', () => {
    const p = (comprado: string | null, ...ms: UserMembership[]) => ({ id: 'ana', nombre: 'Ana', comprado, actual: actualDe(ms, AHORA) });
    const uno = (hasta: string | null) => m({ activated_by: 'nivel', notes: 'Uno', expires_at: hasta });
    expect(leFalta(p('Uno'), NIVELES)).toBe(true);
    expect(leFalta(p('Dos', uno(null)), NIVELES)).toBe(true);
    expect(leFalta(p('Uno', uno('2026-12-01T00:00:00Z')), NIVELES)).toBe(true);
    expect(leFalta(p('Uno', uno(null)), NIVELES)).toBe(false);
    expect(leFalta(p('Viejo'), NIVELES)).toBe(false);
    expect(leFalta(p(null), NIVELES)).toBe(false);
  });
  it('el ciclo dice dónde se queda la gente', () => {
    const ventas = v([llamada({}), llamada({ id: 'l2', user_id: null }), llamada({ id: 'l3', user_id: null })], [contrato({}), contrato({ id: 'k2', call_id: 'l2' })]);
    const gente = personasDe([{ id: 'ana', name: 'Ana' }, { id: 'beto', name: 'Beto' }], [m({ user_id: 'beto' })], ventas, AHORA);
    expect(cicloDe(ventas, gente, new Set(), NIVELES)).toEqual({ sinContrato: 1, sinCuenta: 1, sinNivel: 1, sinMentor: 1 });
    expect(cicloDe(ventas, gente, new Set(['beto']), NIVELES).sinMentor).toBe(0);
  });
});

describe('permisos', () => {
  it('manda la marca más alta, y vender se suma', () => {
    expect(permisoDe({ is_superadmin: true, is_admin: true })).toBe('superadmin');
    expect([{}, { closer: true }, { is_mentor: true, closer: true }, { is_admin: true }].map(comoSeLlama)).toEqual(['Cliente', 'Closer', 'Mentor y closer', 'Administrador']);
  });
  it('solo un SuperAdmin nombra o toca a un administrador', () => {
    expect(puedeCambiar(false, 'cliente', 'mentor')).toBe(true);
    expect(puedeCambiar(false, 'mentor', 'admin')).toBe(false);
    expect(puedeCambiar(false, 'admin', 'cliente')).toBe(false);
    expect(puedeCambiar(true, 'superadmin', 'cliente')).toBe(true);
  });
});

describe('lo que se escribe', () => {
  const pasos = () => mockOps.map((o) => `${o.t}:${o.op}`);
  it('dar un nivel: abre el acceso, lo anota, cierra lo anterior y queda en el historial', async () => {
    mockRespuesta = (o) => (o.op === 'insert' ? { id: 'nueva' } : []);
    await darNivel({ adminId: 'yo', userId: 'ana', nivel: NIVELES[1], hasta: '2027-12-24T00:00:00Z' });
    expect(pasos()).toEqual(['admin_sync_tier:rpc', 'user_memberships:insert', 'user_memberships:update', 'admin_audit_log:insert']);
    expect(mockOps[0].v).toEqual({ target_user: 'ana', new_tier: 'premium_plus', set_expires: true, new_expires_at: '2027-12-24T00:00:00Z' });
    expect(mockOps[1].v).toMatchObject({ user_id: 'ana', notes: 'Dos', activated_by: 'nivel', status: 'active' });
    expect(mockOps[2].filtros).toContainEqual(['neq', 'id', 'nueva']);
  });
  it('si la base no deja abrir el acceso, no se anota nada', async () => {
    mockRespuesta = (o) => { if (o.op === 'rpc') throw new Error('Requiere acceso de administrador'); return []; };
    await expect(darNivel({ adminId: 'yo', userId: 'ana', nivel: NIVELES[0], hasta: null })).rejects.toThrow('administrador');
    expect(pasos()).toEqual(['admin_sync_tier:rpc']);
  });
  it('quitar el nivel cierra el acceso antes que la membresía', async () => {
    await quitarNivel({ adminId: 'yo', userId: 'ana' });
    expect(pasos()).toEqual(['admin_sync_tier:rpc', 'user_memberships:update', 'admin_audit_log:insert']);
    expect(mockOps[0].v.new_tier).toBe('free');
  });
  it('volver a cliente le devuelve el nivel que tenía, con su fecha', async () => {
    const fila = m({ activated_by: 'nivel', notes: 'Dos', product: 'premium_plus' as never, expires_at: '2099-01-01T00:00:00Z' });
    mockRespuesta = (o) => (o.t === 'user_memberships' && o.op === 'select' ? [fila] : o.op === 'insert' ? { id: 'nueva' } : []);
    await cambiarPermiso({ adminId: 'yo', userId: 'ana', permiso: 'cliente', panel: false });
    expect(mockOps.find((o) => o.t === 'admin_set_user_role')?.v.new_role).toBe('premium');
    expect(mockOps.find((o) => o.t === 'admin_sync_tier')?.v).toMatchObject({ new_tier: 'premium_plus', new_expires_at: '2099-01-01T00:00:00Z' });
    expect(mockOps.find((o) => o.t === 'user_memberships' && o.op === 'insert')?.v).toMatchObject({ notes: 'Dos', activated_by: 'nivel', expires_at: '2099-01-01T00:00:00Z' });
  });
  it('sin nivel, volver a cliente no le regala uno', async () => {
    await cambiarPermiso({ adminId: 'yo', userId: 'ana', permiso: 'cliente', panel: false });
    expect(mockOps.find((o) => o.t === 'admin_set_user_role')?.v.new_role).toBe('inicial');
    expect(mockOps.some((o) => o.t === 'admin_sync_tier')).toBe(false);
  });
  it('el panel completo que la base revierte en silencio se dice', async () => {
    mockRespuesta = (o) => (o.op === 'update' ? [{ full_admin_panel: false }] : []);
    await expect(ponerPanel({ adminId: 'yo', userId: 'ana', completo: true })).rejects.toThrow('Solo un SuperAdmin');
    expect(mockOps.some((o) => o.t === 'admin_audit_log')).toBe(false);
  });
  it('closer: reactiva al que ya estaba y crea al que no', async () => {
    mockRespuesta = (o) => (o.op === 'update' ? [{ user_id: 'ana' }] : []);
    await ponerCloser({ adminId: 'yo', userId: 'ana', nombre: 'Ana Ruiz', activo: true });
    expect(pasos()).toEqual(['sales_closers:update', 'admin_audit_log:insert']);
    mockOps.length = 0; mockRespuesta = () => [];
    await ponerCloser({ adminId: 'yo', userId: 'ana', nombre: 'Ana Ruiz', activo: true });
    expect(mockOps[1]).toMatchObject({ op: 'insert', v: { user_id: 'ana', nombre: 'Ana Ruiz', activo: true } });
  });
  it('el equipo incluye a quien solo vende', async () => {
    mockRespuesta = (o) => (o.t === 'sales_closers' ? [{ user_id: 'caro' }] : [{ id: 'caro' }, { id: 'yo', is_admin: true }]);
    expect((await fetchEquipo()).map(comoSeLlama)).toEqual(['Closer', 'Administrador']);
    expect(mockOps[1].filtros[0]).toEqual(['or', 'is_admin.eq.true,is_mentor.eq.true,id.in.(caro)']);
  });
});

describe('las pantallas', () => {
  const props = { id: 'ana', yo: 'yo', nombre: 'Ana', nombreCompleto: 'Ana Ruiz', alCambiar: jest.fn() };
  it('Su nivel ofrece el que compró y, al guardarlo, avisa a quien la abrió', async () => {
    mockVentas.mockResolvedValue({ llamadas: [llamada({ programa_id: 'c' })], contratos: [], programas: PROGRAMAS });
    mockRespuesta = (o) => (o.op === 'insert' ? { id: 'nueva' } : []);
    render(<SuNivel {...props} />);
    fireEvent.press(await screen.findByText('DAR TRES'));
    await act(async () => { fireEvent.press(screen.getByText('DAR ESTE NIVEL')); });
    await waitFor(() => expect(props.alCambiar).toHaveBeenCalled());
    expect(mockOps.find((o) => o.op === 'insert')?.v).toMatchObject({ notes: 'Tres', expires_at: null });
  });
  it('sin panel completo no se lee ni se muestra nada', async () => {
    mockPanel = false;
    render(<SuNivel {...props} />);
    expect(screen.getByText('Esto lo maneja el panel completo.')).toBeTruthy();
    expect(mockOps).toHaveLength(0);
  });
  it('un fallo de lectura no se muestra como «sin nivel»', async () => {
    mockVentas.mockRejectedValue(new Error('red'));
    render(<SuNivel {...props} />);
    expect(await screen.findByText('No pudimos leer su nivel.')).toBeTruthy();
  });
  it('Su permiso: quien no es SuperAdmin no ve cómo nombrar administradores', async () => {
    mockRespuesta = (o) => (o.t === 'profiles' ? { is_admin: o.filtros[0][2] === 'yo', full_admin_panel: o.filtros[0][2] === 'yo' } : o.t === 'sales_closers' ? [{ user_id: 'ana' }] : []);
    render(<SuPermiso {...props} />);
    expect(await screen.findByText('Ana es Closer.')).toBeTruthy();
    expect(screen.getByText('Mentor')).toBeTruthy();
    expect(screen.queryByText('Administrador')).toBeNull();
    fireEvent.press(screen.getByText('Mentor'));
    expect(mockAlertas[0][1]).toContain('Sigue entrando a Ventas');
  });
  it('nadie cambia su propio permiso', async () => {
    mockRespuesta = (o) => (o.t === 'profiles' ? { is_admin: true, is_superadmin: true } : []);
    render(<SuPermiso {...props} id="yo" />);
    expect(await screen.findByText('Eres SuperAdmin.')).toBeTruthy();
    expect(screen.queryByText('Cliente')).toBeNull();
  });
});
