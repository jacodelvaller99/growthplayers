/**
 * Fábrica — dos preguntas y sale el texto: qué vas a preparar y para quién.
 * Los textos viven en data/fabrica.ts (patrones, nunca casos).
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Share } from 'react-native';

import { Boton, Lista, Nota, Partes, Paso, Pliegue } from '@/components/admin/paso';
import { PERFILES, TEMAS_LUNES, type Parte } from '@/data/fabrica';

type Uso = 'mentoria' | 'lunes' | 'anuncio';
const USOS: { uso: Uso; titulo: string }[] = [
  { uso: 'mentoria', titulo: 'Una mentoría' },
  { uso: 'lunes', titulo: 'La sesión del lunes' },
  { uso: 'anuncio', titulo: 'Un anuncio' },
];

export default function FabricaScreen() {
  const router = useRouter();
  const { u, i } = useLocalSearchParams<{ u?: string; i?: string }>();
  const uso = USOS.find((x) => x.uso === u)?.uso;
  const [copiado, setCopiado] = useState<'si' | 'no' | null>(null);

  if (!uso) {
    return (
      <Paso volver={false} titulo="¿Qué vas a preparar?">
        <Lista items={USOS.map((x) => ({ titulo: x.titulo, onPress: () => router.push(`/admin/fabrica?u=${x.uso}` as never) }))} />
      </Paso>
    );
  }

  const opciones: { nombre: string; detalle?: string; partes: Parte[] }[] = uso === 'lunes'
    ? TEMAS_LUNES.map((t) => ({ nombre: t.nombre, partes: t.sesion }))
    : PERFILES.map((p) => ({ nombre: p.nombre, detalle: p.frase, partes: uso === 'mentoria' ? p.mentoria : p.anuncio }));
  const x = i == null ? undefined : opciones[Number(i)];

  if (!x) {
    return (
      <Paso key={uso} titulo={uso === 'lunes' ? '¿Sobre qué tema?' : '¿Para quién?'}>
        <Lista items={opciones.map((o, n) => ({
          titulo: o.nombre, detalle: o.detalle,
          onPress: () => { setCopiado(null); router.push(`/admin/fabrica?u=${uso}&i=${n}` as never); },
        }))} />
      </Paso>
    );
  }

  const [primera, ...resto] = x.partes;
  const perfil = uso === 'lunes' ? null : PERFILES[Number(i)];
  const copiar = async () => {
    const todo = x.partes.map((p) => p.join(': ')).join('\n\n');
    try {
      // ponytail: en el teléfono se comparte (WhatsApp, Notas) en vez de sumar una librería de portapapeles.
      if (Platform.OS === 'web') await navigator.clipboard.writeText(todo);
      else await Share.share({ message: todo });
      setCopiado('si');
    } catch {
      setCopiado('no');
    }
  };
  return (
    <Paso
      key={`${uso}-${i}`}
      texto
      titulo={primera![1]}
      detalle={`${x.nombre}.${uso === 'anuncio' ? ' Borrador, lo aprueba el equipo.' : ''}`}>
      <Boton
        label={Platform.OS !== 'web' ? 'COMPARTIR TODO' : copiado === 'si' ? 'COPIADO' : 'COPIAR TODO'}
        onPress={copiar}
      />
      {copiado === 'no' && <Nota error>No se pudo copiar. Abre «Ver el resto» y selecciónalo a mano.</Nota>}
      <Pliegue titulo="Ver el resto"><Partes partes={resto} /></Pliegue>
      {perfil && (
        <Pliegue titulo="Cómo es esta persona">
          <Partes partes={[
            ['Quién es', perfil.quien], ['Qué hay debajo', perfil.debajo], ['Cómo hablarle', perfil.hablar],
            ['Qué evitar', perfil.evitar], ['Por dónde entra', perfil.ruta],
          ]} />
        </Pliegue>
      )}
    </Paso>
  );
}
