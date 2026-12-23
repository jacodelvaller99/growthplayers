/**
 * Entrada suave que nunca puede dejar una pantalla en negro.
 *
 * En web, `entering` de reanimated pone `visibility: hidden` y solo la quita
 * cuando el navegador avisa que la animación arrancó. Si ese aviso se pierde
 * (la pantalla se vuelve a dibujar justo entonces) el contenido se queda
 * invisible para siempre. Aquí web usa una animación CSS: sin ella, se ve igual.
 *
 * Y se quita al terminar: reanimated la reinicia en cada redibujo, así que una
 * pantalla con reloj (ayuno) se quedaba oscura, empezando a aparecer cada segundo.
 */
import { useEffect, useState, type ComponentProps } from 'react';
import { Platform } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { useReducedMotion } from '@/hooks/use-reduced-motion';

const WEB = Platform.OS === 'web';
const FUNDIDO = { animationName: { from: { opacity: 0 }, to: { opacity: 1 } }, animationDuration: '240ms' } as const;

export function Aparece({ entering, style, ...resto }: ComponentProps<typeof Animated.View>) {
  const reducido = useReducedMotion();
  const [entrando, setEntrando] = useState(WEB);
  useEffect(() => {
    if (!WEB) return;
    const t = setTimeout(() => setEntrando(false), 280);
    return () => clearTimeout(t);
  }, []);
  return (
    <Animated.View
      {...resto}
      entering={WEB || reducido ? undefined : entering ?? FadeIn.duration(240)}
      style={[entrando && !reducido && FUNDIDO, style]}
    />
  );
}
