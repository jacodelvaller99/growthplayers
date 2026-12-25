/**
 * Conectar mis grabaciones — cada mentor enlaza su cuenta de Google una vez.
 * El texto que copia lleva su enlace personal: por eso sabemos quién dio la sesión.
 * Un closer hace lo mismo con sus llamadas de venta.
 */
import { useEffect, useState } from 'react';
import { Linking, Platform, Share } from 'react-native';

import { Boton, Cargando, Discreto, Lista, Nota, Partes, Paso } from '@/components/admin/paso';
import { useAdminRole } from '@/hooks/use-admin-role';
import { useCloser } from '@/hooks/use-closer';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { fetchMentorsList } from '@/lib/admin/queries';
import { meetScript } from '@/lib/meetScript';
import { formatDay } from '@/lib/mentorPrepLogic';
import { fetchMeetLink } from '@/lib/plaud';

export default function ConectarScreen() {
  const { userId } = useLifeFlow();
  const rol = useAdminRole(), esAdmin = rol === 'admin', soloVende = rol === 'closer';
  const vende = useCloser() === true;
  const [mentores, setMentores] = useState<{ id: string; name: string }[]>([]);
  const [quien, setQuien] = useState<string | null>(userId);
  const [link, setLink] = useState<{ token: string; last_seen_at: string | null } | null | undefined>(undefined);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => { if (esAdmin) fetchMentorsList().then(setMentores); }, [esAdmin]);
  useEffect(() => {
    if (!quien) return;
    let vivo = true;
    setLink(undefined); setAviso(null);
    fetchMeetLink(quien).then((l) => { if (vivo) setLink(l); });
    return () => { vivo = false; };
  }, [quien]);

  if (link === undefined) return <Cargando />;
  const nombre = quien === userId ? 'tus' : `las de ${mentores.find((m) => m.id === quien)?.name ?? 'este mentor'}`;
  // El compilador de React lee esto al pintar: con `link!.token` la pantalla se caía si el enlace no cargaba.
  const token = link?.token ?? '';
  const copiar = async () => {
    const texto = meetScript(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/plaud-sync`, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '', token,
      { sesiones: !soloVende, ventas: soloVende || (vende && quien === userId) });
    try {
      if (Platform.OS === 'web') { await navigator.clipboard.writeText(texto); setAviso('Copiado. Ahora ábrelo en Google.'); }
      else await Share.share({ message: texto });
    } catch { setAviso('No se pudo copiar. Inténtalo de nuevo.'); }
  };
  return (
    <Paso
      volver={!soloVende}
      titulo={soloVende ? 'Conecta tus reuniones de venta.' : `Conecta ${nombre}${quien === userId ? ' grabaciones' : ''}.`}
      detalle={link?.last_seen_at
        ? `Conectado. Última revisión: ${formatDay(link.last_seen_at, false)}.`
        : 'Se hace una vez, desde un computador, con la cuenta de Google donde agendas.'}
      pie={mentores.filter((m) => m.id !== quien).length > 0
        ? <Lista items={mentores.filter((m) => m.id !== quien).map((m) => ({ key: m.id, titulo: `Conectar a ${m.name}`, onPress: () => setQuien(m.id) }))} />
        : undefined}>
      {!link ? <Nota error>No pudimos crear tu enlace. Inténtalo de nuevo más tarde.</Nota> : (
        <>
          <Boton label="COPIAR EL PROGRAMA" onPress={() => { void copiar(); }} />
          {aviso && <Nota>{aviso}</Nota>}
          <Discreto label="Abrir Google" onPress={() => { void Linking.openURL('https://script.google.com/home/projects/create'); }} />
          <Partes partes={[
            ['1', 'En Google, borra lo que aparece y pega el programa.'],
            ['2', 'A la izquierda, en Servicios, toca + y agrega «Google Calendar API».'],
            ['3', 'Guarda, elige «conectar» arriba y toca Ejecutar. Google te pedirá permiso.'],
            ...(soloVende || vende ? [
              ['Título', 'La cita debe decir «venta» o «Polaris» en el título y tener una sola persona invitada. Las demás no se leen.'],
              ['Avisa', 'Al empezar, cuéntale a la persona que la reunión toma notas.'],
              ['Para qué', 'Con lo que se repite, sin nombres, se escriben la guía de ventas y los anuncios.'],
            ] as [string, string][] : []),
            ...(soloVende ? [] : [
              ['Qué lee', 'Solo las notas de Gemini de tus sesiones uno a uno. Tus citas personales y las reuniones de equipo no salen de Google.'],
            ] as [string, string][]),
          ]} />
        </>
      )}
    </Paso>
  );
}
