/**
 * Fábrica de contenido — los cuatro perfiles de cliente y los temas del lunes.
 *
 * Salen de leer 25 sesiones y 12 llamadas de venta de 20 personas (dic 2026).
 * Reglas: patrones, nunca casos (sin nombres, ciudad ni oficio reconocible);
 * los anuncios son borradores que aprueba el equipo, sin cifras de facturación.
 */
export type Parte = readonly [titulo: string, texto: string];

export interface PerfilCliente {
  nombre: string;
  frase: string;
  quien: string;
  debajo: string;
  hablar: string;
  evitar: string;
  ruta: string;
  mentoria: Parte[];
  anuncio: Parte[];
}

export interface TemaLunes {
  nombre: string;
  sesion: Parte[];
}

export const PERFILES: PerfilCliente[] = [
  {
    nombre: 'Quien ya llegó',
    frase: '«Me va bien, pero ya no lo disfruto como antes.»',
    quien: 'Dueños y profesionales con el negocio estable y años de trabajo encima.',
    debajo: 'Su valor quedó pegado al logro. Descansar da culpa, y la pareja o la soledad lo resienten.',
    hablar: 'De igual a igual, con método y medición. Pregunta antes de aconsejar.',
    evitar: 'Prometerle más dinero, frases motivacionales y lenguaje esotérico.',
    ruta: 'Llamada uno a uno. 4 de los 6 ya están en mentoría.',
    mentoria: [
      ['Para abrir', '¿Qué lograste este mes que ni siquiera celebraste?'],
      ['Tres preguntas', '¿Quién eres un domingo sin agenda?\n¿Quién en tu casa te diría hoy que estás ausente?\n¿Qué seguirías haciendo si nadie se enterara?'],
      ['Compromiso de la semana', 'Dos horas sin teléfono y sin propósito productivo. Anotar qué apareció.'],
      ['Señal de avance', 'Cuenta algo que disfrutó sin convertirlo en resultado.'],
    ],
    anuncio: [
      ['Gancho', 'Construiste lo que querías. ¿Cuándo fue la última vez que lo disfrutaste?'],
      ['Cuerpo', 'Hay una etapa del negocio en la que todo funciona y aun así algo no encaja. No se arregla con otra meta. Se arregla cambiando el estado desde el que decides.'],
      ['Cierre', 'Persigue el estado, no el resultado. Solo para empresarios y dueños de negocio.'],
      ['Formato', 'Norman a cámara, 30 a 40 segundos, sin música al inicio.'],
    ],
  },
  {
    nombre: 'Quien carga con todo',
    frase: '«Si yo no estoy, esto no camina.»',
    quien: 'Dueños en crecimiento, con varios frentes abiertos a la vez.',
    debajo: 'Soltar se siente como un riesgo. Los acuerdos son de palabra, y el cuerpo y la casa pagan la cuenta.',
    hablar: 'Concreto y corto: una sola cosa, con fecha y responsable.',
    evitar: 'Darle más tareas o teoría larga. Ya tiene demasiado.',
    ruta: 'Llamada uno a uno.',
    mentoria: [
      ['Para abrir', '¿Qué cosa hiciste esta semana que no te tocaba a ti?'],
      ['Tres preguntas', '¿Qué crees que pasaría si lo sueltas?\n¿Qué acuerdo importante sigue siendo solo de palabra?\n¿A qué hora se acaba tu día de verdad?'],
      ['Compromiso de la semana', 'Entregar una tarea con nombre y fecha, y poner por escrito un acuerdo pendiente.'],
      ['Señal de avance', 'Algo salió bien sin su intervención, y lo cuenta con calma.'],
    ],
    anuncio: [
      ['Gancho', 'Tu negocio creció. Tu tiempo no.'],
      ['Cuerpo', 'Contestas todo, apruebas todo, resuelves todo. Delegar parece un problema de equipo. Muchas veces empieza en otra parte: en lo que sientes cuando sueltas.'],
      ['Cierre', 'Aprende a decidir desde la presencia, no desde el ruido. Solo para empresarios y dueños de negocio.'],
      ['Formato', 'Texto grande sobre negro, una frase por pantalla, con la voz de Norman.'],
    ],
  },
  {
    nombre: 'Quien se está levantando',
    frase: '«Necesito volver a estar estable.»',
    quien: 'Personas que vienen de una quiebra, una inversión perdida o ingresos que suben y caen.',
    debajo: 'Perdieron confianza en su propio criterio. Hay vergüenza con la familia y mucha urgencia.',
    hablar: 'Con calma y pasos pequeños. Reconocer lo que ya sostuvo, sin lástima.',
    evitar: 'La urgencia, la presión de pago y sugerir que se endeude para entrar.',
    ruta: 'El Despertar o contenido abierto. La llamada, cuando haya estabilidad.',
    mentoria: [
      ['Para abrir', '¿Qué has sostenido estos meses que nadie ha visto?'],
      ['Tres preguntas', '¿Qué decisión tomarías si no tuvieras afán?\n¿Con quién no has hablado de esto?\n¿Qué parte de lo que pasó sí dependía de ti, y cuál no?'],
      ['Compromiso de la semana', 'Una conversación honesta en casa y una hora fija de sueño.'],
      ['Señal de avance', 'Habla de lo que pasó como un hecho, no como una condena.'],
    ],
    anuncio: [
      ['Decisión', 'No pautar a este perfil. Los anuncios apuntan a quien puede comprometerse sin apretarse.'],
      ['En su lugar', 'Contenido abierto, sin venta: «Volver a empezar no es volver a cero. Lo que aprendiste sosteniéndote también es tuyo.»'],
      ['Formato', 'Publicación orgánica o correo. Sin llamado a comprar.'],
    ],
  },
  {
    nombre: 'Quien sabe que da para más',
    frase: '«Tengo ideas, pero no termino de arrancar.»',
    quien: 'Empleados con trayectoria y creativos que quieren algo propio.',
    debajo: 'Empiezan mucho y cierran poco. Evitan incomodar y dudan de lo que ya saben hacer.',
    hablar: 'Con evidencia de lo que ya ha hecho. Un solo proyecto a la vez.',
    evitar: 'Hablarle como si ya fuera dueño o venderle independencia rápida.',
    ruta: 'El Despertar. Llamada solo si ya tiene un negocio en marcha.',
    mentoria: [
      ['Para abrir', '¿Qué dejaste a medias que todavía te importa?'],
      ['Tres preguntas', '¿Qué parte de terminarlo te da miedo?\n¿A quién temes incomodar si lo haces?\n¿Qué has logrado ya que cuentas como suerte?'],
      ['Compromiso de la semana', 'Terminar una versión pequeña y mostrársela a una persona.'],
      ['Señal de avance', 'Cierra algo imperfecto y no pide disculpas por ello.'],
    ],
    anuncio: [
      ['Gancho', 'No te faltan ideas. Te falta terminar una.'],
      ['Cuerpo', 'Llevas tiempo sabiendo que puedes más. El siguiente paso no es otra idea ni otro curso guardado. Es sostener una sola cosa hasta el final.'],
      ['Cierre', 'Empieza por El Despertar.'],
      ['Formato', 'Carrusel de cuatro láminas. Solo para llevar a El Despertar, no a llamada.'],
    ],
  },
];

