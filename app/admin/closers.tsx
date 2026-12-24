/** Closers — quién vende. Usan toda la app y, en el admin, solo Ventas con sus llamadas (lo impone la base). */
import { useCallback, useEffect, useState } from 'react';

import { Boton, Campo, Cargando, Discreto, Lista, Nota, Partes, Paso } from '@/components/admin/paso';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { claveTemporal } from '@/lib/admin/actions';
import { activarCloser, agregarCloser, fetchClosers, type CloserFila } from '@/lib/admin/ventas';
import { logSilentError } from '@/lib/observability';

export default function ClosersScreen() {
  const { userId: adminId } = useLifeFlow();
  const [lista, setLista] = useState<CloserFila[] | null>(null);
  const [falla, setFalla] = useState(false);
  const [quien, setQuien] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState<{ nombre: string; correo: string; clave: string } | null>(null);
  const [listo, setListo] = useState<{ correo: string; clave: string | null } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(() => {
    setFalla(false);
    return fetchClosers().then(setLista, (e) => { logSilentError('admin.closers', e); setFalla(true); });
  }, []);
  useEffect(() => { void cargar(); }, [cargar]);

  if (falla) {
    return (
      <Paso titulo="No pudimos leer los closers." detalle="Puede ser la conexión.">
        <Boton label="INTENTAR DE NUEVO" onPress={() => { void cargar(); }} />
      </Paso>
    );
  }
  if (!lista) return <Cargando />;

  if (listo) {
    return (
      <Paso key="listo" volver={false} titulo="Ya puede entrar."
        detalle={listo.clave ? 'Compártele estos datos por un canal privado. La contraseña no se vuelve a mostrar aquí.' : 'Ya tenía cuenta: entra con su contraseña de siempre.'}>
        <Partes partes={[['Correo', listo.correo], ...(listo.clave ? [['Contraseña temporal', listo.clave] as const] : [])]} />
        <Boton label="LISTO" onPress={() => setListo(null)} />
      </Paso>
    );
  }

  if (nuevo) {
    const crear = async () => {
      if (!nuevo.nombre.trim()) { setError('Falta el nombre.'); return; }
      if (!/^\S+@\S+\.\S+$/.test(nuevo.correo.trim())) { setError('Ese correo no parece completo.'); return; }
      if (nuevo.clave.length < 8) { setError('La contraseña necesita al menos 8 caracteres.'); return; }
      setOcupado(true); setError(null);
      try {
        const nueva = await agregarCloser({ adminId: adminId!, ...nuevo });
        setListo({ correo: nuevo.correo.trim(), clave: nueva ? nuevo.clave : null });
        setNuevo(null);
        await cargar();
      } catch (e) {
        logSilentError('admin.closers.agregar', e);
        setError('No se pudo agregar. Inténtalo de nuevo.');
      }
      setOcupado(false);
    };
    return (
      <Paso key="nuevo" titulo="Un closer nuevo." detalle="Usa toda la app de Polaris. En el admin entra solo a Ventas y ve solo sus llamadas.">
        <Campo label="Nombre" value={nuevo.nombre} onChangeText={(nombre) => setNuevo({ ...nuevo, nombre })} autoComplete="off" />
        <Campo label="Correo" value={nuevo.correo} onChangeText={(correo) => setNuevo({ ...nuevo, correo })} autoComplete="off"
          autoCapitalize="none" autoCorrect={false} keyboardType="email-address" />
        {!claveTemporal() && <Campo label="Contraseña temporal" ayuda="Mínimo 8 caracteres." value={nuevo.clave} autoCapitalize="none" autoCorrect={false}
          onChangeText={(clave) => setNuevo({ ...nuevo, clave })} autoComplete="off" />}
        {error && <Nota error>{error}</Nota>}
        <Boton label={ocupado ? 'UN MOMENTO…' : 'DARLE ACCESO'} busy={ocupado} onPress={() => { void crear(); }} />
        <Discreto label="Cancelar" onPress={() => { setNuevo(null); setError(null); }} disabled={ocupado} />
      </Paso>
    );
  }

  const c = lista.find((x) => x.user_id === quien);
  if (c) {
    const cambiar = async () => {
      setOcupado(true); setError(null);
      try { await activarCloser(c.user_id, !c.activo); await cargar(); setQuien(null); }
      catch (e) { logSilentError('admin.closers.activar', e); setError('No se guardó. Inténtalo de nuevo.'); }
      setOcupado(false);
    };
    return (
      <Paso key={c.user_id} titulo={c.activo ? `${c.nombre} entra a Ventas.` : `${c.nombre} ya no entra a Ventas.`}
        detalle={c.activo ? 'Si le quitas el acceso, sus llamadas se quedan en el tablero y sigue usando la app como cliente.' : 'Sus llamadas siguen en el tablero.'}>
        {error && <Nota error>{error}</Nota>}
        <Boton label={ocupado ? 'UN MOMENTO…' : c.activo ? 'QUITARLE EL ACCESO' : 'DARLE ACCESO DE NUEVO'} busy={ocupado} onPress={() => { void cambiar(); }} />
        <Discreto label="Volver a los closers" onPress={() => { setQuien(null); setError(null); }} disabled={ocupado} />
      </Paso>
    );
  }

  return (
    <Paso titulo={lista.length ? '¿Quién vende?' : 'Todavía no hay closers.'}
      detalle="Usan toda la app. En el admin ven solo sus llamadas, sus ventas y sus contratos. Nada de clientes, mentorías ni contenido."
      pie={<Nota>Para pasarle una llamada a un closer, ábrela en el tablero, en Llamadas.</Nota>}>
      <Boton label="AGREGAR UN CLOSER" onPress={() => setNuevo({ nombre: '', correo: '', clave: claveTemporal() ?? '' })} />
      <Lista items={lista.map((x) => ({ key: x.user_id, titulo: x.nombre, detalle: x.activo ? 'Con acceso' : 'Sin acceso', onPress: () => setQuien(x.user_id) }))} />
    </Paso>
  );
}
