/** Dirección que no existe (enlace viejo o mal copiado). Sin esto, Expo muestra la suya en inglés. */
import { useRouter } from 'expo-router';

import { BotonOro, Pantalla } from '@/components/pantalla';

export default function NoEncontrada() {
  const router = useRouter();
  return (
    <Pantalla
      meta="POLARIS"
      title={'Aquí no\nhay nada.'}
      sub="El enlace puede estar viejo o mal copiado."
      hero={<BotonOro label="VOLVER AL INICIO" onPress={() => router.replace('/' as never)} />}
    />
  );
}
