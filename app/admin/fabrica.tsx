/**
 * Fábrica — qué vas a preparar, cuál, y sale el texto. Lo que se lee va abierto;
 * lo demás, plegado. Las hojas se arman en lib/admin/fabricaLogic.ts.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Share, View } from 'react-native';

import { Boton, Lista, Nota, Partes, Paso, Pliegue } from '@/components/admin/paso';
import { DE_MENTORIA, HOJAS, PREGUNTA_LISTA, textoDe, type Hoja, type Uso } from '@/lib/admin/fabricaLogic';

export default function FabricaScreen() {
  const router = useRouter();
  const { u, i } = useLocalSearchParams<{ u?: string; i?: string }>();
  const ir = (uso: string, n?: number) => router.push(`/admin/fabrica?u=${uso}${n == null ? '' : `&i=${n}`}` as never);

  if (u === 'mentoria') {
    return (
      <Paso key="mentoria" titulo="¿Qué necesitas para la mentoría?">
        <Lista items={DE_MENTORIA.map((x) => ({
          titulo: x.titulo, detalle: x.detalle, onPress: () => ir(x.uso, HOJAS[x.uso].length === 1 ? 0 : undefined),
        }))} />
      </Paso>
    );
  }
  const hojas = u && u in HOJAS ? HOJAS[u as Uso] : null;
  if (!hojas) {
    return (
      <Paso volver={false} titulo="¿Qué vas a preparar?">
        <Lista items={[
          { titulo: 'Una mentoría', onPress: () => ir('mentoria') },
          { titulo: 'La sesión del lunes', onPress: () => ir('lunes') },
          { titulo: 'Un anuncio', onPress: () => ir('anuncio') },
        ]} />
      </Paso>
    );
  }
  const hoja = i == null ? undefined : hojas[Number(i)];
  if (!hoja) {
    return (
      <Paso key={u} titulo={PREGUNTA_LISTA[u as Uso]}>
        <Lista items={hojas.map((h, n) => ({ titulo: h.nombre, detalle: h.enLista, onPress: () => ir(u!, n) }))} />
      </Paso>
    );
  }
  return <VerHoja key={`${u}-${i}`} hoja={hoja} />;
}

function VerHoja({ hoja }: { hoja: Hoja }) {
  const [copiado, setCopiado] = useState<'si' | 'no' | null>(null);
  const copiar = async () => {
    try {
      // ponytail: en el teléfono se comparte (WhatsApp, Notas) en vez de sumar una librería de portapapeles.
      if (Platform.OS === 'web') await navigator.clipboard.writeText(textoDe(hoja));
      else await Share.share({ message: textoDe(hoja) });
      setCopiado('si');
    } catch {
      setCopiado('no');
    }
  };
  return (
    <Paso texto titulo={hoja.titulo} detalle={hoja.detalle}>
      <Boton
        label={Platform.OS !== 'web' ? 'COMPARTIR TODO' : copiado === 'si' ? 'COPIADO' : 'COPIAR TODO'}
        onPress={copiar}
      />
      {copiado === 'no' && <Nota error>No se pudo copiar. Selecciona el texto a mano.</Nota>}
      {hoja.abierto.map(({ parte, nota }, n) => (
        <View key={parte[0]}>
          <Partes voz={hoja.voz || n === 0} partes={[parte]} />
          {!!nota && <Nota>{`Para ti, no se lee: ${nota}`}</Nota>}
        </View>
      ))}
      {hoja.pliegues.map((g) => <Pliegue key={g.titulo} titulo={g.titulo}><Partes partes={g.partes} /></Pliegue>)}
    </Paso>
  );
}
