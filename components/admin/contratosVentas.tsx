/** Contratos del tablero: cada venta trae el suyo ya lleno. Las reglas viven en lib/admin/contratoLogic.ts. */
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, Platform, Text, View } from 'react-native';

import { Boton, Campo, Discreto, Nota } from '@/components/admin/paso';
import { Fecha, fechaCorta, Franja, Opciones, s, Titulo } from '@/components/admin/tableroVentas';
import { useFullPanel } from '@/hooks/use-admin-role';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { contratoHtml, faltaEnContrato, llenarContrato, sinMarcas, type DatosContrato } from '@/lib/admin/contratoLogic';
import { borrarContrato, guardarContrato, marcarFirmado, unirCuenta } from '@/lib/admin/ventas';
import { usd, type Contrato, type Llamada, type Ventas } from '@/lib/admin/ventasLogic';
import { generateUUID } from '@/lib/analytics';
import { logSilentError } from '@/lib/observability';
import { localDateKey } from '@/lib/utils';

/** El navegador ya sabe guardar como PDF: no hace falta otra librería. */
function abrirPdf(c: Contrato): boolean {
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.write(contratoHtml(c.texto!, c.cliente));
  w.document.close();
  w.focus();
  w.print();
  return true;
}

function Nuevo({ venta, ventas, listo, volver }: {
  venta: Llamada; ventas: Ventas; listo: (id: string) => Promise<void>; volver: () => void;
}) {
  const programas = ventas.programas.filter((p) => p.activo || p.id === venta.programa_id);
  const [d, setD] = useState({
    cliente: venta.cliente ?? '', documento: '', domicilio: '', fecha: venta.fecha ?? localDateKey(new Date()), programa: venta.programa_id,
  });
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const id = useRef(generateUUID());
  const poner = (x: Partial<typeof d>) => { setD((v) => ({ ...v, ...x })); setAviso(''); };

  const datos: DatosContrato = { ...d, programa: programas.find((p) => p.id === d.programa) ?? null };
  const cuotas = ventas.cuotas.filter((c) => c.call_id === venta.id);
  const falta = faltaEnContrato(datos, venta, cuotas, ventas.plantilla);
  const texto = falta ? '' : llenarContrato(ventas.plantilla!, datos, venta, cuotas);

  const guardar = async () => {
    if (falta) { setAviso(falta); return; }
    setOcupado(true); setAviso('');
    try {
      await guardarContrato({
        id: id.current, call_id: venta.id, cliente: d.cliente.trim(), programa: datos.programa!.nombre, valor: venta.vendido,
        fecha: d.fecha, texto, firmado: false,
      });
      await listo(id.current);
    } catch (e) {
      logSilentError('admin.tablero.contrato', e);
      setAviso('No se guardó el contrato. Lo que escribiste sigue aquí: inténtalo de nuevo.');
      setOcupado(false);
    }
  };

  return (
    <Franja>
      <Titulo>{`Contrato de ${venta.cliente?.trim() || 'esta venta'}`}</Titulo>
      <Text style={[s.gris, s.bajoTitulo]}>Fecha, valor y cuotas salen de la venta. Revísalo y guárdalo.</Text>
      <View style={s.form}>
        <Campo label="Nombre completo" value={d.cliente} onChangeText={(cliente) => poner({ cliente })} />
        <Campo label="Número de identificación (opcional)" value={d.documento} onChangeText={(documento) => poner({ documento })}
          ayuda="Si lo dejas vacío, el contrato sale con una línea para llenar a mano." />
        <Campo label="Domicilio (opcional)" value={d.domicilio} onChangeText={(domicilio) => poner({ domicilio })} />
        {programas.length > 0 && (
          <Opciones titulo="Programa" valor={d.programa} elegir={(programa) => poner({ programa })}
            opciones={programas.map((p): [string, string] => [p.id, p.nombre])} />
        )}
        <Fecha label="Fecha del acuerdo" value={d.fecha} onChange={(fecha) => poner({ fecha })} />
        {falta ? <Nota>{falta}</Nota> : <Text selectable style={[s.texto, s.hoja]}>{sinMarcas(texto)}</Text>}
        {!!aviso && aviso !== falta && <View accessibilityRole="alert"><Nota error>{aviso}</Nota></View>}
        <Boton label={ocupado ? 'UN MOMENTO…' : 'GUARDAR CONTRATO'} busy={ocupado} disabled={!!falta} onPress={guardar} />
        <Discreto label="Volver a los contratos" onPress={volver} disabled={ocupado} />
      </View>
    </Franja>
  );
}

