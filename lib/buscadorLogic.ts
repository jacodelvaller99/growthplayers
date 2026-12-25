/**
 * El buscador de la app: se escribe como se habla («no puedo dormir») y
 * responde con el lugar que ayuda. Puro y local: lo que se escribe no sale
 * del dispositivo.
 */

import { CRISIS } from '@/lib/crisis';

/** Sin tildes ni mayúsculas. */
const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

export type Destino = { titulo: string; detalle: string; route: string; claves: string };

/** `route: 'leccion'` se resuelve en la pantalla con la próxima lección de la persona. */
export const DESTINOS: Destino[] = [
  { titulo: 'Sueño', detalle: 'Cómo dormiste y qué hacer esta noche', route: '/bienestar/sueno', claves: 'dormir dormi duermo durmiendo insomnio desvelo cansado cansada noche descansar sueno madrugada' },
  { titulo: 'Respirar', detalle: 'Un minuto para bajar el ritmo', route: '/bienestar/respiracion', claves: 'respirar respiracion ansiedad ansioso ansiosa nervios nervioso nerviosa estres estresado estresada presion calma angustia panico tension' },
  { titulo: 'Norman', detalle: 'Cuéntale y te acompaña', route: '/(tabs)/mentor', claves: 'hablar norman perdido perdida no se que hacer decidir decision duda triste tristeza solo sola ayuda consejo mentor chat' },
  { titulo: 'Mentoría', detalle: 'Tu semana y tu próxima sesión', route: '/mentoria', claves: 'mentoria sesion mentor cita reunion cuando jueves semana nota' },
  { titulo: 'Tus acuerdos', detalle: 'Lo que dijiste que ibas a hacer', route: '/mentoria', claves: 'acuerdo compromiso tarea pendiente quede socio plan accion' },
  { titulo: 'Lección', detalle: 'Sigue donde ibas', route: 'leccion', claves: 'video leccion clase curso programa seguir modulo aprender' },
  { titulo: 'Movimiento', detalle: 'Diez minutos para mover el cuerpo', route: '/bienestar/movimiento', claves: 'energia sin ganas mover moverme caminar ejercicio bajon cansado estirar espalda' },
  { titulo: 'Diario', detalle: 'Escribir lo que traes', route: '/bienestar/diario', claves: 'escribir diario soltar rabia bravo brava enojo desahogar pensar reflexion' },
  { titulo: 'Grito', detalle: 'Soltarlo con la voz', route: '/bienestar/grito', claves: 'rabia gritar soltar bravo brava enojo ira' },
  { titulo: 'Tu salud', detalle: 'Qué significan tus resultados', route: '/bienestar/internista', claves: 'examen examenes sangre vitamina colesterol medico salud resultado glucosa doctor' },
  { titulo: 'Nutrición', detalle: 'Tu plan de comidas', route: '/bienestar/nutricion', claves: 'comer comida hambre dieta plan nutricion nutricionista' },
  { titulo: 'Tu reloj', detalle: 'Pulso, sueño y pasos', route: '/bienestar/biometrics', claves: 'reloj pulso pasos whoop oura garmin apple corazon recuperacion' },
  { titulo: 'Comunidad', detalle: 'Lo que comparte tu grupo', route: '/bienestar/comunidad', claves: 'comunidad gente grupo companeros publicar compartir' },
  { titulo: 'Avalon', detalle: 'Tres victorias al día', route: '/avalon', claves: 'avalon victoria victorias reto liderar lider fisica mental espiritual' },
  { titulo: 'Encuentro', detalle: 'La clase del lunes', route: '/comunidad/eventos', claves: 'lunes clase encuentro evento vivo' },
  { titulo: 'Meditación', detalle: 'Unos minutos de silencio', route: '/bienestar/meditacion', claves: 'meditar meditacion mente silencio calma parar' },
  { titulo: 'Sonidos', detalle: 'Para concentrarte o calmarte', route: '/bienestar/binaurales', claves: 'sonido musica concentrarme concentrar concentracion foco enfocar binaural audio trabajar' },
  { titulo: 'Hábitos', detalle: 'Tu rutina de mañana y noche', route: '/bienestar/habitos', claves: 'habito rutina manana noche constancia disciplina' },
  { titulo: 'Ayuno', detalle: 'Temporizador y guía', route: '/bienestar/ayuno', claves: 'ayuno ayunar horas comer' },
  { titulo: 'Medidas', detalle: 'Peso y medidas', route: '/bienestar/cuerpo', claves: 'peso medida medidas cuerpo cintura grasa bajar' },
  { titulo: 'Suplementos', detalle: 'Lo que tomas y cuándo', route: '/bienestar/suplementacion', claves: 'suplemento pastilla vitamina creatina magnesio omega' },
  { titulo: 'Exámenes', detalle: 'Guarda tus resultados', route: '/bienestar/examenes', claves: 'examen examenes subir laboratorio resultado pdf' },
  { titulo: 'Cómo piensas', detalle: 'La pregunta de hoy', route: '/bienestar/pensar', claves: 'pensar pienso pensamiento pensamientos pregunta cabeza vueltas mente metacognicion' },
  { titulo: 'Tu calma', detalle: 'Cómo te sentiste esta semana', route: '/bienestar/consciencia', claves: 'emocion emociones sentir senti semana animo' },
  { titulo: 'Tapping', detalle: 'Golpecitos para soltar tensión', route: '/bienestar/tapping', claves: 'tapping golpecitos tension miedo emocion' },
  { titulo: 'Biblioteca', detalle: 'Audios y lecturas', route: '/bienestar/biblioteca', claves: 'libro leer lectura biblioteca' },
  { titulo: 'Mi Norte', detalle: 'Lo que quieres lograr', route: '/(tabs)/norte', claves: 'norte proposito meta objetivo valores para que' },
  { titulo: 'Mi programa', detalle: 'Módulos y lecciones', route: '/(tabs)/programas', claves: 'programa modulo modulos lecciones curso protocolo' },
  { titulo: 'Calendario', detalle: 'Tus días encendidos', route: '/(tabs)/progreso', claves: 'calendario dias progreso racha estrella avance' },
  { titulo: 'Guías en video', detalle: 'Cómo usar la app', route: '/navegar', claves: 'guia como usar funciona tutorial ayuda app video' },
  { titulo: 'Código de acceso', detalle: 'Activar mi acceso', route: '/pricing', claves: 'codigo acceso pagar membresia activar' },
  { titulo: 'Ajustes', detalle: 'Cuenta y avisos', route: '/perfil/ajustes', claves: 'ajustes cuenta avisos notificaciones correo nombre recordatorio cerrar salir sesion' },
  { titulo: 'Mis datos', detalle: 'Privacidad y permisos', route: '/perfil/ajustes', claves: 'datos privacidad borrar eliminar legal terminos permiso descargar' },
  { titulo: 'Apariencia', detalle: 'Claro u oscuro', route: '/perfil/apariencia', claves: 'claro oscuro color tema apariencia letra' },
];

