/**
 * Fábrica de contenido — los cuatro perfiles de cliente y los temas del lunes.
 *
 * Salen de leer 25 sesiones y 12 llamadas de venta de 20 personas (dic 2026).
 * Reglas: patrones, nunca casos (sin nombres, ciudad ni oficio reconocible);
 * los anuncios son borradores que aprueba el equipo, sin cifras de facturación.
 */
import { MAS_TEMAS_LUNES } from '@/data/fabricaLunes';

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

/** Un momento de la sesión del lunes, con las palabras exactas. */
export interface Momento {
  titulo: string;
  minutos: number;
  /** Lo que se dice en voz alta, tal cual. */
  decir: string;
  /** Solo para quien dirige: no se lee. */
  nota?: string;
}

export interface TemaLunes {
  nombre: string;
  idea: string;
  /** Lo que hay que tener listo días antes. */
  requisito?: string;
  guion: Momento[];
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
      ['Formato', 'Norman a cámara, 40 a 45 segundos, sin música al inicio.'],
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
      ['Formato', 'Carrusel de seis láminas. Solo para llevar a El Despertar, no a llamada.'],
    ],
  },
];

/** Sirve para cualquier tema: qué decir si alguien se quiebra o cuenta algo delicado. */
export const SI_ALGUIEN_SE_QUIEBRA: Parte[] = [
  ['Si alguien se emociona', '«Tómate tu tiempo. Aquí no tienes que explicar nada. ¿Quieres seguir, o prefieres que sigamos nosotros y hablamos tú y yo al terminar?»'],
  ['Si alguien da consejos a otro', '«Gracias por querer ayudar. Hoy solo escuchamos: cada persona encuentra lo suyo.»'],
  ['Si alguien cuenta un caso ajeno', '«Dejemos a esa persona fuera de la sala. ¿Qué te pasa a ti con eso?»'],
  ['Si alguien habla de hacerse daño o corre peligro', '«Gracias por decirlo. Esto no lo vas a llevar en soledad.» Detén el ejercicio, que alguien del equipo se quede con esa persona y busquen ayuda profesional o la línea de emergencias de su país en ese momento. La sesión puede esperar.'],
];

