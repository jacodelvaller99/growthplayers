/** Crear un espacio. El contenido pasa el filtro de moderación ANTES de guardarse (App Store 1.2). */
import { useRouter } from 'expo-router';
import { useState } from 'react';

import { ENV } from '@/app/config/env';
import { Aviso, Campo, Opciones, SinDatos } from '@/components/circulo-piezas';
import { BotonOro, Pantalla } from '@/components/pantalla';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { createSpace } from '@/lib/circle';
import { validateSpaceInput } from '@/lib/circleLogic';

const ICONOS = ['🔥', '💪', '🧠', '🏔️', '🌅', '📚', '💼', '🏃', '🧘', '⚡', '🛠️', '🎯'].map((x) => ({ valor: x, texto: x }));

export default function CrearEspacioScreen() {
  const router = useRouter();
  const { userId } = useLifeFlow();
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [icono, setIcono] = useState('🔥');
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  if (!ENV.socialSpacesEnabled) return <SinDatos meta="ESPACIOS" falla={false} otra={() => {}} />;

  const crear = async () => {
    if (!userId || ocupado) return;
    const v = validateSpaceInput(nombre, descripcion);
    if (!v.ok) { setError(v.error ?? 'Revisa los datos.'); return; }
    setError(null); setOcupado(true);
    const r = await createSpace(userId, nombre, descripcion, icono);
    setOcupado(false);
    if (r.success && r.id) router.replace(`/comunidad/espacios/${r.id}` as never);
    else setError(r.error ?? 'No se pudo crear. Lo que escribiste sigue aquí.');
  };
  return (
    <Pantalla meta="ESPACIOS" title="Crea un espacio." sub="Tú lo lideras y los demás se unen.">
      <Campo label="Nombre" placeholder="Madrugar para entrenar" value={nombre} onChangeText={setNombre} maxLength={60} />
      <Campo label="¿De qué se trata?" placeholder="Para quién es y qué van a hacer" value={descripcion} onChangeText={setDescripcion} multiline maxLength={280} />
      <Opciones label="Ícono" opciones={ICONOS} valor={icono} elegir={setIcono} />
      {error && <Aviso error>{error}</Aviso>}
      <BotonOro label={ocupado ? 'CREANDO…' : 'CREAR EL ESPACIO'} disabled={ocupado || !nombre.trim()} onPress={() => { void crear(); }} />
    </Pantalla>
  );
}
