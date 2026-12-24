// ─── lib/admin/flujoLogic.ts — Hoy, la ficha fija, los acuerdos y el buscador ───
import { PERFILES, TEMAS_LUNES } from '@/data/fabrica';
import { SESSION_TOPICS } from '@/data/sessionTopics';
import type { BoardClient } from '@/lib/admin/boardLogic';
import {
  accesosPorVencer, aprobarPlan, armarFicha, buscarDestinos, comoEsta, decisionesDeHoy, fichasDe, itemsDelPlan,
  juntarAcuerdos, lineas, nuevaFechaDeAcceso, planCorregido, porAprobar, resumenDeSesion,
} from '@/lib/admin/flujoLogic';
import type { AdminMentorshipSession } from '@/lib/admin/queries';
import type { UserMembership } from '@/lib/admin/types';
import type { MemorySummaryRow } from '@/lib/memoryLogic';

const HOY = new Date('2026-12-22T12:00:00').getTime();
const DIA = 86_400_000;
const en = (dias: number) => new Date(HOY + dias * DIA).toISOString();
const cliente = (p: Partial<BoardClient>) => ({ user_id: 'u1', name: 'Ana', stage: 'silent', reason: '', daysSilent: 9, ...p }) as BoardClient;
const sesion = (p: Partial<AdminMentorshipSession>): AdminMentorshipSession =>
  ({ id: 's1', week: 3, session_date: '2026-12-10', notes: 'Notas', action_plan: [], created_at: en(-12), client_id: null, ...p });
const resumen = (p: Partial<MemorySummaryRow>): MemorySummaryRow =>
  ({ summary: '', key_topics: [], commitments: [], unresolved_questions: [], emotional_tone: '', suggested_next_focus: '', ...p });
const memb = (p: Partial<UserMembership>) => ({ id: 'm', user_id: 'u1', user_name: 'Ana', status: 'active', product: 'polaris', activated_by: '', activated_at: '', ...p }) as UserMembership;

describe('decisionesDeHoy', () => {
  it('una por tipo y en orden: cliente, acceso, grabación, reportes, lunes', () => {
    const d = decisionesDeHoy({
      ahora: HOY,
      clientes: [cliente({ user_id: 'ok', stage: 'onPlan' }), cliente({}), cliente({ user_id: 'u2' })],
      vencen: [{ userId: 'u3', nombre: 'Luis', expira: en(3) }],
      grabacion: { id: 'g', nombre: 'Audio', fecha: '2026-12-20', segundos: 1800 },
      reportes: 2,
      temaLunes: { indice: 1, nombre: 'Dinero' },
    });
    expect(d.map((x) => x.id)).toEqual(['cliente:u1', 'acceso:u3', 'grabacion:g', 'reportes', 'lunes:1']);
    expect(d[0]!.detalle).toBe('Lleva 9 días sin registrarse.');
    expect(d[2]!.detalle).toContain('30 minutos');
  });
  it('un acceso que vence en tres semanas todavía no es de hoy; sin nada, nada', () => {
    expect(decisionesDeHoy({ ahora: HOY, clientes: [], vencen: [{ userId: 'u', nombre: 'L', expira: en(20) }] })).toEqual([]);
  });
});

it('una ficha por aprobar es lo primero de Hoy', () => {
  const d = decisionesDeHoy({ ahora: HOY, clientes: [], ficha: { id: 'g1', nombre: 'Ana' }, reportes: 1 });
  expect(d.map((x) => x.id)).toEqual(['ficha:g1', 'reportes']);
  expect(d[0]!.titulo).toBe('Aprueba la ficha de Ana.');
});

describe('accesos', () => {
  it('cuenta la fecha más lejana por persona e ignora a quien tiene algo sin vencimiento', () => {
    const r = accesosPorVencer([
      memb({ expires_at: en(2) }), memb({ expires_at: en(90) }),
      memb({ user_id: 'u2', expires_at: en(5) }), memb({ user_id: 'u2', expires_at: null }),
      memb({ user_id: 'u3', user_name: 'Luis', expires_at: en(10) }), memb({ user_id: 'u4', status: 'cancelled', expires_at: en(1) }),
    ], HOY);
    expect(r.map((x) => x.userId)).toEqual(['u3']);
  });
  it('renovar suma 30 días a lo que queda, o desde hoy si ya venció', () => {
    expect(nuevaFechaDeAcceso(en(5), HOY)).toBe(en(35));
    expect(nuevaFechaDeAcceso(en(-40), HOY)).toBe(en(30));
  });
});

