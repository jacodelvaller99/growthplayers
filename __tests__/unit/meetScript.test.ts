/**
 * Corre de verdad el programa que el mentor pega en Google, con una agenda de
 * mentira. Lo que importa: qué sale de su cuenta y qué no.
 */
import { meetScript } from '@/lib/meetScript';

const NOTAS = (fileId: string) => ({ fileId, title: 'Notas de Gemini' });
const yo = { email: 'dir@polarisgrowthinstitute.com', self: true };
const cita = (summary: string, invitados: string[], attachments: object[]) => ({
  summary, attendees: [yo, ...invitados.map((email) => ({ email }))], attachments, start: { dateTime: '2026-12-08T09:00:00-05:00' },
});

function correr(citas: object[], opciones: { falla?: boolean; actualizado?: Date; texto?: string; guardado?: Record<string, string> } = {}) {
  const enviados: Record<string, unknown>[] = [];
  const guardado = opciones.guardado ?? {};
  const mundo = {
    ScriptApp: {},
    console: { log: () => undefined },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => guardado[k], setProperty: (k: string, v: string) => { guardado[k] = v; } }) },
    Calendar: { Events: { list: () => ({ items: citas }) } },
    DriveApp: { getFileById: () => ({
      getMimeType: () => 'application/vnd.google-apps.document',
      getLastUpdated: () => opciones.actualizado ?? new Date('2026-12-08T16:00:00Z'),
      getName: () => 'One to One: 2026/12/08 09:01 GMT-05:00 - Notas de Gemini',
    }) },
    DocumentApp: { openById: () => ({ getTabs: () => ['notas', 'transcripción'].map((t) => ({
      asDocumentTab: () => ({ getBody: () => ({ getText: () => opciones.texto ?? t.repeat(200) }) }), getChildTabs: () => [],
    })) }) },
    UrlFetchApp: { fetch: (_: string, o: { payload: string; headers: Record<string, string> }) => {
      const cuerpo = JSON.parse(o.payload);
      if (!opciones.falla || cuerpo.latido) enviados.push({ ...cuerpo, enlace: o.headers['x-meet-token'] });
      return { getResponseCode: () => (opciones.falla && !cuerpo.latido ? 500 : 200) };
    } },
  };
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  new Function(...Object.keys(mundo), `${meetScript('https://x/f', 'anon', 'enlace-1')}\nrevisar();`)(...Object.values(mundo));
  return { sesiones: enviados.filter((e) => !e.latido), latidos: enviados.filter((e) => e.latido).length, guardado };
}

describe('meetScript', () => {
  it('manda la sesión con el correo de la cita, su hora real y todas las pestañas', () => {
    const { sesiones, latidos } = correr([cita('One to One - Diego', ['diego@x.com'], [NOTAS('doc1')])]);
    expect(sesiones).toHaveLength(1);
    expect(sesiones[0]).toMatchObject({
      action: 'meet', file_id: 'doc1', email: 'diego@x.com', started_at: '2026-12-08T09:01:00-05:00', enlace: 'enlace-1',
    });
    expect(sesiones[0]!.text).toContain('transcripción');
    expect(latidos).toBe(1);
  });

  it('lo personal, lo del equipo y la clase grupal no salen de Google', () => {
    const { sesiones } = correr([
      cita('Cita médica', ['a@x.com'], [NOTAS('d1')]),
      cita('Reunion de Equipo Polaris', ['a@x.com'], [NOTAS('d2')]),
      cita('Sesión de Mentalidad', ['a@x.com'], [NOTAS('d3')]),
      cita('One to one', [], [NOTAS('d4')]),
      cita('One to one', ['a@x.com', 'b@x.com'], [NOTAS('d5')]),
      cita('One to one', ['a@x.com'], [{ fileId: 'v', title: 'One to one - Recording' }]),
    ]);
    expect(sesiones).toEqual([]);
  });

  it('una cita que se repite cada semana arrastra las notas: se mandan una vez', () => {
    const c = cita('One to one - Diony', ['d@x.com'], [NOTAS('doc1')]);
    expect(correr([c, c]).sesiones).toHaveLength(1);
  });

  it('si Polaris falla no la da por enviada; recién escritas o vacías esperan', () => {
    const c = [cita('One to one', ['d@x.com'], [NOTAS('doc1')])];
    expect(correr(c, { falla: true }).guardado).toEqual({});
    expect(correr(c, { actualizado: new Date() }).sesiones).toEqual([]);
    expect(correr(c, { texto: 'corto' }).sesiones).toEqual([]);
  });
});
