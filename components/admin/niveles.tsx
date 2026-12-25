/** Su nivel (lo que compró) y su permiso (lo que abre del panel). Dos pantallas, una decisión en cada una. */
import { useCallback, useEffect, useState } from 'react';

import { Boton, Campo, Cargando, Discreto, Lista, Marcar, Nota, Partes, Paso, Pliegue } from '@/components/admin/paso';
import { useFullPanel } from '@/hooks/use-admin-role';
import { showAlert } from '@/lib/confirm';
import { cambiarPermiso, darNivel, fetchMarcas, fetchMembresias, ponerCloser, ponerPanel, quitarNivel } from '@/lib/admin/niveles';
import {
  actualDe, CLOSER, comoSeLlama, compradoPor, cuantoDura, faltaEnFecha, hastaPropuesta, nivelesDe, permisoDe, PERMISOS, puedeCambiar,
  type Actual, type Marcas, type Nivel, type Permiso,
} from '@/lib/admin/nivelesLogic';
import { fetchVentas } from '@/lib/admin/ventas';
import { formatDay } from '@/lib/mentorPrepLogic';
import { localDateKey } from '@/lib/utils';

const dia = (iso: string) => localDateKey(new Date(iso));
export const hastaCuando = (a: Actual) => (!a.vence ? 'No vence' : `${a.vencido ? 'Venció' : 'Hasta'} el ${formatDay(a.vence)}`);
export const nombreDelNivel = (a: Actual | null) => (!a ? 'Sin nivel' : a.nivel ?? 'Acceso de antes, sin nivel');
const motivo = (e: unknown) => (e instanceof Error || (e && typeof e === 'object' && 'message' in e) ? String((e as Error).message) : '');

interface Props { id: string; yo: string; nombre: string; alCambiar: () => void }

function SinPermiso() {
  return <Paso titulo="Esto lo maneja el panel completo." detalle="Pídeselo a quien administra Polaris." />;
}

export function SuNivel({ id, yo, nombre, alCambiar }: Props) {
  const completo = useFullPanel();
  const [d, setD] = useState<{ niveles: Nivel[]; actual: Actual | null; comprado: string | null } | null>(null);
  const [falla, setFalla] = useState(false);
  const [elegido, setElegido] = useState<Nivel | null>(null);
  const [fecha, setFecha] = useState('');
  const [sinFin, setSinFin] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; error?: boolean } | null>(null);

  const load = useCallback(async () => {
    setFalla(false);
    try {
      const [v, ms] = await Promise.all([fetchVentas(), fetchMembresias(id)]);
      setD({ niveles: nivelesDe(v.programas), actual: actualDe(ms), comprado: compradoPor(v, id) });
    } catch { setFalla(true); }
  }, [id]);
  useEffect(() => { if (completo) load(); }, [completo, load]);

  if (!completo) return <SinPermiso />;
  if (falla) return <Paso titulo="No pudimos leer su nivel." detalle="Puede ser la conexión."><Boton label="INTENTAR DE NUEVO" onPress={load} /></Paso>;
  if (!d) return <Cargando />;
  const { niveles, actual, comprado } = d;
  const hoy = localDateKey(new Date());
  const falta = comprado && (actual?.nivel !== comprado || actual.vencido) ? niveles.find((n) => n.nombre === comprado) : undefined;

  const elegir = (n: Nivel) => {
    setElegido(n); setAviso(null);
    setSinFin(n.meses === null);
    setFecha(hastaPropuesta(n, actual, hoy, dia));
  };
  const guardar = async (accion: () => Promise<void>, listo: string) => {
    if (ocupado) return;
    setOcupado(true); setAviso(null);
    try {
      await accion();
      setElegido(null); setAviso({ texto: listo }); alCambiar();
      await load();
    } catch (e) {
      setAviso({ texto: `No se guardó. ${motivo(e) || 'Inténtalo de nuevo.'}`, error: true });
    }
    setOcupado(false);
  };

  if (elegido) {
    const mal = faltaEnFecha(fecha, sinFin, hoy);
    return (
      <Paso key={elegido.id} titulo={`${elegido.nombre} para ${nombre}.`} volver={() => setElegido(null)}
        pie={<Nota>Queda en el historial. No le llega ningún correo.</Nota>}>
        {!sinFin && <Campo label="¿Hasta cuándo?" ayuda={mal || (elegido.meses ? `Dura ${cuantoDura(elegido.meses)}, como dice su contrato.` : undefined)} value={fecha} onChangeText={setFecha} placeholder="2027-04-30" autoCorrect={false} />}
        <Marcar items={[{ key: 'fin', titulo: 'De por vida', hecho: sinFin, onPress: () => setSinFin((x) => !x) }]} />
        {aviso?.error && <Nota error>{aviso.texto}</Nota>}
        <Boton label="DAR ESTE NIVEL" busy={ocupado} disabled={!!mal} onPress={() => {
          void guardar(
            () => darNivel({ adminId: yo, userId: id, nivel: elegido, hasta: sinFin ? null : new Date(`${fecha.trim()}T23:59:59`).toISOString() }),
            `Listo. ${nombre} ya tiene ${elegido.nombre}.`,
          );
        }} />
        <Pliegue titulo="Qué incluye">{elegido.incluye.map((x) => <Nota key={x}>{x}</Nota>)}</Pliegue>
      </Paso>
    );
  }
  return (
    <Paso
      titulo={`${nombreDelNivel(actual)}.`}
      detalle={[actual && hastaCuando(actual), falta && `Compró ${falta.nombre}`].filter(Boolean).map((x) => `${x}.`).join(' ') || `${nombre} entra a la app, pero solo ve lo básico.`}
      pie={actual && (
        <Discreto peligro label="Quitarle el acceso" disabled={ocupado} onPress={() => showAlert(
          'Quitar el acceso', `${nombre} conserva su cuenta y todo lo que ha registrado, pero solo verá lo básico.`,
          [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Quitar', style: 'destructive', onPress: () => { void guardar(() => quitarNivel({ adminId: yo, userId: id }), `${nombre} quedó sin nivel.`); } },
          ],
        )} />
      )}>
      {aviso && <Nota error={aviso.error}>{aviso.texto}</Nota>}
      {falta && <Boton label={`DAR ${falta.nombre.toUpperCase()}`} onPress={() => elegir(falta)} />}
      {niveles.length === 0 && <Nota>No hay programas activos en los contratos.</Nota>}
      <Lista items={niveles.map((n) => ({
        key: n.id, titulo: n.nombre, detalle: actual?.nivel === n.nombre ? 'Lo tiene. Toca para renovar' : cuantoDura(n.meses), onPress: () => elegir(n),
      }))} />
    </Paso>
  );
}