describe('la ficha', () => {
  it('junta reparto, resumen y sesión en sus ocho partes', () => {
    const s = sesion({ action_plan: ['Llamar al socio', { title: 'Dormir 7 horas', source: 'auto' }] });
    const r = resumen({ source_id: 's1', emotional_tone: 'Cansado', unresolved_questions: ['El socio'], suggested_next_focus: 'Delegar', key_topics: ['Dinero'] });
    const f = armarFicha(s, { summary: 'S', talked: ['Ventas'], improve: ['Soltar'], commitments: [] }, r, 'Norman');
    expect(f).toMatchObject({ hablado: 'Ventas', descubrio: 'Soltar', compromisos: 'Llamar al socio\nDormir 7 horas', pendiente: 'El socio', proxima: 'Delegar', tono: 'Cansado' });
    expect(f.fecha).toContain('semana 3');
    expect(f.fecha).toContain('Norman');
  });
  it('sin reparto no se inventa nada: queda vacío', () => {
    expect(armarFicha(sesion({}), null, null, null)).toMatchObject({ hablado: '', descubrio: '', pendiente: '', proxima: '' });
  });
  it('encuentra el resumen de una grabación por su texto', () => {
    const r = resumen({ source_type: 'plaud', source_id: 'archivo', summary: 'Notas' });
    expect(resumenDeSesion(sesion({}), [resumen({ source_id: 'otro' }), r])).toBe(r);
  });
  it('aprobar deja de marcar por aprobar y no pierde lo cumplido', () => {
    const s = sesion({ action_plan: [{ text: 'A', source: 'auto', done: true }] });
    expect(porAprobar(s)).toBe(true);
    const plan = aprobarPlan(itemsDelPlan(s));
    expect(porAprobar({ week: 3, action_plan: plan })).toBe(false);
    expect(plan[0]!.done).toBe(true);
  });
  it('corregir conserva lo cumplido y limpia viñetas', () => {
    const plan = planCorregido([{ text: 'Llamar al socio', week: 2, source: 'auto', done: true }], '- llamar al socio\n\n2. Dormir', 3);
    expect(plan).toEqual([
      { text: 'llamar al socio', week: 2, source: 'manual', done: true },
      { text: 'Dormir', week: 3, source: 'manual', done: false },
    ]);
    expect(lineas('3 horas de sueño')).toEqual(['3 horas de sueño']);
  });
  it('lista solo sesiones con contenido, la más reciente primero', () => {
    expect(fichasDe([
      sesion({ id: 'a', session_date: '2026-11-01' }), sesion({ id: 'b' }), sesion({ id: 'c', notes: ' ' }),
    ]).map((x) => x.id)).toEqual(['b', 'a']);
  });
});

describe('juntarAcuerdos', () => {
  it('el mismo acuerdo en dos lugares es uno solo y guarda los dos orígenes', () => {
    const r = juntarAcuerdos(
      [sesion({ action_plan: [{ text: 'Llamar al socio' }] })],
      [{ id: 't1', title: 'llamar al socio', status: 'completed' }, { id: 't2', title: 'Otra', status: 'canceled' }],
      [{ id: 'w1', week: 1, title: 'Caminar', completed: false, completed_at: null }],
    );
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ hecho: true, cuando: 'Semana 3' });
    expect(r[0]!.origenes).toEqual([{ tipo: 'plan', sesion: 's1', indice: 0 }, { tipo: 'tarea', id: 't1' }]);
  });
});

describe('comoEsta', () => {
  const ci = (dias: number, p = {}) => ({ date: en(-dias).slice(0, 10), energy: 7, clarity: 7, stress: 4, sleep: 7, ...p });
  it('dice una sola cosa, la que más pesa', () => {
    expect(comoEsta([], HOY).titulo).toBe('Aún no sabemos cómo está.');
    expect(comoEsta([ci(12)], HOY).titulo).toBe('Lleva 12 días sin registrarse.');
    expect(comoEsta([ci(1, { sleep: 3, stress: 9 })], HOY).titulo).toBe('Durmió mal esta semana.');
    expect(comoEsta([ci(1)], HOY).titulo).toBe('Está bien esta semana.');
  });
});

describe('buscarDestinos', () => {
  const destinos = [
    { titulo: 'María José', claves: 'cliente', ruta: '1' },
    { titulo: 'Contraseña de María José', claves: 'clave acceso', ruta: '2' },
    { titulo: 'Historial', claves: 'cambios auditoría', ruta: '3' },
  ];
  it('sin tildes, en cualquier orden, con todas las palabras', () => {
    expect(buscarDestinos('maria', destinos).map((d) => d.ruta)).toEqual(['1', '2']);
    expect(buscarDestinos('maria contrasena', destinos).map((d) => d.ruta)).toEqual(['2']);
    expect(buscarDestinos('auditoria', destinos)).toHaveLength(1);
    expect(buscarDestinos('  ', destinos)).toEqual([]);
  });
});

describe('fábrica', () => {
  it('cuatro perfiles completos y temas que Hoy reconoce', () => {
    expect(PERFILES).toHaveLength(4);
    for (const p of PERFILES) { expect(p.mentoria.length).toBeGreaterThan(1); expect(p.anuncio.length).toBeGreaterThan(1); }
    for (const t of TEMAS_LUNES) expect(SESSION_TOPICS as readonly string[]).toContain(t.nombre);
  });
});

it('Hoy avisa la cuota vencida más vieja y cuántas más hay', () => {
  const cobro = { id: 'q', cliente: 'Ana', monto: '500 USD', dias: 1, mas: 2 };
  expect(decisionesDeHoy({ clientes: [], cobro })[0]).toMatchObject({
    titulo: 'Cóbrale a Ana.', detalle: 'Debe 500 USD desde hace 1 día. Hay 2 cuotas vencidas más.', ruta: '/admin/tablero?v=cobros',
  });
  expect(decisionesDeHoy({ clientes: [], cobro: undefined })).toEqual([]);
});

it('Hoy avisa a quién volver a llamar y cuántas personas más hay', () => {
  const seguimiento = { id: 's', cliente: 'Ana', cuando: 'Atrasada 3 días', mas: 1 };
  expect(decisionesDeHoy({ clientes: [], seguimiento })[0]).toMatchObject({
    titulo: 'Vuelve a llamar a Ana.', detalle: 'Atrasada 3 días. Hay 1 persona más por llamar.', ruta: '/admin/tablero?v=llamadas',
  });
});
