/** Sus puertas — qué puede abrir esta persona, uno por uno, y cada cambio que se le ha hecho. */
import { useCallback, useEffect, useState } from 'react';

import { Boton, Cargando, Discreto, Lista, Nota, Partes, Paso, Pliegue } from '@/components/admin/paso';
import { useFullPanel } from '@/hooks/use-admin-role';
import { cambiosDe, ponerExcepcion, puertasDe, type CambioDeAcceso } from '@/lib/admin/puertas';
import { fetchUsers } from '@/lib/admin/queries';
import { formatDay } from '@/lib/mentorPrepLogic';
import { logSilentError } from '@/lib/observability';
import { estaAbierta, leerCambio, MOTIVO, type Motivo } from '@/lib/puertasLogic';

export function SusPuertas({ id, nombre }: { id: string; nombre: string }) {
  const completo = useFullPanel();
  const [puertas, setPuertas] = useState<{ id: string; nombre: string; motivo: Motivo }[] | null>(null);
  const [falla, setFalla] = useState(false);
  const [cual, setCual] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; error?: boolean } | null>(null);
  const load = useCallback(async () => {
    setFalla(false);
    try { setPuertas(await puertasDe(id)); } catch (e) { logSilentError('admin.susPuertas', e); setFalla(true); }
  }, [id]);
  useEffect(() => { if (completo) void load(); }, [completo, load]);

  if (!completo) return <Paso titulo="Esto lo maneja el panel completo." detalle="Pídeselo a quien administra Polaris." />;
  if (falla) return <Paso titulo="No pudimos leer sus puertas." detalle="Puede ser la conexión."><Boton label="INTENTAR DE NUEVO" onPress={() => { void load(); }} /></Paso>;
  if (!puertas) return <Cargando />;

  const p = puertas.find((x) => x.id === cual);
  if (p) {
    const abierta = estaAbierta(p.motivo);
    const guardar = async (valor: boolean | null, texto: string) => {
      setOcupado(true); setAviso(null);
      try { await ponerExcepcion(p.id, id, valor); setAviso({ texto }); setCual(null); await load(); }
      catch (e) { logSilentError('admin.puerta.guardar', e); setAviso({ texto: 'No se guardó. Inténtalo de nuevo.', error: true }); }
      setOcupado(false);
    };
    return (
      <Paso key={p.id} titulo={`${p.nombre}: ${abierta ? 'abierta' : 'cerrada'} para ${nombre}.`} detalle={`${MOTIVO[p.motivo]}.`} volver={() => { setCual(null); setAviso(null); }}
        pie={p.motivo.startsWith('persona_') && <Discreto label="Volver a la regla general" disabled={ocupado} onPress={() => { void guardar(null, `${p.nombre} vuelve a la regla general.`); }} />}>
        {aviso?.error && <Nota error>{aviso.texto}</Nota>}
        {p.motivo === 'administrador'
          ? <Nota>Quien administra abre todas las puertas. Para cerrarle una, primero cambia su permiso.</Nota>
          : <Boton label={abierta ? 'CERRÁRSELA' : 'ABRÍRSELA'} busy={ocupado} onPress={() => { void guardar(!abierta, `Listo. ${p.nombre} está ${abierta ? 'cerrada' : 'abierta'} para ${nombre}.`); }} />}
        {abierta && p.motivo !== 'administrador' && <Nota>Si la cierras, lo que guardó ahí no se borra.</Nota>}
      </Paso>
    );
  }
  return (
    <Paso titulo={`Qué puede abrir ${nombre}.`} detalle="Toca un espacio para abrirlo o cerrarlo solo para esta persona.">
      {aviso && <Nota error={aviso.error}>{aviso.texto}</Nota>}
      <Lista items={puertas.map((x) => ({ key: x.id, titulo: x.nombre, detalle: MOTIVO[x.motivo], onPress: () => { setAviso(null); setCual(x.id); } }))} />
      <Pliegue titulo="Cada cambio que se le ha hecho"><Cambios id={id} nombres={Object.fromEntries(puertas.map((x) => [x.id, x.nombre]))} /></Pliegue>
    </Paso>
  );
}

/** Se monta al desplegar. */
function Cambios({ id, nombres }: { id: string; nombres: Record<string, string> }) {
  const [d, setD] = useState<{ cambios: CambioDeAcceso[]; quien: Record<string, string> } | null>(null);
  const [falla, setFalla] = useState(false);
  useEffect(() => {
    Promise.all([cambiosDe(id), fetchUsers()]).then(
      ([cambios, us]) => setD({ cambios, quien: Object.fromEntries(us.map((u) => [u.id, u.name])) }),
      (e) => { logSilentError('admin.cambios', e); setFalla(true); },
    );
  }, [id]);
  if (falla) return <Nota error>No pudimos leer los cambios.</Nota>;
  if (!d) return <Nota>Buscándolos…</Nota>;
  const filas = d.cambios.flatMap((c) => {
    const texto = leerCambio(c, nombres);
    return texto ? [[`${formatDay(c.created_at)}, ${c.admin_id ? d.quien[c.admin_id] ?? 'Equipo' : 'automático'}`, texto] as const] : [];
  });
  return filas.length ? <Partes partes={filas} /> : <Nota>Todavía no hay cambios anotados.</Nota>;
}