export function SuPermiso({ id, yo, nombre, nombreCompleto, alCambiar }: Props & { nombreCompleto: string }) {
  const completo = useFullPanel();
  const [m, setM] = useState<{ suyas: Marcas; soySuper: boolean } | null>(null);
  const [falla, setFalla] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; error?: boolean } | null>(null);
  const load = useCallback(async () => {
    setFalla(false);
    try {
      const [suyas, mias] = await Promise.all([fetchMarcas(id), fetchMarcas(yo)]);
      setM({ suyas, soySuper: !!mias.is_superadmin });
    } catch { setFalla(true); }
  }, [id, yo]);
  useEffect(() => { if (completo) load(); }, [completo, load]);

  if (!completo) return <SinPermiso />;
  if (falla) return <Paso titulo="No pudimos leer su permiso." detalle="Puede ser la conexión."><Boton label="INTENTAR DE NUEVO" onPress={load} /></Paso>;
  if (!m) return <Cargando />;
  const { suyas, soySuper } = m;
  const actual = permisoDe(suyas);
  const info = PERMISOS.find((p) => p.id === actual)!;
  const panel = !!suyas.full_admin_panel;
  const vende = !!suyas.closer;
  const titulo = comoSeLlama(suyas);

  if (id === yo) return <Paso titulo={`Eres ${titulo}.`} detalle="Tu propio permiso no lo puedes cambiar tú. Así nadie se queda fuera por error." />;

  const guardar = async (accion: () => Promise<void>, listo: string) => {
    if (ocupado) return;
    setOcupado(true); setAviso(null);
    try { await accion(); setAviso({ texto: listo }); } catch (e) { setAviso({ texto: motivo(e) || 'No se guardó. Inténtalo de nuevo.', error: true }); }
    alCambiar();
    await load();
    setOcupado(false);
  };
  const elegir = (p: Permiso) => {
    const nuevo = PERMISOS.find((x) => x.id === p)!;
    const pierde = actual === 'mentor' ? ' Si atiende clientes, pásalos después a otra persona en El equipo.' : '';
    const sigue = vende ? ' Sigue entrando a Ventas como closer.' : '';
    showAlert(`${nombre}: ${nuevo.titulo}`, `${p === 'cliente' && vende ? 'Usa la app.' : nuevo.detalle}${sigue}${pierde}`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Cambiar', onPress: () => { void guardar(() => cambiarPermiso({ adminId: yo, userId: id, permiso: p, panel }), `Listo. ${nombre} es ${nuevo.titulo}.`); } },
    ]);
  };
  const otros = PERMISOS.filter((p) => p.id !== actual && puedeCambiar(soySuper, actual, p.id));
  const esAdmin = actual === 'admin' || actual === 'superadmin';
  const marcas = [
    ...(esAdmin && soySuper ? [{
      key: 'panel', titulo: 'Ve el panel completo', detalle: 'Ventas, dinero, niveles, permisos y equipo', hecho: panel, busy: ocupado,
      onPress: () => { void guardar(() => ponerPanel({ adminId: yo, userId: id, completo: !panel }), panel ? 'Listo. Ya no ve ventas ni dinero.' : 'Listo. Ya ve el panel completo.'); },
    }] : []),
    // Con el panel completo ya ve todas las ventas: solo se muestra si hay algo que quitar.
    ...(vende || !(esAdmin && panel) ? [{
      key: 'closer', titulo: 'Vende: es closer', detalle: 'Entra a Ventas y ve solo sus llamadas', hecho: vende, busy: ocupado,
      onPress: () => { void guardar(() => ponerCloser({ adminId: yo, userId: id, nombre: nombreCompleto, activo: !vende }), vende ? 'Listo. Ya no entra a Ventas. Sus llamadas siguen en el tablero.' : 'Listo. Ya entra a Ventas.'); },
    }] : []),
  ];
  return (
    <Paso titulo={`${nombre} es ${titulo}.`} detalle={vende && actual === 'cliente' ? CLOSER.detalle : info.detalle}
      pie={!soySuper && <Nota>Solo un SuperAdmin nombra o quita administradores.</Nota>}>
      {aviso && <Nota error={aviso.error}>{aviso.texto}</Nota>}
      {ocupado && <Nota>Guardando…</Nota>}
      {marcas.length > 0 && <Marcar items={marcas} />}
      {otros.length > 0 && (
        <>
          <Partes partes={[['Cambiar a', 'Su nivel y sus datos no se tocan.']]} />
          <Lista items={otros.map((p) => ({ key: p.id, titulo: p.titulo, detalle: p.detalle, onPress: () => elegir(p.id) }))} />
        </>
      )}
    </Paso>
  );
}