/** Qué decir — el closer lee la última guía aprobada; el panel completo la escribe con las llamadas anteriores y la aprueba. */
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { Boton, Campo, Cargando, Discreto, Nota, Pliegue } from '@/components/admin/paso';
import { Franja, s, Titulo } from '@/components/admin/tableroVentas';
import { useFullPanel } from '@/hooks/use-admin-role';
import { alcanza, SECCIONES, type Guia, type LlamadaGrabada } from '@/lib/admin/guiaVentasLogic';
import { fetchSaleCalls } from '@/lib/admin/queries';
import { aprobarGuia, escribirGuia, fetchGuias } from '@/lib/admin/ventas';
import { logSilentError } from '@/lib/observability';
import { dayKeyOf } from '@/lib/utils';

const dia = (iso: string) => dayKeyOf(iso).split('-').reverse().join('/');

export function GuiaVentas() {
  const panel = useFullPanel();
  const [guias, setGuias] = useState<Guia[] | null>(null);
  const [llamadas, setLlamadas] = useState<LlamadaGrabada[] | null>(null);
  const [texto, setTexto] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState<'escribir' | 'aprobar' | null>(null);
  const [falla, setFalla] = useState(false);
  const [aviso, setAviso] = useState('');

  const cargar = useCallback(async () => {
    setFalla(false);
    try { setGuias(await fetchGuias()); } catch (e) { logSilentError('admin.guia', e); setFalla(true); }
  }, []);
  useEffect(() => { void cargar(); }, [cargar]);
  useEffect(() => { if (panel) fetchSaleCalls(365).then(setLlamadas); }, [panel]);

  if (falla) return <Franja><Titulo>No pudimos leer la guía.</Titulo><Boton label="INTENTAR DE NUEVO" onPress={() => { void cargar(); }} /></Franja>;
  if (!guias) return <Cargando />;

  const vigente = guias.find((g) => g.estado === 'aprobada');
  const borrador = panel && guias[0]?.estado === 'borrador' ? guias[0] : undefined;
  const hacer = async (que: 'escribir' | 'aprobar', f: () => Promise<void>, error: string) => {
    setOcupado(que); setAviso('');
    try { await f(); setTexto({}); await cargar(); } catch (e) { logSilentError('admin.guia', e); setAviso(error); }
    setOcupado(null);
  };
  const escribir = panel && (
    <>
      {llamadas && !alcanza(llamadas.length) && <Nota>Hacen falta llamadas de venta de al menos 3 personas para no señalar a nadie.</Nota>}
      {/* Secundario cuando ya hay algo que leer o aprobar. */}
      {vigente || borrador
        ? <Discreto label={ocupado === 'escribir' ? 'Escribiendo…' : 'Escribir otra con las llamadas'} disabled={!!ocupado || !llamadas || !alcanza(llamadas.length)}
            onPress={() => { void hacer('escribir', () => escribirGuia(llamadas!), 'La IA no la terminó. Inténtalo de nuevo.'); }} />
        : <Boton label={ocupado === 'escribir' ? 'ESCRIBIENDO…' : 'ESCRIBIRLA CON LAS LLAMADAS'} busy={ocupado === 'escribir'} disabled={!llamadas || !alcanza(llamadas.length)}
            onPress={() => { void hacer('escribir', () => escribirGuia(llamadas!), 'La IA no la terminó. Inténtalo de nuevo.'); }} />}
    </>
  );

  if (borrador) {
    return (
      <Franja>
        <Titulo>Revisa la guía antes de que la vean.</Titulo>
        <Text style={[s.gris, s.bajoTitulo]}>Salió de {borrador.llamadas} llamadas anteriores, sin nombres. Corrige lo que quieras: los closers solo ven lo que apruebes.</Text>
        <View style={s.form}>
          {SECCIONES.map(([k, titulo]) => (
            <Campo key={k} label={titulo} multiline value={texto[k] ?? borrador.secciones[k] ?? ''} onChangeText={(t) => setTexto((x) => ({ ...x, [k]: t }))} />
          ))}
          {!!aviso && <View accessibilityRole="alert"><Nota error>{aviso}</Nota></View>}
          <Boton label={ocupado === 'aprobar' ? 'UN MOMENTO…' : 'APROBAR PARA LOS CLOSERS'} busy={ocupado === 'aprobar'} disabled={!!ocupado}
            onPress={() => { void hacer('aprobar', () => aprobarGuia(borrador.id, { ...borrador.secciones, ...texto }), 'No se aprobó. Tus cambios siguen aquí: inténtalo de nuevo.'); }} />
          {escribir}
        </View>
      </Franja>
    );
  }
  return (
    <Franja>
      <Titulo>{vigente ? 'Qué decir en cada momento' : 'Todavía no hay una guía aprobada.'}</Titulo>
      <Text style={[s.gris, s.bajoTitulo]}>
        {vigente ? `Sale de ${vigente.llamadas} llamadas anteriores. Aprobada el ${dia(vigente.aprobada_at ?? vigente.created_at)}.`
          : panel ? 'Se escribe con lo que la gente ha dicho en las llamadas anteriores. Tú la revisas antes de que la vean.' : 'Cuando el equipo la apruebe, aparece aquí.'}
      </Text>
      {vigente && SECCIONES.filter(([k]) => vigente.secciones[k]?.trim()).map(([k, titulo], i) => (
        <Pliegue key={k} titulo={titulo} abierto={i === 0}><Text selectable style={s.gris}>{vigente.secciones[k]}</Text></Pliegue>
      ))}
      {!!aviso && <View accessibilityRole="alert"><Nota error>{aviso}</Nota></View>}
      {escribir}
    </Franja>
  );
}