/** Los nombres coinciden con SESSION_TOPICS: así Hoy sabe qué guion abrir. */
export const TEMAS_LUNES: TemaLunes[] = [
  {
    nombre: 'Propósito e identidad',
    sesion: [
      ['Idea central', 'Lo que haces no es quien eres. Cuando el logro sostiene tu valor, parar se siente como desaparecer.'],
      ['Pregunta para la sala', 'Preséntate sin decir a qué te dedicas.'],
      ['Ejercicio', '10 minutos por escrito: «Soy alguien que…», cinco veces, sin mencionar trabajo ni dinero.'],
      ['Para llevar', 'Una decisión de esta semana tomada desde esa lista.'],
    ],
  },
  {
    nombre: 'Cuerpo y energía',
    sesion: [
      ['Idea central', 'El cuerpo es lo primero que se sacrifica y lo primero que decide por ti.'],
      ['Pregunta para la sala', '¿Qué fue lo primero que dejaste cuando subió la presión?'],
      ['Ejercicio', '5 minutos de respiración lenta. Después, anotar una decisión pendiente y ver si cambió.'],
      ['Para llevar', 'Una hora fija para dormir, siete días.'],
    ],
  },
  {
    nombre: 'Dinero',
    sesion: [
      ['Idea central', 'El dinero calma un rato. No contesta la pregunta de si eres suficiente.'],
      ['Pregunta para la sala', '¿Qué sientes en el cuerpo justo antes de cobrar?'],
      ['Ejercicio', 'Escribir la primera frase sobre dinero que oíste en tu casa. ¿Todavía decide por ti?'],
      ['Para llevar', 'Cobrar o conversar algo que vienes aplazando.'],
    ],
  },
  {
    nombre: 'Familia y pareja',
    sesion: [
      ['Idea central', 'Puedes dirigir a muchos afuera y no saber pedir nada adentro.'],
      ['Pregunta para la sala', '¿Qué acuerdo de tu casa nunca se ha dicho en voz alta?'],
      ['Ejercicio', 'Escribir una carta de seis líneas que no hay que enviar.'],
      ['Para llevar', 'Una conversación de 15 minutos, sin resolver nada: solo escuchar.'],
    ],
  },
];
