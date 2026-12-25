/** Convocar un evento: qué, cuándo y dónde. Lo opcional va plegado. El contenido pasa moderación antes de guardarse. */
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';

import { ENV } from '@/app/config/env';
import { Aviso, Campo, Opciones, SinDatos } from '@/components/circulo-piezas';
import { BotonOro, Pantalla, Pliegue } from '@/components/pantalla';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { createEvent, fetchMyMemberships, fetchSpaces } from '@/lib/circle';
import { validateEventInput, type LocationType, type Space } from '@/lib/circleLogic';
import { logSilentError } from '@/lib/observability';

const HORAS = Array.from({ length: 15 }, (_, i) => ({ valor: i + 6, texto: `${i + 6}:00` }));
const MINUTOS = [{ valor: 0, texto: 'En punto' }, { valor: 30, texto: 'Y media' }];
const DURACIONES = [{ valor: 30, texto: '30 min' }, { valor: 60, texto: '1 hora' }, { valor: 90, texto: 'Hora y media' }, { valor: 120, texto: '2 horas' }];
const LUGARES: { valor: LocationType; texto: string }[] = [{ valor: 'virtual', texto: 'En línea' }, { valor: 'in_person', texto: 'En persona' }];
const textoDia = new Intl.DateTimeFormat('es-CO', { weekday: 'short', day: 'numeric', month: 'short' });

export default function CrearEventoScreen() {
  const router = useRouter();
  const { userId } = useLifeFlow();
  const dias = useMemo(() => Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i + 1); return d; }), []);
  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [dia, setDia] = useState<number | undefined>();
  const [hora, setHora] = useState<number | undefined>();
  const [minuto, setMinuto] = useState(0);
  const [duracion, setDuracion] = useState(60);
  const [tipo, setTipo] = useState<LocationType>('virtual');
  const [lugar, setLugar] = useState('');
  const [cupo, setCupo] = useState('');
  const [espacio, setEspacio] = useState<string | null>(null);
  const [mios, setMios] = useState<Space[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    // Solo suma la opción de elegir espacio: si falla, el evento se crea para todos.
    Promise.all([fetchSpaces(), fetchMyMemberships(userId ?? null)])
      .then(([todos, mias]) => setMios(todos.filter((x) => mias.some((m) => m.space_id === x.id))))
      .catch((e) => logSilentError('circulo.misEspacios', e));
  }, [userId]);
  if (!ENV.socialSpacesEnabled) return <SinDatos meta="EVENTOS" falla={false} otra={() => {}} />;

  const crear = async () => {
    if (!userId || ocupado) return;
    let startsAt: Date | null = null;
    if (dia !== undefined && hora !== undefined) { startsAt = new Date(dias[dia]!); startsAt.setHours(hora, minuto, 0, 0); }
    const input = {
      title: titulo, description: descripcion, startsAt, durationMinutes: duracion,
      locationType: tipo, locationText: lugar, capacity: cupo.trim() ? parseInt(cupo, 10) : null,
    };
    const v = validateEventInput(input, new Date());
    if (!v.ok) { setError(v.error ?? 'Revisa los datos.'); return; }
    setError(null); setOcupado(true);
    const r = await createEvent(userId, input, espacio);
    setOcupado(false);
    if (r.success && r.id) router.replace(`/comunidad/eventos/${r.id}` as never);
    else setError(r.error ?? 'No se pudo crear. Lo que escribiste sigue aquí.');
  };
  return (
    <Pantalla meta="EVENTOS" title="Tú convocas." sub="Un café, una caminata o una llamada.">
      <Campo label="¿Qué van a hacer?" placeholder="Caminata del sábado" value={titulo} onChangeText={setTitulo} maxLength={80} />
      <Opciones label="Día" opciones={dias.map((d, i) => ({ valor: i, texto: textoDia.format(d) }))} valor={dia} elegir={setDia} />
      <Opciones label="Hora" opciones={HORAS} valor={hora} elegir={setHora} />
      <Opciones label="Minutos" opciones={MINUTOS} valor={minuto} elegir={setMinuto} />
      <Opciones label="Dónde" opciones={LUGARES} valor={tipo} elegir={setTipo} />
      <Campo label={tipo === 'virtual' ? 'Enlace de la llamada' : 'Lugar'} placeholder={tipo === 'virtual' ? 'https://' : 'Parque, café o dirección'} value={lugar} onChangeText={setLugar} maxLength={200} autoCapitalize="none" />
      <Pliegue label="OPCIONAL" value="Duración, detalles y cupo" last>
        <Opciones label="Duración" opciones={DURACIONES} valor={duracion} elegir={setDuracion} />
        <Campo label="Detalles" placeholder="Qué llevar o qué preparar" value={descripcion} onChangeText={setDescripcion} multiline maxLength={500} />
        <Campo label="Cupo" placeholder="Sin límite" value={cupo} onChangeText={(t) => setCupo(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={3} />
        {mios.length > 0 && <Opciones label="Para quién" opciones={[{ valor: null, texto: 'Todos' }, ...mios.map((x) => ({ valor: x.id, texto: x.name }))]} valor={espacio} elegir={setEspacio} />}
      </Pliegue>
      {error && <Aviso error>{error}</Aviso>}
      <BotonOro label={ocupado ? 'CREANDO…' : 'CONVOCAR'} disabled={ocupado || !titulo.trim()} onPress={() => { void crear(); }} />
    </Pantalla>
  );
}