/** Los nombres coinciden con SESSION_TOPICS: así Hoy sabe qué guion abrir. */
export const TEMAS_LUNES: TemaLunes[] = [
  {
    nombre: 'Propósito e identidad',
    idea: 'Lo que haces no es quien eres.',
    guion: [
      {
        titulo: 'Apertura', minutos: 4,
        decir: `Bienvenidos. Antes de empezar, cierren lo que tengan abierto: el correo, el chat, la otra pestaña. Eso va a seguir ahí en 45 minutos.

Pongan los pies en el piso. Tomen aire por la nariz… y suéltenlo despacio. Otra vez. Una más, a su ritmo.

Hoy no venimos a resolver el negocio. Venimos a mirar desde dónde lo estamos dirigiendo.

Tres acuerdos. Lo que se cuenta aquí, se queda aquí. Nadie da consejos: escuchamos. Y pueden pasar la palabra sin explicar por qué.`,
        nota: 'Deja diez segundos de silencio después de la tercera respiración. No los llenes.',
      },
      {
        titulo: 'La idea', minutos: 6,
        decir: `Quiero empezar con una pregunta sencilla. Cuando alguien les dice «cuéntame de ti», ¿qué responden primero?

Casi siempre decimos a qué nos dedicamos. El cargo, la empresa, lo que construimos. Y está bien, eso es parte de nosotros. El problema empieza cuando es lo único que sabemos responder.

Lo que haces no es quien eres.

Durante años, lo que hacemos nos trae reconocimiento. Nos va bien, nos felicitan, nos buscan. Y sin darnos cuenta firmamos un contrato silencioso: valgo mientras logre.

¿Cómo se nota ese contrato? Se nota un domingo sin agenda, cuando aparece una inquietud que no sabemos nombrar. Se nota en vacaciones, revisando el teléfono sin que haya pasado nada. Se nota cuando alcanzamos algo grande y la alegría dura una tarde.

Porque cuando el logro sostiene tu valor, parar se siente como desaparecer.

Entonces buscamos otra meta. Y otra. Y ninguna alcanza, porque le estamos pidiendo a una meta que conteste una pregunta que no le toca.

Hoy no les voy a pedir que dejen de construir. Les voy a pedir que miren quién construye. Porque se puede hacer lo mismo desde el miedo a no valer o desde la tranquilidad de saber quién eres. Por fuera se ve igual. Por dentro es otra vida.

En Polaris lo decimos así: persigue el estado, no el resultado.`,
        nota: 'Habla despacio. Haz una pausa después de «valgo mientras logre» y otra después de «parar se siente como desaparecer».',
      },
      {
        titulo: 'La pregunta para la sala', minutos: 8,
        decir: `Ahora les toca a ustedes. Preséntense sin decir a qué se dedican. Sin cargo, sin empresa, sin profesión.

No hay una respuesta correcta. Y si se quedan en blanco, eso también es información: díganlo así, «no sé qué decir».

¿Quién quiere empezar?`,
        nota: 'Si nadie habla, espera quince segundos antes de ayudar. Luego di: «Es normal que cueste. ¿Qué fue lo primero que pensaron y descartaron?». Oye a tres o cuatro personas. A cada una, solo: «Gracias. ¿Cómo se sintió decirlo?»',
      },
      {
        titulo: 'El ejercicio', minutos: 12,
        decir: `Tomen papel y lápiz. Papel, no teléfono.

Escriban arriba: «Soy alguien que…». Van a completar esa frase cinco veces. Hay una regla: no pueden mencionar el trabajo ni el dinero.

Tienen diez minutos. Las dos primeras salen fáciles. La tercera va a costar. Quédense ahí, porque lo que aparece después de la tercera suele ser lo más cierto.

Empiecen.

(A los cinco minutos) Van por la mitad. Si se trabaron, piensen en algo que hacen cuando nadie los ve.

(A los nueve minutos) Un minuto más. Terminen la frase en la que están.

Ahora léanlas en silencio y marquen una: la que más les gustaría que fuera verdad todos los días.`,
        nota: 'Silencio completo mientras escriben. No pongas música ni comentes. Haz tú también el ejercicio.',
      },
      {
        titulo: 'Compartir', minutos: 9,
        decir: `¿Quién quiere leer la frase que marcó? Solo la frase, sin explicarla.

(Después de cada una) Gracias. ¿Cuándo fue la última vez que viviste eso?

(Al terminar) Fíjense en algo: nadie leyó un logro. Y sin embargo, todo lo que oímos es valioso.`,
        nota: 'Oye entre tres y cinco. No interpretes ni corrijas las frases. Si alguien menciona trabajo, pregunta: «¿Y qué hay debajo de eso?»',
      },
      {
        titulo: 'Para llevar', minutos: 4,
        decir: `Esta semana, una sola cosa. Tomen una decisión desde la frase que marcaron.

No tiene que ser grande. Si escribieron «soy alguien que escucha», tal vez es una comida sin teléfono. Si escribieron «soy alguien que cuida», tal vez es irse a dormir a la hora que dijeron.

Escriban ahora mismo cuál es y qué día la van a tomar. Les doy un minuto.

El próximo lunes les voy a preguntar una cosa: qué sintieron al hacerlo. No si salió bien.`,
      },
      {
        titulo: 'Cierre', minutos: 2,
        decir: `Volvamos a los pies en el piso. Una respiración larga.

Lo que construyeron es valioso. Y ustedes ya valían antes de construirlo.

Persigue el estado, no el resultado. Nos vemos el lunes.`,
        nota: 'Termina ahí. No agregues avisos después de esta frase: si hay alguno, dalo antes del cierre.',
      },
    ],
  },
  {
    nombre: 'Cuerpo y energía',
    idea: 'El cuerpo es lo primero que se sacrifica y lo primero que decide por ti.',
    guion: [
      {
        titulo: 'Apertura', minutos: 4,
        decir: `Bienvenidos. Hoy vamos a empezar distinto: no me cuenten cómo va la semana. Cuéntense a ustedes cómo está el cuerpo.

Cierren los ojos si les resulta cómodo. Revisen la mandíbula… los hombros… el abdomen. No cambien nada todavía. Solo miren qué está apretado.

Ahora sí, suelten el aire despacio y dejen caer los hombros.

Tres acuerdos, como siempre. Lo que se cuenta aquí, se queda aquí. Nadie da consejos: escuchamos. Y pueden pasar la palabra sin explicar por qué.`,
        nota: 'Deja unos cinco segundos entre mandíbula, hombros y abdomen.',
      },
      {
        titulo: 'La idea', minutos: 6,
        decir: `Cuando sube la presión, todos hacemos el mismo recorte. Primero se va el sueño. Después el movimiento. Después comer sentados. Nos decimos que es por unos días.

El cuerpo es lo primero que se sacrifica. Y también es lo primero que decide por ti.

Piensen en la última respuesta de la que se arrepintieron. Un mensaje escrito con rabia, un sí que era un no, una conversación que se subió de tono. Ahora recuerden cómo estaba el cuerpo ese día. ¿Cuánto habían dormido? ¿Habían comido? ¿Llevaban horas sin levantarse de la silla?

Creemos que decidimos con la cabeza. Pero la cabeza trabaja con la energía que el cuerpo le entrega. Con poco sueño, un problema mediano se ve enorme. Con el pecho apretado, una pregunta suena a reclamo.

Por eso en Polaris leemos cuatro cosas todos los días: energía, claridad, saturación y sueño. No es para calificarse. Es para saber desde dónde van a decidir hoy.

Y hay algo más. Muchas personas aprendimos a tratar el cuerpo como un empleado que nunca puede quejarse. Le exigimos, lo callamos, y cuando por fin habla, nos molesta.

Hoy les propongo lo contrario: escucharlo antes de que tenga que gritar. No para rendir más. Para estar presentes en lo que ya tienen.`,
        nota: 'Da diez segundos después de «¿cómo estaba el cuerpo ese día?». No hagas promesas de salud ni hables de enfermedades.',
      },
      {
        titulo: 'La pregunta para la sala', minutos: 8,
        decir: `Les pregunto: ¿qué fue lo primero que dejaron cuando subió la presión?

Una sola cosa. Puede ser el sueño, caminar, almorzar con alguien, un deporte, la música.

Y después cuéntennos: ¿hace cuánto fue?`,
        nota: 'Oye a cuatro o cinco personas, con respuestas cortas. Si alguien se justifica, di: «No hay que defenderlo. ¿Qué te daba eso que ahora te falta?»',
      },
      {
        titulo: 'El ejercicio', minutos: 12,
        decir: `Escriban en un papel una decisión que tengan pendiente. Una frase. Al lado, pongan de 0 a 10 qué tan pesada se siente.

Ahora dejen el papel a un lado. Vamos a respirar cinco minutos. Es una respiración suave, sin forzar y sin retener el aire. Si en algún momento se marean o se incomodan, vuelvan a su respiración normal y quédense escuchando.

Siéntense con la espalda apoyada. Tomen aire por la nariz mientras cuento cuatro: uno, dos, tres, cuatro. Y suéltenlo mientras cuento seis: uno, dos, tres, cuatro, cinco, seis.

Otra vez. Entra: uno, dos, tres, cuatro. Sale: uno, dos, tres, cuatro, cinco, seis.

(Sigue contando un minuto más. Luego) Ahora sigan ustedes, en silencio, con ese mismo ritmo.

(A los tres minutos) Si la mente se fue, no pasa nada. Vuelvan a la salida del aire.

(A los cinco minutos) Respiren normal. Abran los ojos cuando quieran.

Tomen el papel y lean la misma decisión. ¿Qué número le pondrían ahora? Escríbanlo. Y abajo, una línea: ¿qué ven ahora que antes no veían?`,
        nota: 'Quien esté en embarazo, o tenga una condición del corazón, respiratoria o epilepsia, puede acompañar con su respiración normal. Dilo antes de empezar. Si para alguien el número no cambió, también está bien.',
      },
      {
        titulo: 'Compartir', minutos: 9,
        decir: `¿A quién le cambió el número? ¿Hacia dónde?

¿A quién no le cambió? También cuenta: a veces lo que necesitamos no es calma, es descanso.

(A quien quiera seguir) ¿Qué viste en la segunda lectura?

La decisión es la misma. Lo que cambió fue el estado desde el que la miraron.`,
        nota: 'No pidas que cuenten cuál es la decisión. Si la cuentan, no ayudes a resolverla.',
      },
      {
        titulo: 'Para llevar', minutos: 4,
        decir: `Esta semana, una sola cosa: una hora fija para dormir, siete días.

No les pido dormir más. Les pido la misma hora. Escríbanla ahora. Que sea una hora que de verdad puedan sostener, no la ideal.

Al lado, escriban qué tienen que apagar media hora antes para llegar a ella.

Y si un día no se puede, no hay nada que recuperar. Al día siguiente se vuelve a la hora.`,
      },
      {
        titulo: 'Cierre', minutos: 2,
        decir: `Una respiración más, juntos. Entra… y sale despacio.

El cuerpo no es el vehículo que los lleva a la vida. Es el lugar donde la vida está pasando.

Persigue el estado, no el resultado. Descansen. Nos vemos el lunes.`,
        nota: 'Termina ahí. Los avisos van antes del cierre.',
      },
    ],
  },
  {
    nombre: 'Dinero',
    idea: 'El dinero calma un rato. No contesta la pregunta de si eres suficiente.',
    guion: [
      {
        titulo: 'Apertura', minutos: 4,
        decir: `Bienvenidos. Pies en el piso, espalda apoyada, una respiración larga.

Hoy hablamos de dinero. Quiero decirles desde ya qué no vamos a hacer: no vamos a hablar de cifras, ni de inversiones, ni de quién gana más. Nadie tiene que contar cuánto tiene ni cuánto debe.

Vamos a hablar de lo que sentimos cuando el dinero aparece en la conversación.

Los acuerdos de siempre: lo que se cuenta aquí, se queda aquí. Escuchamos sin aconsejar. Y pueden pasar la palabra sin explicar por qué.`,
        nota: 'Es el tema en que más se compara la gente. Si alguien dice una cifra, sigue sin comentarla.',
      },
      {
        titulo: 'La idea', minutos: 6,
        decir: `Recuerden la última vez que entró un dinero que estaban esperando. ¿Cuánto les duró la tranquilidad?

A algunas personas les dura una semana. A otras, una noche. Y luego vuelve la misma inquietud, con un número nuevo.

El dinero calma un rato. Y es importante: paga la casa, el colegio, la salud. Nadie aquí va a decir que no importa. Pero hay una pregunta que no puede contestar, y es si eres suficiente.

Cuando le pedimos eso, pasan dos cosas. A veces lo perseguimos sin parar, porque nunca alcanza. Y a veces lo evitamos: no miramos la cuenta, aplazamos el cobro, bajamos el precio antes de que nos lo pidan.

Parecen conductas opuestas. Debajo suele haber la misma frase: «si cobro, me van a rechazar», «si no tengo, no valgo», «si pido, soy una carga».

Esas frases casi nunca son nuestras. Las oímos en una cocina, en un carro, detrás de una puerta, cuando teníamos seis u ocho años. Nadie nos las enseñó a propósito. Las aprendimos mirando.

Y el que decide hoy, frente a un cliente o a un socio, a veces no es el adulto. Es ese niño o esa niña que oyó una frase y la guardó.

Hoy no vamos a cambiar esa frase. Vamos a oírla completa, por primera vez, para saber cuándo está hablando ella y cuándo estamos hablando nosotros.`,
        nota: 'Pausa larga después de «si eres suficiente». No des consejos financieros, ni siquiera si te los piden: «Eso lo miramos con calma en otro espacio.»',
      },
      {
        titulo: 'La pregunta para la sala', minutos: 8,
        decir: `Piensen en el momento justo antes de cobrar, de decir un precio o de pedir un dinero que les deben.

¿Qué sienten en el cuerpo? No qué piensan. ¿Dónde lo sienten?

Puede ser la garganta, el estómago, las manos, una risa nerviosa. ¿Quién empieza?`,
        nota: 'Si alguien responde con una opinión, repite con calma: «¿Y en el cuerpo, dónde?». Con cuatro personas basta.',
      },
      {
        titulo: 'El ejercicio', minutos: 12,
        decir: `Papel y lápiz. Esto es solo para ustedes; nadie lo va a leer.

Vuelvan a la casa donde crecieron. Miren la cocina, la mesa, quién estaba. ¿Qué se decía sobre el dinero? Tal vez no se decía nada, y el silencio era la frase.

Escriban la primera frase que recuerden. Tal como sonaba. Tienen tres minutos.

(A los tres minutos) Ahora, debajo, contesten: ¿quién la decía? ¿Y qué estaba tratando de cuidar esa persona? Tres minutos.

(A los seis minutos) Última parte. Escriban: ¿dónde sigue decidiendo esa frase por mí? Busquen un ejemplo de este mes. Uno solo. Cuatro minutos.

(Al final) Lean la frase una vez más. Y debajo escriban: «Gracias. De aquí en adelante decido yo.»`,
        nota: 'Puede salir tristeza o rabia con los padres. No la empujes ni la corrijas: «Hicieron lo que pudieron con lo que sabían, y a ti te tocó sentirlo. Las dos cosas son ciertas.»',
      },
      {
        titulo: 'Compartir', minutos: 9,
        decir: `Quien quiera, lea solo la frase que oía en su casa. Nada más.

(Después de cada una) Gracias. ¿Quién más oyó algo parecido? Levanten la mano.

(Al terminar) Miren cuántas frases se repiten. No era un problema de ustedes. Era una herencia. Y las herencias se pueden revisar.`,
        nota: 'Que sea ágil: frase, gracias, manos. No entres en la historia de cada familia.',
      },
      {
        titulo: 'Para llevar', minutos: 4,
        decir: `Esta semana, una sola cosa: cobrar o conversar algo que vienen aplazando.

Una factura vencida, un precio que hay que actualizar, una cuenta pendiente con un socio o con alguien de la familia. Escriban cuál es, con quién y qué día.

Y les regalo una frase para empezar, por si no saben cómo: «Hay algo que he venido aplazando y quiero hablarlo contigo con calma. ¿Tienes diez minutos?»

Antes de llamar, una respiración larga. Lo que vamos a mirar el lunes es cómo estaban ustedes, no cuánto recogieron.`,
        nota: 'Si alguien está en apuros económicos, su tarea es otra: contarle la situación a una persona de confianza. Nunca sugieras endeudarse.',
      },
      {
        titulo: 'Cierre', minutos: 2,
        decir: `Pies en el piso. Aire que entra… y sale.

El dinero es una herramienta muy buena y un juez muy malo. Úsenlo para lo primero.

Persigue el estado, no el resultado. Nos vemos el lunes.`,
        nota: 'Termina ahí. No hagas ninguna oferta ni venta después de este tema.',
      },
    ],
  },
  {
    nombre: 'Familia y pareja',
    idea: 'Puedes dirigir a muchos afuera y no saber pedir nada adentro.',
    guion: [
      {
        titulo: 'Apertura', minutos: 4,
        decir: `Bienvenidos. Antes de empezar, piensen en la última persona de su casa con la que hablaron hoy. ¿Qué le dijeron? ¿Fue una conversación o fue logística?

No hay que contestar. Solo tráiganla aquí con ustedes.

Una respiración larga. Otra.

Hoy los acuerdos importan más que nunca. Lo que se cuenta aquí, se queda aquí. Hablamos de nosotros, no de las personas que no están para responder. Nadie aconseja. Y pueden pasar la palabra sin explicar por qué.`,
        nota: 'Puede haber parejas, familiares o socios en la misma sala. Si es así, recuérdalo: «Nadie contesta por el otro.»',
      },
      {
        titulo: 'La idea', minutos: 6,
        decir: `Hay personas que coordinan equipos enteros, negocian con calma, resuelven problemas difíciles antes del almuerzo. Y llegan a la casa y no saben decir «hoy me hiciste falta».

Puedes dirigir a muchos afuera y no saber pedir nada adentro.

¿Por qué pasa? Porque afuera tenemos un papel. Hay una agenda, un cargo, una respuesta esperada. Adentro no hay papel que nos proteja. Adentro nos ven.

Entonces hacemos lo que sabemos hacer: resolver. Pagamos, organizamos, llevamos, traemos. Y creemos que con eso ya está dicho. «Todo esto lo hago por ustedes.»

Del otro lado, muchas veces, nadie estaba pidiendo más. Estaban pidiendo que nos quedáramos un rato.

También están los acuerdos que nunca se hicieron. Quién se encarga de qué. Cuánto trabajo es demasiado. Qué días son de la familia. Cada uno cree que el otro lo sabe. Y cuando no se cumple, duele como una promesa rota, aunque nadie la haya prometido en voz alta.

Un acuerdo que no se ha dicho no es un acuerdo. Es una expectativa.

Hoy no vamos a arreglar la familia de nadie. Vamos a hacer algo más pequeño y más difícil: encontrar una cosa que no hemos dicho.`,
        nota: 'No asumas que todos tienen pareja o hijos. «Tu casa» puede ser un hermano, una madre o la propia compañía.',
      },
      {
        titulo: 'La pregunta para la sala', minutos: 8,
        decir: `¿Qué acuerdo de su casa nunca se ha dicho en voz alta?

Les doy un ejemplo para arrancar: «Se da por hecho que yo contesto el teléfono a cualquier hora». O «se da por hecho que las cuentas las llevo yo».

Empiecen la frase así: «En mi casa se da por hecho que…». ¿Quién la completa?`,
        nota: 'Si alguien empieza a quejarse de otra persona, devuélvelo con cuidado: «¿Y qué has dado tú por hecho?»',
      },
      {
        titulo: 'El ejercicio', minutos: 12,
        decir: `Van a escribir una carta de seis líneas. Y les aviso desde ahora: no hay que enviarla. Eso les permite decir la verdad.

Elijan a una persona. La primera que apareció, no la más conveniente.

Yo les doy el comienzo de cada línea y ustedes la terminan. Un minuto y medio para cada una.

Uno: «Hay algo que no te he dicho…»

Dos: «Cuando pasa eso, yo me siento…»

Tres: «Lo que hago en vez de decírtelo es…»

Cuatro: «Lo que te agradezco y tampoco te he dicho es…»

Cinco: «Lo que necesito es…»

Seis: «Lo que puedo ofrecerte es…»

Ahora léanla completa, en silencio. Subrayen la línea que más les costó.`,
        nota: 'Lee cada comienzo dos veces, despacio. Si la persona elegida ya murió, la carta también vale. Si en la relación hay miedo o maltrato, no la animes a hablar con esa persona: háblale aparte y orienta a buscar ayuda profesional.',
      },
      {
        titulo: 'Compartir', minutos: 9,
        decir: `No les voy a pedir que lean la carta. Solo díganme qué número les costó más: ¿uno, dos, tres, cuatro, cinco o seis?

(Después de oír varias respuestas) ¿A alguien le costó la cinco, lo que necesito? ¿Qué hace difícil pedirlo?

¿Y la cuatro, lo que agradezco? A veces la distancia no se hizo con lo que dijimos. Se hizo con lo que dejamos de agradecer.`,
        nota: 'Los números dejan participar sin exponerse. Si alguien quiere leer una línea, bien; solo una.',
      },
      {
        titulo: 'Para llevar', minutos: 4,
        decir: `Esta semana, una sola cosa: una conversación de 15 minutos con esa persona, sin resolver nada. Solo escuchar.

Empieza así: «Quiero saber cómo estás. No voy a arreglar nada, solo quiero oírte.»

Si aparecen las ganas de dar una solución, y van a aparecer, digan esto: «Cuéntame más».

Los teléfonos, en otro cuarto. Escriban ahora qué día y a qué hora.

Si esa conversación hoy no es posible o no es segura, tengan los 15 minutos con otra persona de confianza.`,
      },
      {
        titulo: 'Cierre', minutos: 2,
        decir: `Guarden la carta donde solo ustedes la encuentren. O rómpanla. Ya hizo su trabajo.

Una respiración larga.

A la gente que queremos no le hace falta nuestra mejor versión. Le hace falta que estemos.

Persigue el estado, no el resultado. Vayan a casa. Nos vemos el lunes.`,
        nota: 'Termina ahí. Quédate diez minutos conectado o en la sala por si alguien necesita hablar.',
      },
    ],
  },
  ...MAS_TEMAS_LUNES,
];