export function Contratos({ ventas, recargar, abierta, abrir }: {
  ventas: Ventas; recargar: () => Promise<void>;
  /** Venta cuyo contrato se está haciendo. */
  abierta: string | null; abrir: (venta: string | null) => void;
}) {
  const [ocupado, setOcupado] = useState(false);
  const [hecho, setHecho] = useState<string | null>(null);
  const [aviso, setAviso] = useState('');
  const [cuenta, setCuenta] = useState<{ contrato: string; correo: string } | null>(null);
  const router = useRouter();
  const { userId } = useLifeFlow();
  const panel = useFullPanel();
  const ventaDe = new Map(ventas.llamadas.map((l) => [l.id, l]));

  const conContrato = new Set(ventas.contratos.map((c) => c.call_id));
  const porHacer = ventas.llamadas.filter((l) => l.resultado === 'cerro' && !conContrato.has(l.id))
    .sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? ''));
  const venta = porHacer.find((l) => l.id === abierta);
  if (venta) {
    return <Nuevo key={venta.id} venta={venta} ventas={ventas} volver={() => abrir(null)}
      listo={async (id) => { setHecho(id); await recargar(); abrir(null); }} />;
  }

  const cambiar = async (f: () => Promise<void>, error: string) => {
    setOcupado(true); setAviso('');
    try { await f(); await recargar(); } catch (e) { logSilentError('admin.tablero.contratos', e); setAviso(error); }
    setOcupado(false);
  };
  const ver = (c: Contrato) => {
    setAviso('');
    if (c.drive_url) Linking.openURL(c.drive_url).catch(() => setAviso('No se pudo abrir Drive.'));
    else if (Platform.OS !== 'web') setAviso('Para guardarlo como PDF, abre el tablero en el navegador.');
    else if (!abrirPdf(c)) setAviso('El navegador bloqueó la ventana. Permite las ventanas emergentes de este sitio.');
  };
  const lista = [...ventas.contratos].sort((a, b) =>
    Number(b.id === hecho) - Number(a.id === hecho) || (b.fecha ?? '').localeCompare(a.fecha ?? ''));
  const sinFirma = lista.filter((c) => c.firmado === false).length;

  return (
    <Franja>
      <Titulo>
        {porHacer.length ? `${porHacer.length} ${porHacer.length === 1 ? 'contrato' : 'contratos'} por hacer`
          : lista.length ? 'Todas las ventas tienen contrato.' : 'Todavía no hay contratos.'}
      </Titulo>
      <Text style={[s.gris, s.bajoTitulo]}>
        {sinFirma ? `${sinFirma} sin firmar. ` : ''}Cuando cierras una venta, su contrato aparece aquí ya lleno.
      </Text>
      {!!aviso && <View accessibilityRole="alert"><Nota error>{aviso}</Nota></View>}
      {porHacer.length > 0 && (
        <View style={s.cobros}>
          {porHacer.map((l) => (
            <View key={l.id} style={s.cobro}>
              <View style={s.cobroFila}>
                <Text style={[s.fuerte, s.crece]}>{l.cliente?.trim() || 'Cliente sin nombre'}</Text>
                <Text style={s.cobroMonto}>{usd(l.vendido)}</Text>
              </View>
              <Text style={s.gris}>Venta del {fechaCorta(l.fecha)}</Text>
              <Discreto label="Ver contrato" onPress={() => abrir(l.id)} />
            </View>
          ))}
        </View>
      )}
      {lista.length > 0 && (
        <View style={s.cobros}>
          <Text accessibilityRole="header" style={[s.h2, s.bajoTitulo]}>Hechos</Text>
          {lista.map((c) => {
            const suya = c.call_id ? ventaDe.get(c.call_id) : undefined;
            return (
            <View key={c.id} style={[s.cobro, c.id === hecho && s.recien]}>
              <View style={s.cobroFila}>
                <Text style={[s.fuerte, s.crece]}>{c.cliente}</Text>
                <Text style={s.cobroMonto}>{usd(c.valor)}</Text>
              </View>
              <Text style={s.gris}>
                {[c.programa ?? 'Programa sin dato', fechaCorta(c.fecha), c.firmado === null ? 'Firma: sin dato' : c.firmado ? 'Firmado' : 'Sin firmar'].join(' · ')}
              </Text>
              <View style={s.acciones}>
                <Discreto label={c.drive_url ? 'Abrir en Drive' : 'Guardar PDF'} onPress={() => ver(c)} />
                {panel && <Discreto label={c.firmado ? 'Quitar firma' : 'Marcar firmado'} disabled={ocupado}
                  onPress={() => cambiar(() => marcarFirmado(c.id, !c.firmado), 'No se guardó el cambio. Inténtalo de nuevo.')} />}
                {c.id === hecho && c.firmado === false && (
                  <Discreto label="Deshacer" disabled={ocupado}
                    onPress={() => cambiar(async () => { await borrarContrato(c.id); setHecho(null); }, 'No se pudo deshacer. El contrato sigue guardado.')} />
                )}
                {panel && suya?.user_id && <Discreto label="Abrir su ficha" onPress={() => router.push(`/admin/cliente/${suya.user_id}` as never)} />}
                {panel && suya && !suya.user_id && c.firmado && cuenta?.contrato !== c.id && (
                  <Discreto label="Darle su cuenta" onPress={() => { setCuenta({ contrato: c.id, correo: '' }); setAviso(''); }} disabled={ocupado} />
                )}
              </View>
              {suya && cuenta?.contrato === c.id && (
                <View style={s.form}>
                  <Campo label="Correo del cliente" value={cuenta.correo} onChangeText={(correo) => setCuenta({ ...cuenta, correo })}
                    inputMode="email" autoCapitalize="none" autoCorrect={false}
                    ayuda="Si ya tiene cuenta, se une a esta venta. Si no, se crea con acceso. No se le envía ningún correo." />
                  <Boton label="UNIR SU CUENTA" busy={ocupado} disabled={!/^\S+@\S+\.\S+$/.test(cuenta.correo.trim())}
                    onPress={() => cambiar(async () => {
                      await unirCuenta({ venta: suya.id, adminId: userId!, correo: cuenta.correo, nombre: c.cliente });
                      setCuenta(null);
                    }, 'No se pudo unir la cuenta. Revisa el correo e inténtalo de nuevo.')} />
                  <Discreto label="Cancelar" onPress={() => setCuenta(null)} disabled={ocupado} />
                </View>
              )}
            </View>
            );
          })}
        </View>
      )}
    </Franja>
  );
}
