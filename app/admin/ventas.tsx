/** Ventas — qué frena a la gente, leído de las llamadas de venta grabadas. */
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { Boton, Cargando, Discreto, Nota, Partes, Paso } from '@/components/admin/paso';
import { fetchSaleCalls } from '@/lib/admin/queries';
import { buildObjectionsPrompt } from '@/lib/memoryLogic';
import { makeMinimalContext } from '@/lib/memorySummarizer';
import { streamMentorResponse } from '@/lib/mentor';

export default function VentasScreen() {
  const router = useRouter();
  const [llamadas, setLlamadas] = useState<{ summary: string }[] | null>(null);
  const [texto, setTexto] = useState('');
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => { fetchSaleCalls(365).then(setLlamadas); }, []);
  if (!llamadas) return <Cargando />;

  const leer = async () => {
    setLeyendo(true); setTexto(''); setError(false);
    let out = '';
    try {
      await streamMentorResponse(
        makeMinimalContext('Norman'), buildObjectionsPrompt(llamadas), [], (d) => { out += d; setTexto(out); }, undefined, false,
      );
    } catch { /* se avisa abajo */ }
    setError(!out.trim());
    setLeyendo(false);
  };
  const n = llamadas.length;
  return (
    <Paso
      titulo="¿Qué frena a la gente?"
      detalle={n === 0
        ? 'Todavía no hay llamadas de venta grabadas.'
        : `Lo leemos de ${n === 1 ? 'la llamada grabada' : `las ${n} llamadas grabadas`} este año.`}
      pie={<Discreto label="Preparar un anuncio" onPress={() => router.push('/admin/fabrica?u=anuncio' as never)} />}>
      {n > 0 && <Boton label={leyendo ? 'LEYENDO…' : texto ? 'LEER DE NUEVO' : 'LEER LAS LLAMADAS'} busy={leyendo} onPress={leer} />}
      {error && <Nota error>La IA no respondió. Inténtalo de nuevo.</Nota>}
      {!!texto && <Partes partes={[['Lo que dicen', texto]]} />}
    </Paso>
  );
}