const MULETILLAS = new Set(
  'no me mi que el la los las un una de del en con y a al estoy quiero siento muy tengo ver es hoy puedo para por ya se lo le'.split(' '),
);

export type Resultado = { tipo: 'crisis' } | { tipo: 'lista'; items: Destino[] };

export function buscar(texto: string): Resultado {
  const q = norm(texto).replace(/[^a-z0-9ñ\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (CRISIS.test(q)) return { tipo: 'crisis' };
  if (!q) return { tipo: 'lista', items: DESTINOS.slice(0, 5) };

  const palabras = q.split(' ').filter((p) => p.length > 1 && !MULETILLAS.has(p));
  const items = DESTINOS
    .map((d, i) => {
      const enTitulo = norm(d.titulo).split(' ');
      const enClaves = d.claves.split(' ');
      const puntos = palabras.reduce(
        (s, p) => s + (enTitulo.some((t) => t.startsWith(p)) ? 3 : 0) + (enClaves.some((k) => k.startsWith(p)) ? 1 : 0),
        0,
      );
      return { d, i, puntos };
    })
    .filter((x) => x.puntos > 0)
    .sort((a, b) => b.puntos - a.puntos || a.i - b.i)
    .slice(0, 5)
    .map((x) => x.d);
  return { tipo: 'lista', items };
}
