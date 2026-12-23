/**
 * Fábrica — mentorías uno a uno: las diez semanas, los guiones de 60 minutos,
 * los momentos difíciles y las preguntas por tema. Mismas reglas que
 * data/fabrica.ts: patrones, nunca casos; borradores que revisa el equipo.
 */
import type { Momento } from '@/data/fabrica';

export interface GuiaSemana {
  nombre: string;
  /** Qué debe quedar claro al terminar. */
  objetivo: string;
  abrir: string;
  preguntas: string[];
  escuchar: string;
  ejercicio: string;
  tarea: string;
  avance: string;
  atascado: string;
}
export interface Situacion { nombre: string; debajo: string; decir: string; evitar: string; seguir: string }
export interface PreguntasTema { nombre: string; preguntas: string[]; pensar: string[]; seguir: string }
export interface PasoMentor { titulo: string; texto: string }

/** En el orden de MENTORSHIP_PROGRAM: la posición 0 es la semana 1. */
export const SEMANAS: GuiaSemana[] = [
  {
    nombre: 'Punto de partida',
    objetivo: 'La persona sabe cómo está hoy, sin adornarlo, y tiene un Norte escrito en una frase que entiende y siente suya. También sabe cómo vamos a trabajar y qué se espera de cada parte.',
    abrir: `Qué bueno que estés aquí. Hoy no hay nada que demostrar ni nada que traer resuelto.

Quiero conocerte y que salgamos con dos cosas claras: cómo estás hoy y hacia dónde quieres caminar estos noventa días.

Te voy a hacer preguntas sencillas. Si alguna no la quieres contestar, dices «esa no» y pasamos a la siguiente.

Empecemos por algo fácil: ¿desde qué lugar te conectas y cómo venías hace diez minutos?`,
    preguntas: [
      '¿Cómo es un sábado tuyo, desde que abres los ojos hasta que apagas la luz?',
      '¿Qué parte de ese sábado te gusta y no quisieras perder?',
      '¿Qué te haría decir, dentro de unas semanas, que valió la pena empezar?',
      'Cuando imaginas que esto funcionó, ¿qué estás suponiendo que tendría que cambiar primero: tú, otra persona o las circunstancias? ¿De dónde sacas eso?',
      '¿Qué te daría pena que siguiera igual dentro de noventa días?',
    ],
    escuchar: 'Fíjate si cuenta su vida como una lista de pendientes o si aparece alguien, un gusto, un rato propio. Anota las frases que empiezan con «debería» o «tengo que»: suelen señalar un Norte prestado. Si habla mucho del negocio y nada de cómo duerme o con quién come, no lo señales todavía; pregúntalo con curiosidad.',
    ejercicio: `Vamos a escribir tu Norte. Toma papel y lápiz.

Divide la hoja en dos. A la izquierda escribe «Hoy». A la derecha, «En noventa días».

En el lado de hoy, completa tres frases: «Me despierto y siento…», «Al final del día me queda…», «Lo que más se me olvida es…». Tienes tres minutos. Escribe lo primero que llegue.

(A los tres minutos) Pasa al otro lado. Las mismas tres frases, como quisieras poder contestarlas. Cosas que se puedan ver un día cualquiera. Tres minutos.

(A los seis minutos) Léeme el lado derecho, despacio.

(Escucha completo) ¿Cuál de esas tres, si cambiara, movería a las otras dos? Enciérrala en un círculo.

Ahora conviértela en una sola frase que empiece así: «En estos noventa días quiero vivir…». Dos minutos.

Léela en voz alta. ¿Suena a ti o suena a lo que alguien espera de ti? Si suena ajena, cámbiale una palabra y vuelve a leerla.`,
    tarea: 'Desde mañana, y durante siete días, hacer el check-in diario en la app antes de abrir el primer mensaje. Se sabe si se hizo porque en la próxima sesión me muestras tus registros en la app, con su fecha.',
    avance: 'Dice su Norte de memoria, con palabras sencillas, y puede contar cómo se vería un día cualquiera. Habla de cómo está hoy sin justificarse ni disculparse.',
    atascado: `No saber qué quieres también es un punto de partida, y me sirve que lo digas.

Dejemos los noventa días por ahora. Cuéntame de la semana pasada: ¿hubo un rato, aunque fuera de cinco minutos, en el que estuviste bien?

(Espera) ¿Dónde estabas? ¿Qué había ahí que otros días falta?

Tu Norte provisional va a ser tener más de eso. Escríbelo así, tal cual. En unas semanas lo ajustamos con lo que vayas viendo.`,
  },
  {
    nombre: 'Lo que crees',
    objetivo: 'La persona reconoce una creencia que hoy decide por ella y sabe en qué momentos aparece. Sale con una frase nueva, creíble, y una acción pequeña para ponerla a prueba.',
    abrir: `Hoy vamos a mirar algo que casi siempre pasa sin que lo veamos: las frases que damos por ciertas.

Todos tenemos algunas. «Si quiero que quede bien, lo hago yo.» «A mí las cosas me cuestan más.» Llevan tanto tiempo ahí que ya no suenan a opinión.

No vamos a discutir con ninguna. Solo quiero que encontremos una y le hagamos un par de preguntas.

Cuéntame primero: ¿qué se te quedó dando vueltas desde que hablamos?`,
    preguntas: [
      '¿Qué frase te repites cuando algo te sale mal?',
      '¿En qué momento de la semana la oíste, o la pensaste, por última vez?',
      '¿Qué dejaste de hacer o de pedir por creerla?',
      '¿Cómo distingues, cuando la piensas, entre lo que viste y lo que supusiste?',
      'Si esa frase dejara de ser cierta, ¿qué tendrías que atreverte a hacer?',
    ],
    escuchar: 'Atención a «siempre», «nunca», «la gente es así», «yo soy así»: ahí suele haber una creencia presentada como un hecho. Mira también dónde se ríe o cambia de tema. Repite la frase tal como la dijo y pregunta si la oyó así; que sea la persona quien le ponga significado.',
    ejercicio: `Escribe arriba en la hoja la frase que encontramos, con tus palabras exactas.

Debajo haz tres columnas: «Lo que vi», «Lo que supuse», «Lo que hice».

Piensa en la última vez que la frase apareció. En la primera columna pon solo lo que habría grabado una cámara: quién estaba, qué dijo, qué hora era. Tres minutos.

(A los tres minutos) En la segunda, lo que tu cabeza agregó. «No le importa», «se va a caer todo», lo que haya sido. Dos minutos.

(A los cinco minutos) En la tercera, lo que hiciste después. Un minuto.

Ahora mira la segunda columna. Busca un recuerdo, uno solo, en el que haya pasado algo distinto de lo que esa frase anuncia. Escríbelo. Dos minutos.

(A los ocho minutos) Con ese recuerdo al lado, escribe una frase nueva que hoy sí puedas creer. Que empiece con «Estoy aprendiendo a…» o «También es cierto que…».

Léeme las dos, la de antes y la nueva. ¿Qué cambia en tu cuerpo entre una y otra?`,
    tarea: 'Antes del jueves, hacer una acción pequeña que contradiga la creencia y dejarla escrita el mismo día en tres renglones: qué vi, qué supuse, qué hice. Se sabe si se hizo porque el jueves me envías esos tres renglones.',
    avance: 'En medio de una conversación se detiene y dice algo como «eso lo estoy suponiendo». La frase vieja sigue apareciendo, pero ahora la nota a tiempo.',
    atascado: `Está bien si no encuentras ninguna. De cerca, las creencias se parecen mucho a la realidad.

Probemos por otro lado. Dime algo que esta semana te pidieron, o que quisiste pedir, y no se dio.

(Espera) Completa esta frase sin pensarla mucho: «No lo hice porque…».

Otra vez: «Y eso sería grave porque…».

Lo que acabas de decir ya nos sirve. Escríbelo igual, sin arreglarlo, y trabajamos con eso los minutos que nos quedan. No hay que ponerse al día con nada.`,
  },
  {
    nombre: 'Lo que sientes',
    objetivo: 'La persona puede ponerle nombre a lo que siente, ubicarlo en el cuerpo y esperar un momento antes de responder. Sabe cuál es la emoción que más tapa y qué usa para taparla.',
    abrir: `Hoy vamos despacio. El tema es lo que sientes, y a la mayoría nos enseñaron a explicarlo más que a notarlo.

Hagamos una prueba corta. Te pregunto cómo estás y no vale contestar «bien», «con cansancio» ni «con mucho trabajo».

(Pausa) ¿Cómo estás?

Si no llega la palabra, dime dónde lo notas: el pecho, la nuca, las manos. Por ahí entramos.`,
    preguntas: [
      '¿Cuál fue la emoción que más te visitó esta semana?',
      '¿Cómo te das cuenta de que llegó: por el cuerpo, por el tono de voz, por lo que haces después?',
      '¿Qué haces para no sentirla: trabajas más, comes, miras el teléfono, haces bromas?',
      'Piensa en tu último enojo: ¿qué historia te contaste en los primeros diez segundos, y qué parte de esa historia no habías comprobado?',
      '¿Qué emoción te costaría que alguien te viera, y qué temes que piense?',
    ],
    escuchar: 'Nota si responde con pensamientos («siento que ellos no entienden») donde esperabas una emoción. Un «bien» muy rápido, una risa en medio de algo serio o un «no es para tanto» pueden estar cubriendo algo; pregunta una sola vez y respeta la respuesta. Si aparece un dolor grande o reciente, deja el ejercicio, acompaña y ofrece buscar apoyo profesional.',
    ejercicio: `Vamos a escribir sin corregir. Lo que salga se queda contigo, no me lo tienes que leer.

Piensa en un momento de esta semana que todavía te apriete un poco. De tamaño mediano: algo incómodo, no lo más duro de tu vida.

Pon los pies en el suelo. ¿Dónde lo sientes? Escribe el lugar y cómo es: peso, calor, nudo, vacío. Un minuto.

(Al minuto) Ahora escribe seis minutos seguidos empezando con «Lo que me pasó fue…». Que el lápiz no pare. Si no sabes cómo seguir, escribe «no sé cómo seguir» hasta que aparezca algo. Si se vuelve demasiado, levantas el lápiz, me avisas y paramos.

(A los cuatro minutos de escritura) Sigue con esta frase: «Y lo que de verdad sentí fue…».

(A los seis minutos de escritura) Suelta el lápiz. Una exhalación larga.

Repasa la hoja con los ojos y subraya una palabra que nombre una emoción. Si no hay ninguna, escríbela ahora.

Dímela, solo la palabra. ¿Qué te estaba pidiendo: descanso, respeto, compañía, una pausa?`,
    tarea: 'El miércoles por la noche, diez minutos de escritura a mano sobre un momento de ese día que movió algo, con el teléfono en silencio. Si se hace demasiado, se para ahí y también cuenta. Se sabe si se hizo porque el jueves me mandas una sola palabra: la emoción que subrayaste.',
    avance: 'Usa palabras más precisas que «bien» o «mal» y las dice sin dar explicaciones. Cuenta un momento en el que sintió el impulso de responder y esperó.',
    atascado: `Si hoy no sientes nada en particular, empecemos justo por ahí. A veces ese «nada» es lo que queda después de aguantar mucho rato.

No te voy a pedir que escribas. Pon una mano en el pecho o en el abdomen, donde te resulte cómodo, y acompáñame tres respiraciones.

(Después de la tercera) Del uno al diez, ¿cuánta energía tienes hoy? ¿Y cuánta tenías el lunes?

¿Qué pasó entre un número y el otro? Cuéntamelo como si fuera una película, sin explicarla. Yo te voy ayudando a encontrar las palabras.`,
  },
  {
    nombre: 'Tu porqué',
    objetivo: 'La persona puede decir para qué hace lo que hace en una frase propia, y la ha contrastado con una situación real de su semana. Distingue entre lo que le importa y lo que sostiene por costumbre.',
    abrir: `Ya miramos lo que crees y lo que sientes. Hoy la pregunta es para qué.

La palabra propósito a veces pesa, como si hubiera que encontrar una gran misión. Aquí la vamos a usar en pequeño: qué hace que un día valga la pena para ti.

No busco una frase bonita. Me sirve más una sencilla que te ayude a decidir un miércoles a las cuatro de la tarde.

¿Qué fue lo último que hiciste con gusto aunque te cansara?`,
    preguntas: [
      '¿Qué te gustaba hacer a los diez o doce años que todavía te llama?',
      '¿En qué te buscan las personas cuando necesitan ayuda, aparte de lo que vendes?',
      '¿Qué sigues haciendo solo porque un día dijiste que lo ibas a hacer?',
      'Cuando dices «esto es importante para mí», ¿cómo lo sabes: por lo que sientes al hacerlo, por el tiempo que le das o por lo que dirían otros?',
      'Si alguien que te quiere contara qué dejaste en su vida, ¿qué te gustaría que fuera cierto?',
    ],
    escuchar: 'Compara la energía de la voz: hay temas en los que habla más rápido, se endereza o sonríe, y otros que recita. Si el porqué siempre es otra persona («por mi familia», «por mi gente»), recíbelo y pregunta qué hay ahí para quien lo dice. Atención a la frase muy pulida: quizá sea verdadera, o quizá la trae aprendida.',
    ejercicio: `Vamos a bajar tu porqué a la mesa de la cocina.

Escribe algo que hiciste esta semana y te tomó bastante tiempo. Una actividad concreta.

Yo te voy a preguntar «¿para qué?» varias veces, y tú escribes cada respuesta en un renglón nuevo. Sin apuro.

¿Para qué lo hiciste? (Espera a que escriba)

¿Y eso para qué? (Espera)

¿Y eso para qué te importa a ti? (Espera. Repite hasta cinco veces, o para antes si la respuesta ya toca algo verdadero)

Lee todos los renglones, de arriba abajo. ¿En cuál se te movió algo? Ponle una marca.

Con ese renglón vamos a armar una frase: «Quiero que lo que hago sirva para…». Tres minutos.

(A los tres minutos) Ahora la probamos. Piensa en una situación que tengas abierta esta semana. Escribe qué harías si siguieras la costumbre y qué harías si siguieras esa frase. Dos minutos.

¿Se parecen o son caminos distintos? Cuéntame qué ves.`,
    tarea: 'El viernes, antes de almorzar, tomar una decisión pequeña que esté pendiente y que se pueda cambiar después, leyendo primero la frase del porqué en voz alta. Se sabe si se hizo porque la decisión queda escrita junto a la frase, con la hora.',
    avance: 'Cuando habla de una decisión, explica para qué la tomó sin que se lo pregunten. Deja o reduce algo que venía haciendo solo por costumbre.',
    atascado: `Si la palabra propósito te queda grande hoy, la guardamos en un cajón.

Hagamos algo más simple. Cuéntame tres momentos de este mes en los que se te pasó el tiempo sin darte cuenta. Pueden ser muy pequeños: cocinar, arreglar algo, conversar.

(Toma nota de los tres y léelos en voz alta) ¿Qué tienen en común?

(Espera) Eso que acabas de decir es una pista, y con una pista alcanza. Tu semana consiste en repetir uno de esos momentos a propósito y contarme cómo llegaste y cómo saliste.`,
  },
  {
    nombre: 'Tu mejor estado',
    objetivo: 'La persona sabe qué condiciones le ayudan a concentrarse y a disfrutar lo que hace, y cuáles la sacan de ahí. Sale con un bloque de trabajo sin interrupciones ya puesto en el calendario.',
    abrir: `Hoy vamos a hablar de esos ratos en los que todo fluye. Haces una cosa, la haces completa, y cuando miras el reloj pasó una hora.

Muchas personas creen que esos ratos llegan por suerte. Yo quiero que miremos qué había alrededor cuando te pasó.

Persigue el estado, no el resultado: esta semana la frase se vuelve práctica.

¿Cuándo fue tu mejor hora de los últimos siete días?`,
    preguntas: [
      '¿A qué hora del día piensas con más claridad?',
      '¿Qué había a tu alrededor en esa mejor hora: ruido, silencio, gente, luz, comida?',
      '¿Qué es lo que más te interrumpe, y cuántas de esas interrupciones las empiezas tú?',
      'Cuando sientes el impulso de mirar el teléfono en medio de algo, ¿qué pensamiento apareció justo antes?',
      '¿Qué tendrías que mirar de frente si pasaras una hora entera sin interrupciones?',
    ],
    escuchar: 'Escucha si describe la prisa con orgullo: «yo trabajo mejor bajo presión» puede ser cierto, o puede ser lo único que ha probado. Nota si las interrupciones siempre vienen de afuera en su relato. Cuando diga que no puede apagar el teléfono, pide un ejemplo de la última vez que hubo algo de verdad urgente.',
    ejercicio: `Vamos a armar tu receta. Primero preparamos el cuerpo y después escribimos.

Siéntate con comodidad. Durante dos minutos respira suave, sacando el aire un poco más lento de lo que entra. Sin retener. Si te mareas, vuelves a tu ritmo normal.

(A los dos minutos) Recuerda una hora en la que trabajaste a gusto. Vuelve al lugar. ¿Qué tenías en la mesa? ¿Qué habías hecho antes? ¿Quién sabía que no te podía llamar?

Escribe cuatro renglones: hora, lugar, qué hice justo antes, qué estaba apagado. Tres minutos.

(A los cinco minutos) Ahora recuerda un rato en el que no pudiste concentrarte. Los mismos cuatro renglones. Dos minutos.

(A los siete minutos) Compara las dos listas. Encierra la diferencia que esté en tus manos cambiar esta semana. Una.

Abre el calendario conmigo. Busca noventa minutos. Si noventa es mucho por ahora, cuarenta y cinco. Ponle nombre a lo que vas a hacer en ese bloque, una sola cosa.

Último paso: ¿a quién hay que avisarle que en ese rato no contestas? Escribe el mensaje ahora y léemelo antes de enviarlo.`,
    tarea: 'Cumplir el bloque que quedó en el calendario, el día y la hora acordados, con la mensajería cerrada. Se sabe si se hizo porque al terminar anotas a qué hora empezaste, a qué hora paraste y cómo te sentías al final.',
    avance: 'Habla de cómo se preparó antes de contar cuánto hizo. Protege un rato sin interrupciones sin pedir perdón por ello.',
    atascado: `Si el bloque no se dio, miremos qué pasó con calma, como quien revisa una receta que no cuajó.

¿Llegó la hora y no arrancaste, arrancaste y te interrumpieron, o ni siquiera la viste venir?

(Espera) Entonces ahí está lo que hay que ajustar, y es una sola cosa.

Hagámoslo más pequeño. Quince minutos, mañana, a la hora en que sueles tener la cabeza más despejada. El teléfono en un cajón. Una tarea que quepa en ese rato.

¿Qué tarea sería? Dímela y la ponemos en el calendario ahora.`,
  },
  {
    nombre: 'Dar y recibir',
    objetivo: 'La persona ve con quién y en qué se le va la energía, y dónde la recupera. Elige una relación en la que quiere pasar de llevarlo todo a hacer las cosas en compañía.',
    abrir: `Las semanas pasadas miramos hacia adentro. Hoy miramos lo que pasa entre tú y los demás.

Te propongo una imagen: la energía de tu semana es como el agua de una jarra. Se sirve, se comparte, a veces se derrama, y en algún momento hay que volver a llenarla.

Hoy quiero que veamos dónde se está yendo y quién te ayuda a llenarla.

Para empezar: ¿con quién hablaste esta semana y saliste mejor de lo que llegaste?`,
    preguntas: [
      '¿Qué persona o actividad te dejó con más ganas esta semana?',
      '¿Y cuál te dejó sin nada para el resto del día?',
      '¿Qué haces por otros que nadie te ha pedido?',
      'Cuando ayudas, ¿cómo te das cuenta de si lo haces por gusto, por costumbre o por miedo a que se molesten?',
      '¿Qué te cuesta recibir, y qué crees que quedarías debiendo si lo recibes?',
    ],
    escuchar: 'Oye las cuentas pendientes: «después de todo lo que hice», «nadie se da cuenta». Pueden hablar de una ayuda que esperaba algo a cambio y nunca lo dijo. Mira qué pasa cuando le reconoces algo: si lo desvía enseguida, recibir quizá sea la parte difícil. Si habla de soledad, quédate ahí un momento antes de seguir con el ejercicio.',
    ejercicio: `Dibuja un círculo en el centro de la hoja y escribe tu nombre. Alrededor pon los nombres de seis personas con las que más trataste estas dos semanas. Dos minutos.

(A los dos minutos) Entre tú y cada una vas a dibujar flechas. Si tú das, la flecha sale de ti. Si recibes, la flecha llega. Pueden ser las dos. Hazlas gruesas o delgadas según lo que sientas. Tres minutos.

(A los cinco minutos) Aléjate un poco de la hoja y mírala completa. ¿Qué te llama la atención?

(Escucha) Elige una relación donde quieras que las flechas cambien. Que sea una con confianza suficiente para conversar. Si en alguna hay miedo o maltrato, esa no va en este ejercicio: me lo cuentas y vemos qué ayuda necesitas.

Escribe tres renglones. Uno: «Lo que yo pongo aquí es…». Dos: «Lo que he esperado sin decirlo es…». Tres: «Algo que podríamos hacer entre los dos es…». Cuatro minutos.

(A los diez minutos) Léeme el tercero. ¿Cómo se lo dirías con palabras normales, tomando un café? Dímelo como si yo fuera esa persona.

¿Cómo te sentiste al decirlo en voz alta?`,
    tarea: 'Antes del sábado, pedirle a la persona elegida una cosa concreta que harían entre los dos, con fecha. Se sabe si se hizo porque queda acordado quién hace qué y qué día.',
    avance: 'Pide ayuda sin dar una larga explicación y acepta que se haga de otra manera. Nota a tiempo cuando está diciendo que sí por costumbre.',
    atascado: `Puede que mirar tus relaciones así resulte incómodo. Vamos con una sola.

¿Quién te ha ofrecido ayuda últimamente y le dijiste «gracias, yo puedo»?

(Espera) ¿Qué te ofrecía? ¿Qué sentiste justo antes de decir que no?

Esta semana no vas a pedir nada nuevo. Solo vas a volver donde esa persona y decirle: «¿Te acuerdas de lo que me ofreciste? Ahora sí te lo recibo». Y después, gracias. Sin devolver el favor ese mismo día.`,
  },
  {
    nombre: 'Tu tiempo',
    objetivo: 'La persona ve la diferencia entre lo que dice que importa y lo que aparece en su calendario. Sale con una sola prioridad para cada día de la semana y tres pendientes que delegó, agendó o soltó.',
    abrir: `Hoy trabajamos con algo muy honesto: tu calendario.

Ten a la mano el de la semana pasada, como haya quedado. Con huecos, con cosas movidas, con lo que no se hizo. No lo vamos a calificar.

Lo que quiero es que lo mires como si fuera de otra persona y me cuentes qué le importa a quien vive esa semana.

¿Qué es lo primero que ves?`,
    preguntas: [
      '¿Qué estuvo en tu semana y te alegra que haya estado?',
      '¿Qué pasaste de un día a otro más de dos veces?',
      '¿Cuántas de tus urgencias de la semana pasada siguen siendo urgentes hoy?',
      'Cuando dices «no tengo tiempo», ¿qué estás dando por hecho sobre lo que pasaría si algo se queda sin hacer?',
      '¿Qué evitas mirar cuando tienes la agenda llena?',
    ],
    escuchar: 'Atención a la agenda contada como prueba de valor: «no paré ni para almorzar». Escucha lo que nunca aparece en el calendario aunque lo nombre como importante. Si todo es prioridad, no discutas la lista; pregunta qué haría si mañana solo tuviera tres horas y espera la respuesta.',
    ejercicio: `Vas a sacar todo de la cabeza. Escribe cada pendiente en un renglón, grande o pequeño, del trabajo y de la casa. Tres minutos, sin ordenar.

(A los tres minutos) Ahora pasa por la lista y marca con una letra. T, si de verdad te toca a ti. O, si lo puede hacer otra persona. F, si necesita una fecha y todavía no la tiene. S, si se puede soltar y no pasa nada grave. Dos minutos.

(A los cinco minutos) Mira las O, las F y las S. Elige tres en total y resuélvelas aquí conmigo: a quién se la pasas, qué día va, o la tachas. Dos minutos.

(A los siete minutos) ¿Cuál te costó más tachar o entregar? ¿Qué pensaste en ese momento?

(Escucha) Ahora toma solo las T. Escribe los días de la semana, uno debajo del otro. Al lado de cada día va una sola cosa: la que, si queda hecha, te deja cerrar el día en paz. Tres minutos.

Si en un día quieres poner dos, elige. La otra pasa a otro día o espera.

Para terminar, léeme la semana completa. ¿En qué día está el descanso?`,
    tarea: 'Cada noche, de lunes a viernes, escribir en una hoja la única prioridad del día siguiente y marcar si la de hoy se hizo. Se sabe si se hizo porque el viernes me mandas la foto de la hoja con las cinco marcas, sean sí o no.',
    avance: 'Responde «eso va el jueves» o «eso ya no va» sin angustiarse. Puede decir cuál es la prioridad de hoy sin abrir el calendario.',
    atascado: `Llegaste con la semana encima, y es justo el tema de hoy. Así que usemos esta semana, la que tienes.

Cierra todo por un momento. Dime de memoria tres cosas que te están pesando.

(Anótalas y léelas en voz alta) ¿Cuál de las tres te quitó el sueño o las ganas de comer?

¿Cuál es el paso más pequeño de esa? Algo que dure menos de diez minutos.

Hagámoslo ahora, yo te espero. Escribe el mensaje, pon la fecha, haz la llamada corta. Las otras dos se quedan en el papel hasta mañana.`,
  },
  {
    nombre: 'Tus relaciones',
    objetivo: 'La persona reconoce cómo se comporta cuando se siente en riesgo con alguien y qué papel suele tomar. Sale con una conversación pendiente preparada: qué quiere decir, qué quiere preguntar y cuándo.',
    abrir: `Hoy vamos a hablar de personas. De las que te hacen bien, de las que te cuestan y de alguna con la que tienes algo sin decir.

Te pido una sola cosa: que hablemos de tu parte. De la otra persona solo conocemos lo que tú viste, y ella no está aquí para contarlo.

Si algo de lo que aparezca te da miedo de verdad, me lo dices y cambiamos de rumbo.

¿Qué nombre te vino a la cabeza mientras yo hablaba?`,
    preguntas: [
      '¿Con quién puedes estar en silencio sin sentir incomodidad?',
      '¿A quién te gustaría tener más cerca este año, en la vida o en el trabajo?',
      'Cuando una conversación se pone tensa, ¿qué haces primero: explicas, te callas, complaces o te vas?',
      '¿Qué intención le estás poniendo a la otra persona que nunca le has preguntado?',
      '¿Qué parte de lo que te molesta de alguien reconoces también en ti?',
    ],
    escuchar: 'Fíjate en qué papel se pone al contar la historia: quien salva, quien aguanta, quien tiene la razón. Puede ser distinto en la casa y en el trabajo. Las frases «ya sabe lo que hizo» o «para qué, si no va a cambiar» suelen guardar una pregunta que nunca se hizo. Si oyes miedo, control o golpes, no prepares ninguna conversación: acompaña y orienta a ayuda profesional.',
    ejercicio: `Vamos a preparar esa conversación que vienes dejando para después. Hoy solo la preparamos.

Escribe el nombre y qué pasó, en dos renglones, como lo contaría alguien que solo estaba mirando. Dos minutos.

(A los dos minutos) Ahora completa tres frases. «Lo que me dolió o me molestó fue…». «Lo que yo hice o dejé de hacer fue…». «Lo que quiero cuidar entre nosotros es…». Tres minutos.

(A los cinco minutos) Cámbiate de silla, de verdad, o gira la que tienes. Desde ahí eres la otra persona. Contéstame como contestaría ella: ¿cómo viviste lo que pasó? Dos minutos.

(Escucha sin intervenir) Vuelve a tu silla. ¿Qué oíste que no habías pensado?

Ahora escribe cómo vas a empezar. Tres renglones: qué quieres hablar, qué reconoces de tu parte y una pregunta. Dos minutos.

(A los diez minutos) Dímelo en voz alta, como si yo fuera esa persona. Más corto. Otra vez.

¿Qué parte te dio ganas de saltarte? Esa se queda.`,
    tarea: 'El miércoles, proponerle a esa persona un momento para hablar y tener la conversación antes del domingo, con la pregunta escrita en la mano. Se sabe si se hizo porque puedes contarme qué respondió a tu pregunta, con sus palabras.',
    avance: 'Cuenta la versión de la otra persona con respeto, aunque no esté de acuerdo. Reconoce su parte sin que se le pregunte y sin castigarse.',
    atascado: `Si la conversación no se dio, está bien. Quizá todavía no era el momento, o quizá elegimos una muy grande para empezar.

Dime qué te frenó: ¿no saber qué decir, lo que pueda contestar o lo que pueda pasar después?

(Espera) Gracias. Busquemos una más liviana. ¿A quién le debes unas gracias desde hace tiempo?

Escríbele ahora, dos renglones: qué hizo y qué significó para ti. Léemelo y, si quieres, lo envías aquí mismo.

Con eso ya practicaste lo principal, que es decir algo verdadero y soltar la respuesta.`,
  },
  {
    nombre: 'Tus límites',
    objetivo: 'La persona tiene tres límites escritos con palabras claras y sabe qué va a decir cuando alguien los cruce, incluida ella misma. Entiende qué cuida cada uno.',
    abrir: `Hoy vamos a hablar de lo que cuidas, aun en las semanas difíciles.

Piensa en la puerta de tu casa. La abres muchas veces al día y con gusto. Pero la puedes abrir porque también se puede cerrar.

Un límite funciona parecido. Te permite decir que sí con ganas.

Cuéntame: ¿a qué le dijiste que sí este mes y te arrepentiste antes de colgar?`,
    preguntas: [
      '¿Qué cuidas todos los días sin que nadie te lo recuerde?',
      '¿Qué horario, comida o descanso cedes primero cuando alguien te pide un favor?',
      '¿Con qué persona te cuesta más decir que no?',
      'En el segundo antes de decir «sí, claro», ¿qué imaginas que va a pensar la otra persona? ¿Cuántas veces has comprobado que fuera así?',
      '¿Qué límite rompes tú contigo, y qué te dices para permitirlo?',
    ],
    escuchar: 'Escucha las explicaciones largas: cuando un no necesita muchas razones, puede haber miedo a quedar mal. Nota también el límite que suena a castigo («a partir de ahora, que se las arreglen»), porque quizá venga de un cansancio guardado. Pregunta qué está cuidando con ese límite; si no sabe responder, todavía no está listo.',
    ejercicio: `Vamos a escribir tres cosas que no vas a poner en discusión. Pocas, para que se puedan cumplir.

Haz una lista rápida de lo que se te desordena cuando la semana se complica: el sueño, una comida, un rato con alguien, el silencio de la mañana. Dos minutos.

(A los dos minutos) Marca las tres que, cuando faltan, se nota en cómo tratas a los demás.

Ahora escríbelas de forma que se puedan ver. En vez de «descansar más», algo como «después de las nueve no contesto mensajes». Tres minutos.

(A los cinco minutos) Al lado de cada una completa: «Esto cuida…». Un minuto.

(A los seis minutos) Vamos a practicar. Yo hago de alguien que te pide romper la primera. Tú me contestas en una frase, sin explicación larga. Por ejemplo: «Hoy no puedo, mañana a las diez sí».

(Pídelo con amabilidad) «¿Me ayudas con esto un momento, esta noche?»

(Escucha. Luego insiste una vez) «Es que es rápido, de verdad.»

¿Qué sentiste cuando insistí? ¿Qué te dieron ganas de hacer?

Otra vez, con la misma frase y la voz más tranquila. (Las dos rondas y lo que note la persona toman unos cuatro minutos)`,
    tarea: 'Antes del viernes, decir que no, o «ahora no», a una petición que cruce uno de los tres límites, con alguien con quien sea seguro hacerlo. Se sabe si se hizo porque anotas ese mismo día qué te pidieron y la frase exacta que respondiste.',
    avance: 'Dice que no en una frase y sigue la conversación con la misma calidez. Avisa sus límites antes de que alguien los cruce.',
    atascado: `Si esta semana dijiste que sí a todo, ya tenemos con qué trabajar. Traigamos uno solo de esos síes.

¿Quién te lo pidió? ¿Qué contestó tu boca y qué contestó tu cuerpo?

(Espera) Hay una frase que te da tiempo cuando el no todavía cuesta: «Déjame revisarlo y te contesto mañana».

Dila en voz alta. Otra vez, más despacio.

Esta semana solo vas a usar esa frase, una vez, con quien quieras. No tienes que negar nada. Vas a darte una noche para pensarlo.`,
  },
  {
    nombre: 'Lo que sigue',
    objetivo: 'La persona puede contar qué cambió en ella durante el recorrido, con ejemplos de su vida diaria. Ajusta su Norte y elige qué va a sostener en los próximos noventa días y con quién.',
    abrir: `Llegamos a la última semana de este recorrido. Antes de mirar hacia adelante, quiero que miremos lo que ya caminaste.

(Busca antes su Norte: la frase de la primera semana o, si no la hicieron, la que declaró en la app. Si no hay ninguna, pídele que la diga ahora)

Tengo aquí la frase de tu Norte. Te la voy a leer despacio.

(Lee el Norte de la primera semana, tal como quedó escrito)

¿Qué te pasa al oírla hoy?`,
    preguntas: [
      '¿Qué haces ahora, casi sin pensarlo, que hace diez semanas te costaba?',
      '¿Quién a tu alrededor notó algo distinto, y qué te dijo?',
      '¿Qué parte del recorrido te incomodó y terminó sirviéndote?',
      '¿Cómo te das cuenta hoy de que estás decidiendo con miedo o con afán, y qué haces en ese momento?',
      'De lo que aprendiste, ¿qué te gustaría que le sirviera a alguien más, aunque nunca sepa que vino de ti?',
    ],
    escuchar: 'Mira si cuenta cambios que se pueden ver («ya cenamos sentados») o solo conclusiones generales. Si minimiza lo que hizo, vuelve a sus propias notas y léele una. Puede haber prisa por fijar la siguiente meta o un poco de tristeza por el cierre; dale un momento a cualquiera de las dos antes de planear.',
    ejercicio: `Divide la hoja en tres partes. Escribe arriba de cada una: «Me quedo con», «Dejo aquí», «Comparto».

En «Me quedo con» pon tres cosas de estas semanas que ya son parte de tu vida. Pequeñas y concretas. Tres minutos.

(A los tres minutos) En «Dejo aquí» pon una costumbre o una frase que ya no quieres llevar. Una sola. Un minuto.

(A los cuatro minutos) En «Comparto» pon el nombre de alguien a quien le puedes servir con algo que aprendiste, y cómo. Que sea sencillo: escucharle un rato, enseñarle algo, acompañarle a hacer un trámite. Dos minutos.

(A los seis minutos) Ahora vuelve a tu Norte, esa frase del comienzo. Cámbiale lo que haga falta para que hable de quien eres hoy. Dos minutos.

(A los ocho minutos) Léemelo.

Debajo escribe tres renglones para los próximos noventa días: qué voy a sostener, qué día de la semana lo reviso y quién me va a preguntar cómo voy. Dos minutos.

Léeme los tres. ¿Hay algo ahí que estés poniendo por quedar bien? Si lo hay, táchalo sin problema.`,
    tarea: 'Antes del domingo, contarle el nuevo Norte a la persona que va a preguntarte cómo vas y acordar el día de la primera revisión. Se sabe si se hizo porque la cita queda en los dos calendarios.',
    avance: 'Habla de su proceso con ejemplos de la casa, el cuerpo y el trabajo, y le da a cada uno su lugar. Elige menos cosas para la etapa que viene y sabe qué hacer el día que se desordene.',
    atascado: `A veces, al llegar al final, parece que no cambió nada. Antes de creerle a esa idea, revisemos juntos.

Te voy a leer algo que tú dijiste en las primeras semanas. (Lee una frase de tus notas)

¿Hoy la dirías igual?

(Espera) Si la respuesta es sí, también está bien: ya sabemos qué merece más tiempo, y nadie va tarde.

Para lo que sigue, elige una sola semana de este recorrido que quieras repetir. ¿Cuál te llama? Empezamos por esa, con lo que sabes hoy, y ponemos el día ahora mismo.`,
  },
];

/** La primera hora con alguien nuevo. */
export const PRIMERA_SESION: Momento[] = [
  {
    titulo: 'Bienvenida',
    minutos: 5,
    decir: `Hola, [nombre]. Te doy la bienvenida. ¿Cómo te gusta que te llame?

Yo soy [tu nombre] y te voy a acompañar en este proceso.

Sé que una primera conversación puede dar un poco de nervios. No hay que venir con algo preparado ni saber explicarlo bien. Podemos empezar por cualquier parte.

Acomódate. Si quieres agua, ve por ella, yo espero.

(Pausa)

Estos primeros minutos te cuento cómo funciona esto. Después casi todo el tiempo es tuyo. Terminamos a las [hora].

¿Desde dónde te conectas hoy? ¿Puedes hablar con tranquilidad ahí?

(Si no tiene privacidad: «¿Hay otro lugar cerca, o prefieres que busquemos otra hora? Quiero que puedas hablar sin cuidarte de nadie.»)`,
    nota: 'Desde ese momento usa el nombre que la persona elija. Si la sesión es presencial, cambia la pregunta de la conexión por: «¿Te sientes a gusto en este lugar?»',
  },
  {
    titulo: 'Cómo funciona este espacio',
    minutos: 8,
    decir: `Te cuento qué puedes esperar de mí. Te voy a hacer preguntas, a veces incómodas, siempre con respeto. Voy a escuchar cómo lo estás pensando y te lo voy a mostrar, para que lo veas tú. Y al final de cada sesión vas a salir con un acuerdo pequeño.

Hay cosas que esta mentoría no hace. No reemplaza a un médico, a un psicólogo, a un abogado ni a un asesor financiero. Si aparece algo que necesita a una de esas personas, te lo voy a decir con claridad. Tampoco te voy a prometer un resultado. Y las decisiones de tu vida las tomas tú.

Ahora, la confidencialidad. Lo que me cuentas se queda aquí. Tomo notas para no perder el hilo, y las ve únicamente el equipo que acompaña tu proceso. Hay una excepción, y quiero que la sepas desde hoy: si siento que tu vida o la de alguien está en riesgo, voy a buscar ayuda, y siempre que pueda te lo diré antes.

Para ese caso, ¿a qué persona de confianza podría llamar? Me la dices ahora o me la escribes después.

¿Tienes alguna pregunta sobre eso?

(Espera de verdad)

Lo último. Me gustaría grabar para escucharte sin estar escribiendo todo el tiempo. Una herramienta de inteligencia artificial pasa el audio a texto y me ayuda a ordenar las notas. Puedes decir que no, y la sesión es exactamente igual. También puedes pedirme que apague en cualquier momento. ¿Me das permiso?

(Si dice que sí: «Gracias. Empiezo a grabar ahora.»)

(Si dice que no o duda: «Perfecto, no grabamos. Voy a tomar algunas notas a mano.»)

Y puedes decirme «de eso no quiero hablar» cuando quieras. No tienes que explicarlo.`,
    nota: 'No enciendas la grabación antes del sí. Una duda cuenta como no. Confirma antes quién puede ver las notas en tu equipo y qué herramienta usan, para que lo que dices sea exacto. Dilo como conversación, sin tono de contrato.',
  },
  {
    titulo: 'Qué te trajo',
    minutos: 14,
    decir: `Ahora sí, te escucho. ¿Qué pasó para que buscaras esto justo ahora, y no hace un año?

(Deja que hable sin interrumpir. Tres o cuatro minutos, si los necesita)

(Si responde corto: «¿Hubo un día en que dijiste “hasta aquí” o “tengo que hacer algo”? ¿Cómo fue ese día?»)

(Si responde con su hoja de vida: «Gracias, eso me ubica. ¿Y cómo está la persona detrás de todo eso?»)

Te voy a repetir lo que entendí, y me corriges. (Resume en dos frases, con sus palabras) ¿Es así? ¿Qué me faltó?

¿Qué has intentado hasta hoy para que esto cambie?

¿Qué sirvió, aunque fuera un poco?

¿Quién más sabe que estás pasando por esto?

(Si dice «nadie»: «Entonces te agradezco más que me lo cuentes a mí. ¿Cómo se siente haberlo dicho?»)

Si pudiéramos conversar de una sola cosa durante los próximos meses, ¿cuál sería?`,
    nota: 'Es la parte más larga porque aquí se gana la confianza. No aconsejes, no cuentes tu historia y no le digas en qué perfil la ves. Anota textual la respuesta a «¿por qué ahora?»: volverás a ella durante todo el proceso.',
  },
  {
    titulo: 'Un día normal',
    minutos: 10,
    decir: `Quiero conocer tu vida por dentro. Llévame a un día normal, el martes pasado, por ejemplo. Desde que abriste los ojos.

¿Qué fue lo primero que hiciste? ¿Y lo primero que pensaste?

(Acompaña el recorrido: «¿Y luego?» «¿Con quién?» «¿Comiste ahí mismo o te sentaste?»)

¿En qué momento de ese día estuviste mejor?

¿En qué momento querías que se acabara?

(Si responde «todo normal»: «¿Qué parte de ese día le quitarías si pudieras? ¿Y cuál repetirías?»)

¿Cómo terminó? ¿A qué hora te dormiste, y con qué en la cabeza?

¿Qué hay en tu vida que te hace bien y que has ido dejando para después?

Gracias. Ya te veo un poco más.`,
    nota: 'Un día concreto cuenta más que una opinión general. Fíjate en quién aparece y quién no, sin preguntar por pareja o hijos si no los menciona. Si cuenta sueño muy alterado, síntomas físicos o consumo que le preocupa, recomienda consultar con un profesional de salud.',
  },
  {
    titulo: 'Mirar cómo lo está pensando',
    minutos: 11,
    decir: `Te voy a mostrar una forma de mirar que vamos a usar mucho. La probamos con algo chiquito.

Piensa en un momento de esta semana que te haya molestado. Uno pequeño: un mensaje sin respuesta, un comentario, una demora.

¿Qué pasó? Cuéntamelo como si lo hubiera visto alguien desde afuera.

¿Y qué pensaste que significaba?

(Si responde corto: «¿Qué te dijiste de la otra persona? ¿Y de ti?»)

¿Cómo venías ese día, antes de que pasara?

(Pausa)

¿Qué otra explicación cabe, aunque no te guste mucho?

(Escucha) Fíjate en lo que acabas de hacer. Separaste lo que pasó de lo que te contaste, viste desde qué estado lo miraste y abriste otra posibilidad. Eso es notar cómo piensas mientras piensas. Con la práctica, va llegando más temprano: primero al otro día, después en la misma tarde, y a veces justo antes de contestar.

¿En qué parte de tu vida te serviría más poder hacer esto?

Por eso en Polaris decimos: persigue el estado, no el resultado. Primero miramos desde dónde estás decidiendo.`,
    nota: 'Elige con la persona algo de verdad pequeño. Si trae una herida grande, dile: «Eso merece más tiempo y se lo vamos a dar. Hoy tomemos algo más liviano para aprender la forma». Si siente que le discutes la razón, aclara que su molestia es válida.',
  },
  {
    titulo: 'Primer acuerdo',
    minutos: 7,
    decir: `Cerremos con algo sencillo para estos días. Todavía no vamos a cambiar nada. Vamos a observar.

Una vez al día, a la misma hora, contesta tres preguntas en una libreta: ¿qué pasó hoy que me movió por dentro? ¿Qué me conté? ¿Cómo estaba yo?

Tres renglones, dos minutos. ¿Te parece posible?

(Si dice «seguro que sí»: «¿Y un día complicado, también? ¿Lo dejamos en tres días a la semana?»)

(Si duda: «Empecemos con uno. ¿Qué día?»)

¿A qué hora te queda mejor? ¿Dónde va a estar la libreta?

Si se te pasa un día, sigues al otro. Quiero ver lo que haya, no una libreta perfecta.

Repasemos cómo seguimos. Nos vemos cada [frecuencia], a las [hora]. Si no puedes llegar, me avisas por [canal]. Entre sesiones me puedes escribir ahí, y te contesto en [plazo real].

¿Qué necesitas de mí para que esto te funcione? ¿Hay algo que te haya cansado de otros procesos y que no quieras repetir?`,
    nota: 'Si ya hace el check-in diario en la app, ese es el acuerdo y la libreta sobra: uno de los dos, no ambos. Ofrece solo un tiempo de respuesta que puedas sostener. Aclara que el chat no es para emergencias y que, si hay peligro, se llama a la línea de su país. Anota la última respuesta en la ficha, bien visible: es su instrucción para ti.',
  },
  {
    titulo: 'Cierre',
    minutos: 5,
    decir: `Nos quedan unos minutos. ¿Cómo te vas, comparado con cómo llegaste?

(Si responde «bien»: «¿Qué fue lo que más te sirvió? ¿Y qué te sobró?»)

¿Quedó algo que querías decir y no encontró su momento?

(Espera diez segundos. A veces sale lo más importante)

(Si sale algo grande: «Gracias por confiármelo. Lo anoto para empezar por ahí la próxima vez. ¿Puedes estar bien con eso hasta entonces?»)

Esto es lo que oí hoy de ti: (una frase textual suya). Con eso empezamos.

No te pido que salgas de aquí con todo claro. Te pido curiosidad por lo que vas a ir notando.

Más tarde te escribo con el acuerdo y la fecha. Nuestra próxima cita es el [día] a las [hora].

Gracias por abrir esta puerta. Que tengas un buen día.`,
    nota: 'Si contesta que no puede estar bien hasta la próxima, no cierres: pregunta qué necesita y con quién cuenta hoy. Si hay riesgo de que se haga daño, acompaña y busquen en ese momento ayuda profesional o la línea de emergencias. Apaga la grabación y dilo en voz alta.',
  },
];

/** Un guion por perfil, en el orden de PERFILES. */
export const GUIONES: { nombre: string; guion: Momento[] }[] = [
  {
    nombre: 'Quien ya llegó',
    guion: [
      {
        titulo: 'Llegar',
        minutos: 5,
        decir: `Qué bueno verte. Antes de que me cuentes cómo va todo, quedémonos un momento sin contar nada.

Deja el teléfono boca abajo, lejos de la mano. Apoya bien la espalda. Suelta el aire sin prisa… otra vez… y deja que el cuerpo se dé cuenta de que ya llegó.

(Diez segundos de silencio)

Esta hora no tiene que rendir. No hay nada que presentar ni nada que demostrar aquí.

Dime, sin pensarlo mucho: ¿cómo llegas hoy? En dos o tres palabras.

(Si responde «bien»: «Te creo. ¿Y debajo de ese bien, qué más hay?»)

(Si empieza a contar resultados: «Eso lo oigo en un momento. Primero dime cómo está quien hizo todo eso.»)`,
        nota: 'Esta persona suele entrar dando un informe. Recíbelo con respeto, pero no lo celebres de entrada: si lo primero que aplaudes es el logro, la hora se vuelve otra rendición de cuentas.',
      },
      {
        titulo: 'Revisar lo acordado',
        minutos: 8,
        decir: `La vez pasada quedamos en algo. Dímelo tú con tus palabras: ¿qué fue lo que acordaste?

(Deja que lo diga completo)

¿Y qué pasó con eso?

(Si lo hizo: «¿En qué momento lo disfrutaste, y en qué momento lo volviste una tarea por cumplir?»)

(Si no lo hizo: «Está bien. Quiero entender el instante exacto. ¿Qué estabas haciendo cuando decidiste que hoy no?»)

(Si responde corto: «Llévame a ese día. ¿Qué hora era? ¿Dónde estabas?»)

Te hago una pregunta más. Si alguien te hubiera estado mirando ese rato, ¿qué te habría visto en la cara?

Gracias. Me quedo con eso y seguimos.`,
        nota: 'Cumplir le resulta fácil; estar presente mientras cumple, no tanto. Pregunta por la experiencia y no por el porcentaje. Si trae el acuerdo «hecho y superado», no subas la exigencia.',
      },
      {
        titulo: 'El tema de hoy',
        minutos: 12,
        decir: `Hoy quiero hablar del disfrute. Suena sencillo, y para mucha gente capaz es lo más difícil de la semana.

Piensa en algo bueno que haya pasado este mes. Algo que hace unos años habrías contado con emoción. ¿Qué fue?

(Escucha)

¿Cuánto tiempo pasó entre que ocurrió y que ya estabas pensando en lo siguiente?

(Si responde corto: «¿Fueron días, horas, minutos? Ponle un número.»)

Te cuento lo que veo a menudo. Uno pasa años entrenando la mirada para encontrar lo que falta. Esa mirada sirve: con ella se corrige, se mejora, se construye. Y luego uno llega a la casa con la misma mirada. Se sienta a comer y ve lo que falta. Sale a caminar y piensa en lo que falta.

El disfrute necesita otra mirada, una que se quede en lo que ya está. Y esa casi nadie la practica, porque parece una pérdida de tiempo.

¿Dónde te pasa eso a ti? Dame un momento de esta semana.

(Escucha)

¿Qué te dices cuando paras? Quiero oír la frase tal como suena en tu cabeza.

(Si dice «no sé»: «Imagina que es martes, tres de la tarde, y cierras todo para sentarte a oír música. ¿Qué voz aparece primero?»)

¿Y quién hablaba así cerca de ti, antes de que tú empezaras a decírtelo?

(Silencio. Deja que llegue)

No tenemos que resolverlo ya. Con haberla oído es suficiente para seguir.`,
        nota: 'Habla de igual a igual y pregunta antes de ofrecer una lectura. Si intenta convertir el disfrute en método («¿cuántas veces por semana?»), sonríe y vuelve al momento concreto. No supongas pareja ni hijos: «tu casa» alcanza.',
      },
      {
        titulo: 'Mirar cómo lo está pensando',
        minutos: 12,
        decir: `Tomemos ese momento de la semana y vamos a mirarlo en cámara lenta. Yo escribo, tú dictas.

Primero, el hecho. Lo que habría grabado una cámara, sin opinión. ¿Qué pasó?

(Si mezcla juicio: «“Perdí la tarde” ya es una conclusión. ¿Qué grabó la cámara?»)

Segundo. ¿Qué te contaste sobre ese hecho? Empieza así: «Me conté que…».

(Si responde corto: «¿Y si eso fuera cierto, qué diría de ti?»)

Tercero. Cuando te lo contaste, ¿cómo estabas? ¿Con cansancio, con culpa, con aburrimiento, con prisa? ¿En qué parte del cuerpo se notaba?

(Pausa) Ahora escucha lo que me dictaste. (Lee las tres respuestas, despacio)

¿Qué notas?

(Deja al menos diez segundos)

Cuarto. Mismo hecho, otra lectura. ¿Qué más podría estar pasando ahí, que también sea razonable?

(Si no encuentra: «Si te lo contara alguien que quieres mucho, ¿qué verías tú que esa persona no está viendo?»)

Y una pregunta que me interesa de verdad: ¿desde cuándo es una regla que el descanso hay que ganárselo? ¿Tú la elegiste, o venía incluida?

No tienes que cambiar de opinión hoy. Quiero que sepas reconocer esa regla cuando aparezca, porque va a aparecer.`,
        nota: 'Es alguien que analiza muy bien, y puede explicar su patrón con brillantez sin sentir nada. Cuando la explicación se alargue, vuelve al cuerpo: «¿Y al decirlo, qué se mueve?». Lee sus palabras exactas, no tu resumen.',
      },
      {
        titulo: 'El ejercicio',
        minutos: 12,
        decir: `Vamos a practicar aquí mismo. Es un ejercicio de quedarse.

Elige un momento bueno de las últimas semanas. Uno pequeño. Un café, una conversación, la luz de una ventana, un rato con alguien. Que no tenga nada que ver con haber logrado algo.

(Si solo encuentra logros: «Busca más abajo. Algo que no pondrías en ninguna lista.»)

Bien. Cierra los ojos si quieres. Yo te voy preguntando y tú respondes despacio, en presente, como si estuvieras ahí.

¿Dónde estás? … ¿Qué ves primero? … ¿Qué se oye? … ¿Qué temperatura hay? … ¿Quién está, o quién no está? … ¿Qué hacen tus manos?

(Pausa) Quédate ahí un minuto. Si la cabeza se va a un pendiente, fíjate que se fue y vuelve a las manos.

(Un minuto de silencio)

¿En qué segundo quisiste irte? ¿Hacia dónde se fue la cabeza?

Volvamos otra vez, un minuto más. Ahora busca un detalle que en su momento no viste.

(Un minuto de silencio)

Abre los ojos. ¿Qué detalle apareció?

Toma papel y escribe una línea: «Me di cuenta de que lo estaba disfrutando cuando…». Complétala.

¿Me la lees?

(Después de oírla) Gracias. Ese rato ya había pasado, y hoy volviste a verlo con calma.`,
        nota: 'Sostén el silencio completo; para esta persona un minuto quieto es largo, y ahí está el trabajo. Si cerrar los ojos incomoda, que mire un punto fijo. Si aparece un duelo o una tristeza grande, deja el ejercicio y acompaña.',
      },
      {
        titulo: 'Un acuerdo',
        minutos: 7,
        decir: `De todo lo que hablamos, ¿qué te gustaría cuidar estos días?

(Escucha primero. Si no propone nada) Te propongo algo: un rato de dos horas, sin pantalla y sin que produzca nada. Ni un audio que te enseñe, ni ejercicio que se mida. ¿Cómo te suena?

(Si dice «fácil»: «Entonces dime qué día.» Si dice «imposible»: «¿Qué tamaño sí es posible? ¿Una hora? ¿Media?»)

Pongámoslo en la agenda ahora. ¿Qué día? ¿A qué hora empieza?

¿Qué va a aparecer para sacarte de ahí? Tú ya te conoces. ¿Qué excusa te vas a dar?

¿Y qué te vas a contestar cuando aparezca?

Al terminar, escribe tres renglones: qué sentiste al principio, qué sentiste a la mitad y qué pensaste que «deberías» estar haciendo. Nada más. No lo califiques.

Repíteme el acuerdo completo, con día y hora.`,
        nota: 'Le va a querer sumar algo: un libro, una meta, una medición. Quita, no agregues. Anota la excusa con sus palabras exactas; será la primera pregunta de la próxima sesión.',
      },
      {
        titulo: 'Cierre',
        minutos: 4,
        decir: `Antes de irnos, ¿qué te llevas de esta hora? Una frase, la que salga.

(Si resume la sesión entera: «Eso está muy bien contado. ¿Y qué te tocó de todo eso?»)

Yo me llevo esto que dijiste: (lee una frase suya, tal cual).

Lo que construiste sigue ahí mañana. Y también siguen ahí la ventana, el café, los ratos pequeños como el que recordaste hoy. Te están esperando sin pedirte ningún resultado.

Persigue el estado, no el resultado.

Nos vemos el (día) a las (hora). Tómate cinco minutos antes de abrir el teléfono.`,
        nota: 'La frase que le devuelves debe ser del momento en que se le notó algo distinto, no la más inteligente. Despídete sin felicitar el desempeño de la sesión.',
      },
    ],
  },
  {
    nombre: 'Quien carga con todo',
    guion: [
      {
        titulo: 'Llegar',
        minutos: 5,
        decir: `Hola. Veo que vienes de otra cosa. ¿De dónde sales en este momento?

(Escucha una frase, no el problema completo)

Bien. Vamos a dejarlo en la puerta. Toma un papel y vacía ahí lo que traes pendiente para hoy. En desorden, sin explicármelo. Te doy un minuto.

(Un minuto)

Dobla el papel y ponlo a un lado. No se va a perder. Cuando terminemos lo recoges.

Ahora baja los hombros. Un poco más. Eso.

¿Hay algo que se pueda dañar de verdad en esta hora si no contestas?

(Si dice que sí: «¿Quién más lo puede atender? Escríbele ahora, en una línea, y volvemos.»)

(Si dice que no: «Entonces esta hora es tuya. Teléfono en silencio, y lejos.»)`,
        nota: 'Llega con la cabeza en tres lugares. El papel ayuda más que pedirle que se relaje. Si hay una urgencia real, dale dos minutos para resolverla y sigue; pelear por su atención le suma otra carga.',
      },
      {
        titulo: 'Revisar lo acordado',
        minutos: 8,
        decir: `Vamos directo. La semana pasada ibas a soltar algo. ¿Qué era y a quién se lo ibas a pasar?

¿Se lo pasaste?

(Si sí: «¿Y después lo dejaste quieto, o te asomaste a revisar?»)

(Si se asomó: «¿Cuántas veces? ¿Qué esperabas encontrar?»)

(Si no: «¿Lo pensaste y no alcanzaste, o empezaste a decirlo y lo recogiste de vuelta?»)

(Si responde corto: «Dime la frase con la que se lo dijiste. Tal cual.»)

Ahora dime algo que haya salido adelante esta semana sin ti. Aunque sea pequeño. Aunque haya quedado distinto a como lo harías tú.

(Espera. Suele tardar)

¿Qué sentiste cuando te enteraste? ¿Alivio, molestia, un vacío raro?

Lo que sea está bien. Es parte de lo que vamos a mirar.`,
        nota: 'No uses el acuerdo sin cumplir como regaño: ya se regaña bastante. Si no hizo nada, reduce el tamaño y quédate con ese mismo acuerdo en vez de abrir otro. La respuesta sobre qué sintió vale más que el sí o el no.',
      },
      {
        titulo: 'El tema de hoy',
        minutos: 12,
        decir: `Hoy vamos a mirar una sola carga. No todas. Una.

De lo que hiciste ayer, ¿qué te cansó más de lo que debía?

(Escucha)

¿Cómo llegó eso a tus manos? ¿Te lo dieron, lo tomaste, o nunca se habló y se fue quedando contigo?

(Si responde corto: «¿Recuerdas la primera vez que lo hiciste? ¿Quién lo hacía antes?»)

Te digo cómo suele pasar. Un día alguien se equivoca. Tú lo arreglas, porque es más rápido. Al otro día te preguntan antes de hacerlo, y contestas, porque es más rápido. Y unos meses después nadie mueve un dedo sin escribirte, y tú piensas: aquí nadie se hace cargo.

Cada «déjame, yo lo hago» ayudó ese día. Y también enseñó algo.

¿Qué le has enseñado a tu gente que haces tú, sin haberlo dicho nunca?

(Pausa)

¿Y qué pasaría si se queda sin hacer una semana? Cuéntame la película completa, hasta el final.

(Cuando termine) ¿Y después de eso?

(Si aparece una consecuencia grave: «Esa parte la cuidamos: necesita un respaldo claro antes de soltarla.»)

(Si el final es menor de lo que esperaba: «¿Cómo te suena ahora que lo dices en voz alta?»)

Última: ¿qué recibes tú cuando te necesitan para todo? Contéstala sin afán. Algo bueno te da, o ya lo habrías dejado.`,
        nota: 'Frases cortas y nada de teoría. La última pregunta es delicada: hazla con curiosidad, para que no suene a acusación. Hay cargas reales que no se pueden soltar hoy, como cuidar a un familiar o un equipo muy pequeño; reconócelas en voz alta.',
      },
      {
        titulo: 'Mirar cómo lo está pensando',
        minutos: 12,
        decir: `Quédate con esa misma carga. Divide la hoja en cuatro.

En el primer cuadro escribe el hecho. Una línea. Por ejemplo: «El informe llegó con dos errores». Sin adjetivos.

(Si escribe «lo hicieron mal»: «¿Qué fue lo que viste, exactamente?»)

En el segundo, lo que te contaste. Algo como: «Me conté que si no lo reviso yo, se cae». ¿Cuál fue tu frase?

En el tercero, cómo estabas. ¿A qué hora fue? ¿Habías comido? ¿Cuántas cosas habías resuelto ya ese día?

(Si responde corto: «De cero a diez, ¿qué tan lleno estaba tu día en ese momento?»)

Mira el segundo y el tercero juntos. ¿Habrías pensado lo mismo un sábado por la mañana, después de dormir bien?

(Pausa larga)

En el cuarto cuadro, otra lectura. Tal vez nadie explicó qué era hacerlo bien. Tal vez esa persona estaba esperando que lo corrigieras tú, como siempre. Tal vez fue algo pequeño que ese día se vio enorme. ¿Cuál te parece posible?

(Solo si dijo «nadie»: «Oí que dijiste “nadie”. ¿De verdad es nadie? Nómbrame una persona que sí.» Si dijo «siempre» o «todo»: «¿Cuándo fue la última vez que no pasó así?»)

¿Qué cambia si el problema es una explicación que falta, y no una persona que falla?`,
        nota: 'Pesca los absolutos: «nadie», «siempre», «todo yo». Repítelos sin ironía. Si la otra lectura no le cuadra, no la vendas; a veces la persona encargada de verdad no puede con la tarea, y eso también se conversa.',
      },
      {
        titulo: 'El ejercicio',
        minutos: 12,
        decir: `Vamos a soltar una cosa aquí, en vivo, para que salgas con la conversación ya ensayada.

Escribe cinco cosas que hiciste esta semana y que se van a repetir la próxima. Rápido, sin ordenar. Dos minutos.

(A los dos minutos) Al lado de cada una pon una letra. Una M si de verdad solo la puedes hacer tú. Una E si alguien la haría con una buena explicación. Una N si nadie notaría que dejó de hacerse.

(Si pone M en todas: «Imagina que este mes te toca estar lejos y sin señal. Vuelve a poner las letras.»)

Elige una con E. La más fácil, no la más importante.

Ahora completa conmigo cuatro renglones:

«Desde el (día), esto queda en manos de…»

«Está bien hecho cuando…»

«Puedes decidir sin preguntarme sobre…»

«Me avisas solamente si…»

(Dale tres minutos)

Léemelo como si yo fuera esa persona. Yo te escucho.

(Haz de esa persona. Después pregunta: «¿Y si me sale mal?». Deja que conteste)

¿Cómo sonaste? ¿Sonó a encargo o a examen?

Otra vez, más corto y con el tono con que se lo dirías a alguien en quien confías.`,
        nota: 'El renglón «está bien hecho cuando…» es donde se traba. Insiste ahí: si no puede describirlo, la otra persona tampoco puede adivinarlo. En el ensayo, haz un papel sencillo, sin exagerar ni ponérselo difícil.',
      },
      {
        titulo: 'Un acuerdo',
        minutos: 7,
        decir: `Un acuerdo y uno solo. Ya lo tienes escrito: es ese mensaje.

¿Qué día lo vas a decir? ¿A qué hora? ¿En persona, por llamada, por escrito?

Después de decirlo, envíale los cuatro renglones, para que los dos tengan lo mismo.

Y ahora la parte difícil: ¿qué día vas a mirar cómo va? Un solo día. Antes de ese día no preguntas.

(Si dice «al día siguiente»: «¿Eso le da tiempo de hacerlo a su manera?»)

Van a llegar las ganas de recogerlo. Cuando lleguen, ¿qué vas a hacer con las manos? Lo digo en serio. ¿Vas a salir a caminar, a servirte agua, a escribirlo en un papel?

Perfecto. Repíteme: a quién, qué, qué día se lo dices y qué día lo miras.

(Si agrega otra tarea: «Guárdala. Esa es para otro día. Hoy sales de aquí con menos, no con más.»)`,
        nota: 'Tu trabajo aquí es impedir que se lleve tres tareas. Si pide más, es la misma costumbre hablando. Anota el nombre del encargo y la fecha de revisión; no hace falta escribir el nombre de la otra persona en la ficha.',
      },
      {
        titulo: 'Cierre',
        minutos: 4,
        decir: `Recoge el papel del comienzo, el que doblaste. Ábrelo.

Míralo de nuevo. ¿Hay algo ahí que ya no te toque a ti? Táchalo.

(Espera)

¿Cómo están los hombros?

Has sostenido mucho, y se nota. También se nota lo que te ha costado. Hoy practicaste dejar una parte en otras manos, y eso también es cuidar.

Persigue el estado, no el resultado.

Nos vemos el (día) a las (hora). Y hoy, ¿a qué hora cierras?

(Deja que diga una hora) Bien. A esa hora.`,
        nota: 'La hora de cierre es una pregunta, no un segundo compromiso: no la revises como tarea. Termina puntual; respetar el final le muestra que una hora puede acabarse sin que quede todo resuelto.',
      },
    ],
  },
  {
    nombre: 'Quien se está levantando',
    guion: [
      {
        titulo: 'Llegar',
        minutos: 5,
        decir: `Hola. Me alegra que estés aquí.

Vamos despacio hoy. No hay nada que tengas que resolver en esta hora.

Si te sirve, apoya las manos sobre las piernas y siente el peso de la silla debajo de ti. La silla te sostiene sin que hagas nada.

(Pausa de diez segundos)

¿Cómo has dormido estos días?

¿Y hoy comiste?

(Si responde corto: «Con eso me basta por ahora. ¿Qué ha sido lo más pesado de hoy, y qué ha sido lo menos pesado?»)

Si en algún momento quieres parar, me dices «paremos» y paramos. No tienes que darme una razón.

¿Hay algo que hoy prefieras no tocar?`,
        nota: 'Dormir y comer dicen más que «¿cómo vas?». Si notas desesperanza profunda o frases como «ya no le veo sentido», pregunta con calma y directamente si ha pensado en hacerse daño o en quitarse la vida. Si dice que sí o duda, deja el guion, no cortes la llamada, busca en ese momento ayuda profesional o la línea de emergencias de su país y avisa al equipo.',
      },
      {
        titulo: 'Revisar lo acordado',
        minutos: 8,
        decir: `La vez pasada escogimos algo pequeño. ¿Te acuerdas qué era?

¿Qué parte sí se pudo?

(Si se pudo algo: «¿Qué hiciste tú para que pasara?»)

(Si dice «nada»: «Gracias por decírmelo de frente. ¿Cómo fue esa semana, entonces? Quiero saber qué había encima.»)

(Si responde con vergüenza: «No me quedaste mal. Era una prueba, y ya nos enseñó algo.»)

Cuéntame un día de esta semana en que fue difícil levantarse y aun así hiciste lo que tocaba. ¿Qué día fue? ¿Qué hiciste primero?

(Escucha hasta el final)

Quiero que oigas lo que acabas de contar: (repite los hechos, sin adornarlos).

Eso lo hiciste con poca fuerza, y tiene valor.`,
        nota: 'Reconoce con hechos, no con elogios. «Eres increíble» le suena a lástima; «llamaste el martes aunque no querías» le devuelve algo verdadero. Si el acuerdo quedó grande dos veces, el problema es el tamaño.',
      },
      {
        titulo: 'El tema de hoy',
        minutos: 12,
        decir: `Hoy me gustaría que habláramos de la confianza en tu propio criterio. Esa parte que dice «ya no sé si puedo fiarme de lo que decido».

¿Te suena? ¿Cuándo la oyes más?

(Escucha)

¿Hay alguna decisión pequeña que antes tomabas sin pensar y que ahora le consultas a todo el mundo?

(Si responde corto: «Puede ser qué comprar, a quién contestarle, a qué hora salir.»)

Cuando algo sale muy mal, solemos revisar toda la historia con esa luz. De pronto cada decisión vieja parece una señal que no vimos. Pero en ese momento decidiste con lo que sabías ese día, no con lo que sabes hoy.

¿Qué sabías en ese entonces? ¿Y qué no tenías cómo saber?

(Deja tiempo)

No quiero quitarle importancia a lo que pasó. Hubo consecuencias y las estás viviendo. También quiero que quepa lo demás.

¿Con quién has hablado de esto tal como es, sin maquillarlo?

(Si nadie: «¿A quién te gustaría poder contárselo? ¿Qué te imaginas que haría si lo supiera?»)

¿Qué has decidido bien en estos meses? Puede ser algo que no se ve. A quién dejaste de escuchar. Qué pediste. Qué cuidaste.

(Espera, aunque tarde)

Ese criterio también es tuyo, y está funcionando ahora.`,
        nota: 'No pidas cifras ni detalles de lo que perdió; si los cuenta, recíbelos sin reaccionar. Si pide consejo sobre deudas o asuntos legales: «Eso merece alguien que sepa del tema; te ayudo a ordenar las preguntas». Nunca sugieras endeudarse ni invertir para salir.',
      },
      {
        titulo: 'Mirar cómo lo está pensando',
        minutos: 12,
        decir: `Hay frases que uno se repite tantas veces que ya ni las oye. ¿Cuál te repites tú sobre lo que pasó?

Dímela tal como suena, aunque sea dura.

(Escríbela y léesela en voz baja)

Vamos a mirarla juntos, con cuidado. Primero: ¿qué fue lo que pasó? Solo los hechos, como una lista de mercado.

(Si se culpa: «Eso lo ponemos en el otro lado de la hoja. Aquí va lo que ocurrió.»)

Ahora, ¿qué parte de tu frase no está en esa lista? ¿Qué le agregaste tú después?

(Pausa)

¿A qué hora del día aparece más fuerte? ¿De noche, al despertar, cuando suena el teléfono?

¿Y cómo está el cuerpo a esa hora?

(Si responde corto: «¿Con hambre, con frío, con el pecho apretado?»)

Entonces, a esa hora y con ese cuerpo, la frase suena a verdad completa. ¿Suena igual ahora mismo, aquí sentados?

(Escucha)

Busquemos otra manera de decirla. Que sea verdad y que se pueda vivir con ella. No hace falta que sea bonita. Algo como «tomé una decisión que salió mal, y sigo aquí ocupándome». ¿Cómo la dirías tú?

(Cuando la diga) Otra vez, más despacio.

Mañana, cuando llegue la primera, no tienes que discutir con ella. Mira la hora. Mira si has comido. Y luego lee la segunda.`,
        nota: 'No apresures la frase nueva: si la persona no la cree, será otra exigencia. Si llora, baja el ritmo y quédate en silencio. Si la frase habla de no querer vivir o de ser una carga para otros, deja el guion y pregunta directamente si ha pensado en quitarse la vida. Hubo decisiones propias y también cosas ajenas; no le quites toda la responsabilidad ni se la pongas toda encima.',
      },
      {
        titulo: 'El ejercicio',
        minutos: 12,
        decir: `Vamos a ordenar lo que da vueltas en la cabeza. Hoja y lápiz, sin afán.

Escribe todo lo que te preocupa ahora. Una línea para cada cosa. Tres minutos. Si te falta el aire o se hace mucho, paras y me miras.

(A los tres minutos) Suelta el lápiz un momento. Mira por la ventana, o mira algo lejos.

(Quince segundos)

Ahora vuelve a la hoja. A cada línea ponle una de estas tres palabras: «hoy», «después» o «ajeno».

«Hoy» es lo que se puede mover un poco esta semana. «Después» es importante, pero todavía no le toca. «Ajeno» es lo que depende de otra persona o del tiempo.

(Si pone «hoy» en casi todo: «Si solo tuvieras fuerzas para tres, ¿cuáles se quedan?»)

Lee en voz alta las de «ajeno». Después de cada una di: «Esto no lo decido yo».

(Escucha)

Dobla la hoja para que solo se vean las de «hoy». ¿Qué se siente ver esa cantidad?

Escoge una. La que te daría más descanso al hacerla, aunque no sea la más urgente.

¿Cuál es el primer movimiento? Uno que quepa en quince minutos.

(Si propone algo grande: «Eso son varios. ¿Qué harías en los primeros quince minutos?»)

Escríbelo debajo y enciérralo en un círculo. Lo demás ya está en el papel, no hace falta que lo cargues en la cabeza.`,
        nota: 'Si escribir la lista la agita, hazla tú mientras la persona habla. Si alguna línea tiene un plazo real, como una citación o un vencimiento, ayúdale a ver a quién preguntarle esta semana; no la mandes a «después» por calmarla.',
      },
      {
        titulo: 'Un acuerdo',
        minutos: 7,
        decir: `Ese paso de quince minutos puede ser nuestro acuerdo. ¿Te parece, o hoy es mejor algo todavía más pequeño?

(Si duda: «Entonces lo achicamos. ¿Cómo se vería en cinco minutos?»)

¿En qué momento del día sueles tener un poco más de fuerza? Pongámoslo ahí.

¿Qué día?

¿Quién podría saber que lo vas a hacer? Alguien con quien no tengas que fingir. No para que te vigile, sino para que no lo lleves en silencio.

(Si no hay nadie: «Me puedes escribir a mí ese día. Una palabra basta: “hecho” o “hoy no”.»)

Y si ese día amanece muy pesado, ¿cuál es la versión mínima? Dímela.

Cualquiera de las dos sirve. Las dos cuentan como cumplir.

Repítemelo con tus palabras, sin adornos.`,
        nota: 'Ofrece que te escriba solo si de verdad vas a leerlo ese día. Evita fechas que choquen con un cobro o una diligencia difícil. No menciones programas, pagos ni cambios de plan en esta sesión.',
      },
      {
        titulo: 'Cierre',
        minutos: 4,
        decir: `Vamos a parar aquí. ¿Cómo está el cuerpo, comparado con cuando llegaste?

(Si está igual: «Gracias por decirlo así. No tenía que cambiar en una hora.»)

(Si está peor: «Entonces quedémonos un par de minutos más. ¿Con quién vas a estar al salir de aquí?»)

¿Qué frase de hoy quieres guardar?

Yo guardo esta: (lee algo que haya dicho sobre lo que sostuvo).

Lo que viene lo vamos a mirar por partes, y no tienes que verlo completo para dar el paso de esta semana.

Persigue el estado, no el resultado. Hoy el estado puede ser, sencillamente, un poco más de calma.

Nos vemos el (día) a las (hora). Voy a estar aquí.`,
        nota: 'No la dejes ir en su momento más abierto: si está peor, usa minutos extra y confirma con quién va a estar. «Voy a estar aquí» es una promesa; si algo cambia, avísale con tiempo.',
      },
    ],
  },
  {
    nombre: 'Quien sabe que da para más',
    guion: [
      {
        titulo: 'Llegar',
        minutos: 5,
        decir: `Hola, qué gusto. Antes de contarme lo nuevo, porque seguro hay algo nuevo, aterricemos un poco.

Mira alrededor y dime en voz alta tres cosas que veas. Lo primero que aparezca.

(Escucha las tres)

Bien. Ya estás aquí.

Ahora sí: ¿qué idea te tiene la cabeza ocupada esta semana? Cuéntamela en dos frases.

(Si se extiende: «Se te nota el entusiasmo con eso. La anoto aquí para que no se pierda, y volvemos a lo que venía andando.»)

(Si responde «ninguna»: «¿Y qué ha ocupado ese espacio?»)

Esta hora la vamos a gastar en una cosa que ya existe. Las que vienen llegando pueden esperar en la hoja.

¿Cuál es la que ya existe?`,
        nota: 'Llega con entusiasmo y varias puertas abiertas. Anota las ideas de verdad, en una hoja aparte y a la vista: si siente que se pierden, no las suelta. No enfríes la emoción; ponle un lugar.',
      },
      {
        titulo: 'Revisar lo acordado',
        minutos: 8,
        decir: `¿Qué ibas a terminar y a quién se lo ibas a mostrar?

¿Lo mostraste?

(Si sí: «¿Qué te dijo? Las palabras exactas, no el resumen.» Luego: «¿Y qué le contestaste tú? ¿Te disculpaste por algo?»)

(Si no: «¿En qué punto está ahora? Muéstramelo, si lo tienes a la mano.»)

(Si dice «le falta un poco»: «¿Le falta algo que se pueda nombrar, o te falta a ti confianza para mostrarlo?»)

(Si responde corto: «¿Cuándo fue la última vez que lo abriste? ¿Qué hiciste justo antes de cerrarlo?»)

Te voy a pedir algo raro. Dime una cosa que quedó bien. Sin «pero» al final.

(Si agrega un «pero»: «Casi. Otra vez, y paras en el punto.»)

Eso. Así se cuenta algo que uno hizo.`,
        nota: 'El «pero» sale solo; corrígelo con humor, una o dos veces, no más. Si te muestra el trabajo, no lo evalúes ni sugieras mejoras: tu opinión se volvería otra razón para no cerrarlo.',
      },
      {
        titulo: 'El tema de hoy',
        minutos: 12,
        decir: `Hoy vamos a hablar del ochenta por ciento. Ese punto donde algo ya casi está y de repente aparece una idea mejor.

¿Te ha pasado? Cuéntame la última vez.

(Escucha)

¿Qué venía después, si seguías? ¿Qué tocaba hacer justo en ese punto?

(Si responde corto: «¿Tocaba mostrarlo, ponerle nombre, preguntarle a alguien si le servía?»)

Empezar tiene algo muy rico. Todo es posible y nadie ha opinado. Cuando algo se termina, en cambio, ya es una cosa concreta, con un tamaño y unos defectos. Alguien la puede mirar y decir «no me gusta». Una idea en la cabeza nunca pasa por eso.

Por eso a veces la idea nueva llega con tanta puntualidad. Llega justo el día antes de mostrar la anterior.

¿Qué idea nueva te salvó de mostrar algo?

(Pausa, con una sonrisa)

¿De quién sería la cara que más te costaría ver mientras lo mira?

(Escucha)

¿Qué crees que pensaría? ¿Te lo ha dicho alguna vez, o lo estás adivinando?

Ahora dime otra cosa. ¿Qué has terminado en tu vida? Me vale cualquier cosa: un curso, una mudanza, un mueble armado, un año difícil.

(Si dice «eso no cuenta»: «¿Por qué no? ¿Quién lo hizo?»)

¿Cómo hiciste para llegar al final de eso? Algo hiciste. ¿Qué fue?

Guarda esa respuesta. La vamos a usar en un rato.`,
        nota: 'Trabaja con pruebas sacadas de su propia vida, no con ánimo. No le hables como si ya tuviera empresa ni toques el tema de dejar su trabajo; si lo trae, es una conversación aparte y sin afán. No repitas «miedo» más que la persona.',
      },
      {
        titulo: 'Mirar cómo lo está pensando',
        minutos: 12,
        decir: `Volvamos al día en que lo dejaste quieto. Quiero que seamos curiosos, como quien revisa una grabación.

¿Qué pasó, exactamente? «Abrí el archivo, leí dos párrafos, lo cerré.» Así, con verbos.

(Si responde «me bloqueé»: «Eso es el nombre que le pusiste. ¿Qué hicieron tus manos?»)

Ahora, ¿qué pensaste entre leer y cerrar? Fue rápido. Búscalo.

(Si no lo encuentra: «Te doy tres opciones: “está malo”, “ya hay alguien que lo hace mejor”, “mejor lo retomo con calma”. ¿Alguna se parece?»)

Bien. Ese pensamiento, ¿lo tomaste como una opinión o como una orden?

(Pausa)

¿Desde dónde venías? ¿Habías estado mirando lo que hacen otros? ¿Era tarde? ¿Alguien te había dicho algo ese día?

(Si se estaba comparando: «Tú conoces tus borradores y de los demás ves la versión final. ¿Qué tan pareja es esa comparación?»)

Busquemos otra lectura de la misma escena. Leíste dos párrafos y sentiste incomodidad. ¿Qué más puede significar esa incomodidad, aparte de «no sirvo para esto»?

(Si no se le ocurre: «¿Podría significar que te importa? ¿Que estás en la parte que de verdad es nueva?»)

Y con lo que terminaste antes, eso que me contaste hace un momento, ¿también hubo incomodidad? ¿Qué hiciste con ella esa vez?

Anótalo. Es una instrucción escrita por ti, y ya funcionó una vez.`,
        nota: 'Puede volver este momento un tema fascinante y quedarse a vivir en él. Entender también puede ser una forma de aplazar: cuando tengas las cuatro partes, pasa al ejercicio aunque la conversación esté sabrosa.',
      },
      {
        titulo: 'El ejercicio',
        minutos: 12,
        decir: `Vamos a terminar algo hoy. Aquí, conmigo, antes de que se acabe la hora.

Toma tu proyecto y contéstame: ¿cuál es el pedazo más pequeño que alguien podría ver y entender? Una página, un boceto, un minuto de audio, la descripción en cinco líneas.

(Si propone algo grande: «Pártelo por la mitad. Otra vez por la mitad. ¿Qué queda?»)

Perfecto. Antes de empezar, define el final. Escribe: «Esto está terminado cuando tenga…», y pon tres cosas. Tres y se cierra la lista.

(Un minuto)

Ahora trabaja seis minutos. Yo me quedo aquí en silencio. Hay dos reglas: no se borra y no se busca nada afuera. Si dudas entre dos opciones, toma la primera.

Empieza.

(A los tres minutos) Vas por la mitad. Mira tus tres cosas y sigue con la que falta.

(A los cinco minutos) Te queda un minuto. No lo mejores. Ciérralo.

(A los seis minutos) Manos quietas. Ponle fecha de hoy y tu nombre.

Léemelo o muéstramelo. Sin introducción y sin disculpa.

(Escucha o mira completo) Gracias. ¿Tiene las tres cosas?

Entonces está terminado. ¿Qué te dan ganas de hacer ahora mismo?

(Si dice «arreglarlo»: «Claro. Esas ganas son las de siempre. Déjalas pasar un momento y mira qué se siente haberlo cerrado.»)`,
        nota: 'Mide el tiempo de verdad y, durante los seis minutos, di solo los avisos del guion. Que elegir el pedazo y definir el final no pasen de tres minutos. Al recibirlo di solo «gracias», nada de «está buenísimo»: el punto es que lo cerró, y un elogio lo devolvería a depender de una nota.',
      },
      {
        titulo: 'Un acuerdo',
        minutos: 7,
        decir: `Eso que acabas de cerrar necesita unos ojos. ¿A quién se lo vas a mostrar?

Busca a alguien que te hable con honestidad y con cariño. ¿Quién aparece?

(Si elige a alguien muy crítico: «¿Y para una primera vez, quién sería más justo?»)

¿Qué día y por dónde se lo envías?

Escribamos el mensaje ahora. Te doy un comienzo: «Hice esto y quiero que lo veas. ¿Qué entendiste?». Cámbialo a tu manera.

(Si escribe «está muy básico» o «es solo un borrador»: «Quita esa línea. Vuelve a leerlo sin ella.»)

Hasta que lo muestres, no lo tocas. Y cuando te contesten, copias la respuesta y la traes. No la discutas ni la arregles.

¿Qué idea nueva crees que va a aparecer de aquí a ese día?

(Ríanse, si sale) A la hoja con las otras. Ahí la encontramos.

Dime el acuerdo: qué, a quién, qué día.`,
        nota: 'Si puede enviarlo durante la sesión y quiere, mejor. No te ofrezcas como la persona que lo revisa: necesita alguien de su vida real. Si el proyecto toca algo confidencial de su empleo, que elija otro pedazo.',
      },
      {
        titulo: 'Cierre',
        minutos: 4,
        decir: `Hace una hora esto no existía terminado. Ahora tiene fecha y tiene tu nombre.

¿Qué supiste hoy de ti que no sabías al llegar?

(Si habla del proyecto: «Eso es del proyecto. ¿Y de ti?»)

Quédate con la sensación de haber cerrado. Es discreta, no hace tanto ruido como una idea nueva. Vale la pena aprender a reconocerla.

Persigue el estado, no el resultado.

Nos vemos el (día) a las (hora). Trae la respuesta que te den y la hoja de las ideas. Vamos a ver cuáles siguen vivas.`,
        nota: 'No termines con un plan de tres meses ni con un «imagínate hasta dónde puede llegar». Ese futuro grande es justo lo que le hace soltar lo pequeño que acaba de terminar.',
      },
    ],
  },
];

export const ANTES: PasoMentor[] = [
  {
    titulo: 'Llega tú primero',
    texto: 'Cierra el correo y el chat, y pon el teléfono en silencio. Quédate un minuto sin hacer nada. Pregúntate cómo vienes: con prisa, con cansancio, con ganas de quedar bien. No tienes que cambiarlo, solo saberlo, para que no hable por ti en la sesión.',
  },
  {
    titulo: 'Lee la última ficha',
    texto: 'Busca tres cosas: qué se acordó, qué quedó pendiente y una frase textual de la persona. Escríbelas a mano. Si es la primera sesión, lee lo que contó al entrar y nada más: el resto que te lo cuente la persona.',
  },
  {
    titulo: 'Mira cómo ha estado',
    texto: 'Dale una mirada corta a lo que haya registrado y compartido esta semana: energía, sueño, claridad, prácticas. Llévalo como pregunta y no como conclusión: «Vi que dormiste poco el martes. ¿Qué pasó ese día?» Si su registro diario no te aparece, es privado: empieza preguntando cómo viene.',
  },
  {
    titulo: 'Revisa lo que estás suponiendo',
    texto: 'Completa por escrito: «Creo que hoy va a venir con…». Luego dobla el papel. Es tu suposición, y la persona puede llegar en otro lugar. Si te descubres llevándola hacia ese tema, suéltalo.',
  },
  {
    titulo: 'Elige una pregunta',
    texto: 'Abre el guion del perfil y marca una sola pregunta que no quieras dejar de hacer. Lo demás es apoyo. Si la persona trae algo vivo, sigue eso y guarda el guion.',
  },
  {
    titulo: 'Prepara el lugar',
    texto: 'Agua, papel, lápiz y un reloj que puedas mirar sin que se note. Confirma que nadie va a entrar ni a oír. Si vas a grabar, comprueba que la persona ya dio permiso y vuelve a decírselo al empezar: «Hoy también grabo, ¿sigue bien para ti?». Ten a la mano la línea de emergencias de su país, su contacto de confianza y el teléfono de quien coordina el equipo.',
  },
];

export const DESPUES: PasoMentor[] = [
  {
    titulo: 'Escribe antes de hablar con nadie',
    texto: 'Toma cinco minutos apenas cierres. Anota dos o tres frases textuales, las que recuerdes con su tono. Mañana ya serán tu versión. Separa lo que la persona dijo de lo que tú pensaste al oírlo.',
  },
  {
    titulo: 'Llena la ficha',
    texto: `Hablado: el tema en una línea y el momento concreto que contó.

Qué descubrió: con sus palabras, no con las tuyas. Si no descubrió nada, escribe «sin claridad todavía».

Compromisos: qué, qué día y a qué hora. Uno solo. Agrega la excusa que anticipó.

Pendiente: lo que asomó y no se tocó, y lo que tú quedaste en enviar.

Próxima: fecha, hora y la primera pregunta que le vas a hacer.`,
  },
  {
    titulo: 'Envía el mensaje el mismo día',
    texto: `Cópialo y completa los corchetes:

«Hola, [nombre]. Gracias por la hora de hoy. Me quedé con esto que dijiste: “[frase textual]”.

Nuestro acuerdo: [qué], el [día] a las [hora]. Si ese día cuesta, vale la versión pequeña: [versión mínima].

No tienes que contestarme ahora. Nos vemos el [fecha] a las [hora].»

Si la frase es muy íntima, déjala fuera del mensaje: otra persona podría ver la pantalla.`,
  },
  {
    titulo: 'Cumple lo tuyo',
    texto: 'Si prometiste un audio, un contacto o una lectura, envíalo hoy o ponle fecha en tu agenda. La persona está aprendiendo a cumplir acuerdos y también mira cómo cumples los tuyos.',
  },
  {
    titulo: 'Mira cómo estuviste tú',
    texto: 'Contesta en una línea cada una: ¿dónde hablé de más? ¿Qué di por hecho? ¿En qué momento quise resolverle la vida? No va en la ficha de la persona. Es para tu próxima sesión.',
  },
  {
    titulo: 'Si algo te dejó con inquietud',
    texto: 'No lo guardes hasta la próxima semana. Si oíste algo que sugiera que la persona puede hacerse daño o está en peligro, contáctala ahora, no la dejes sin compañía y busquen ayuda profesional o la línea de emergencias de su país. Si vive violencia, no dejes mensajes que otra persona pueda leer. Avisa a quien coordina el equipo y comparte solo lo necesario para cuidarla.',
  },
];

/** La última es la de riesgo: ahí se detiene la mentoría y se busca ayuda. */
export const SITUACIONES: Situacion[] = [
  {
    nombre: 'Llegó sin hacer la tarea',
    debajo: 'Puede ser que la semana se haya complicado, que la tarea fuera demasiado grande o que tocara algo incómodo. También puede ser que dijera que sí por quedar bien contigo.',
    decir: `Gracias por decírmelo de frente. No vengo a revisar cuadernos.

Llévame al momento en que te acordaste de la tarea y seguiste con otra cosa. ¿Dónde estabas? ¿Qué te dijiste ahí?

(Espera la respuesta completa) Con eso trabajamos hoy. Y al final decidimos si esa tarea se queda, se achica o se cambia.`,
    evitar: '«¿Otra vez?», «así no vas a avanzar» o «no te preocupes, no importa». Tampoco pases a otro tema como si nada.',
    seguir: 'Achicar la tarea hasta que quepa en diez minutos y ponerle día, hora y lugar. Pregunta: «¿Qué podría atravesarse ese día y qué harías?». Anota lo que se dijo cuando la dejó pasar.',
  },
  {
    nombre: 'Llega tarde o cancela seguido',
    debajo: 'Puede ser que su agenda esté desbordada, que el horario nunca le haya servido o que se aleje cuando la conversación se pone honda. Pregunta antes de concluir.',
    decir: `Quiero mostrarte algo que veo, sin reclamo: las últimas veces nos ha costado encontrarnos a la hora que acordamos.

¿Qué pasa en la hora antes de vernos?

(Escucha hasta el final) Hay dos caminos. Si es el horario, lo cambiamos hoy. Si es que venir se ha vuelto pesado, hablemos de eso, que también es parte de este espacio. ¿Cuál se parece más a lo tuyo?`,
    evitar: '«Mi tiempo también vale» o «si te importara, llegarías». No digas que está bien si no lo está.',
    seguir: 'Acordar un horario que se pueda sostener y con cuánta anticipación se avisa un cambio. Dejarlo por escrito ese mismo día y revisarlo después de tres encuentros.',
  },
  {
    nombre: 'Habla solo del negocio',
    debajo: 'Puede ser que ahí se sienta con más seguridad y que lo demás no tenga palabras todavía. También puede ser que el negocio sí esté pidiendo atención esta semana.',
    decir: `Te sigo con lo del negocio, y me doy cuenta de que llevamos un buen rato hablando de lo que pasa afuera.

Hagamos una prueba de cinco minutos. Cuéntame la misma situación, pero en vez de lo que hiciste, dime cómo ibas por dentro. Cómo dormiste, qué te decías en el carro, con quién hablaste al llegar.

Después volvemos al negocio, te lo prometo.`,
    evitar: '«Aquí no se habla del negocio» o «estás evadiendo». Tampoco te conviertas en consultor y empieces a dar estrategias.',
    seguir: 'Cumplir lo prometido: volver al tema del negocio y preguntar «¿qué ves ahora que no veías hace un rato?». Para la semana, anotar una decisión de trabajo y el estado con el que la tomó.',
  },
  {
    nombre: 'Responde con monosílabos',
    debajo: 'Puede ser cansancio, desconfianza, un mal día o una forma de ser más callada. También puede ser que tus preguntas estén saliendo muy grandes.',
    decir: `Creo que estoy haciendo preguntas muy grandes. Pruebo con una chiquita: de 0 a 10, ¿con cuánta energía llegaste hoy?

(Cuando dé el número) ¿Qué tendría que pasar para que subiera un punto?

Y si hoy no tienes ganas de hablar, dímelo así. Podemos caminar mientras conversamos, escribir un rato o quedarnos un momento en silencio.`,
    evitar: '«¿Te pasa algo conmigo?», «tienes que abrirte» o disparar una pregunta detrás de otra para tapar el silencio.',
    seguir: 'Bajar el ritmo: una pregunta y diez segundos de espera. Si sigue igual, pasar a papel tres minutos con «Hoy traigo…» y cerrar antes si la persona lo prefiere. Preguntar qué forma de conversar le resulta más cómoda.',
  },
  {
    nombre: 'Habla sin parar',
    debajo: 'Puede ser que lleve días sin que nadie le escuche. También puede ser que, mientras habla, no tenga que sentir lo que está contando.',
    decir: `Voy a frenarte un momento, porque dijiste algo importante y no quiero que se nos pase.

(Pausa. Respira tú primero) De todo lo que me has contado, ¿cuál es la frase que más te pesa?

Quedémonos solo con esa. Lo demás lo anoto aquí para no perderlo.`,
    evitar: '«Ve al grano», mirar el reloj o esperar toda la hora sin intervenir por educación.',
    seguir: 'Escribir la frase donde ambos la vean y trabajar solo con ella. En el próximo encuentro, proponer el orden desde el comienzo: diez minutos para soltar todo y después un solo tema.',
  },
  {
    nombre: 'Llora',
    debajo: 'Puede ser tristeza, alivio, cansancio o algo que no se había dicho en voz alta. No tienes que saber qué es para acompañar.',
    decir: `(Deja unos segundos de silencio) Aquí estoy. No hay prisa.

(Cuando la respiración baje) ¿Qué te ayuda más en este momento: que sigamos en silencio, contarme qué se movió o parar un rato y tomar agua?

Lo que elijas está bien.`,
    evitar: '«No llores», «ya pasó», «todo pasa por algo» o contar una historia tuya. Tampoco le saques una lección a la lágrima.',
    seguir: 'No abrir temas nuevos. Antes de despedirse, preguntar con quién va a estar hoy y qué plan tranquilo tiene. Escribirle al día siguiente. Si el dolor le está quitando el sueño, la comida o las ganas de seguir con sus días, sugerir apoyo de un profesional de salud mental. Si menciona hacerse daño, abrir «Si hay riesgo o violencia», aquí abajo.',
  },
  {
    nombre: 'Se enoja contigo o con el programa',
    debajo: 'Puede ser que tenga razón en algo. También puede ser que esperara otra cosa, que una pregunta llegara en mal momento o que la rabia venga de otro lado.',
    decir: `Gracias por decírmelo a mí y no guardártelo. Quiero entenderlo bien.

¿Qué pasó, y qué esperabas que pasara?

(Repite con sus palabras lo que oíste) ¿Te entendí?

(Si te equivocaste) Tienes razón en eso. Te pido disculpas, y esto es lo que voy a cambiar.

(Si no estás de acuerdo) Yo lo veo distinto y te lo voy a contar. Antes dime si falta algo de tu parte.`,
    evitar: '«Cálmate», «eso es tu ego» o «lo que te molesta de mí es tuyo». No uses lo que te ha contado para defenderte.',
    seguir: 'Dejar escrito qué se va a revisar, quién lo hace y para qué día. Si el reclamo es del servicio, llevarlo al equipo ese mismo día. Abrir el siguiente encuentro preguntando cómo quedó. Si hay insultos o amenazas, cerrar con respeto y avisar al equipo.',
  },
  {
    nombre: 'Culpa a otra persona de todo',
    debajo: 'Puede ser que de verdad le hayan fallado y necesite que alguien lo reconozca primero. También puede ser que mirar su parte le dé vergüenza.',
    decir: `Suena a que eso te dolió, y no te voy a pedir que lo justifiques.

(Si oyes miedo, control o maltrato, no sigas con esto: abre «Si hay riesgo o violencia», aquí abajo)

Hagamos dos columnas. En la primera va lo que hizo la otra persona. Esa parte ya me la contaste. En la segunda va lo que está en tus manos de aquí en adelante, aunque sea poco.

¿Qué pondrías de primero en la segunda?`,
    evitar: '«Algo habrás hecho», «para pelear se necesitan dos» o sumarte a hablar mal de quien no está. No busques su responsabilidad si lo que cuenta es maltrato.',
    seguir: 'Escoger una sola línea de la segunda columna y ponerle día: una conversación, un límite, un acuerdo por escrito. Si aparece miedo, control o violencia, dejar este ejercicio y abrir «Si hay riesgo o violencia», aquí abajo.',
  },
  {
    nombre: 'Pide que le digas qué hacer',
    debajo: 'Puede ser que esté decidiendo todo el día y ya no quiera decidir más. También puede ser que dude de su criterio o que quiera a alguien con quien compartir el peso.',
    decir: `Entiendo las ganas de que alguien lo resuelva. Si te contesto yo, sales de aquí con mi respuesta, y quien vive con ella eres tú.

Te ayudo a oír la tuya. Imagina que ya decidiste y que es el lunes siguiente, en tu cocina, temprano. ¿Qué decidiste? ¿Cómo está el cuerpo?

Ahora imagina que escogiste lo contrario. ¿Qué cambia?`,
    evitar: '«Yo en tu lugar…» o «tú ya sabes la respuesta», que suena a acertijo. Tampoco des tu opinión disfrazada de pregunta.',
    seguir: 'Escribir las dos opciones, qué dato falta y a quién se le puede preguntar. Poner una fecha para decidir. Si hoy llega con mucho cansancio, el primer paso es dormir y volver a leer la hoja.',
  },
  {
    nombre: 'Pide consejo de inversión, legal o médico',
    debajo: 'Puede ser que confíe en ti y le quede más fácil preguntarte. También puede ser que ya tenga una respuesta que no le gustó y busque otra.',
    decir: `Gracias por la confianza. Eso le corresponde a alguien que se dedique a ese tema y pueda ver tu caso completo. Si te contesto yo, te puedo hacer daño sin querer.

Lo que sí podemos hacer aquí es preparar esa consulta. ¿Qué necesitas preguntar? ¿Qué parte te da miedo oír?

Escribamos tres preguntas para que las lleves.`,
    evitar: '«No soy experto, pero…», recomendar un producto, una inversión, un medicamento o una demanda, y opinar sobre lo que ya le dijo su profesional.',
    seguir: 'Salir con las tres preguntas escritas, el tipo de profesional que necesita y el día en que va a pedir la cita. Si describe un malestar fuerte en ese momento, detener el encuentro y buscar atención médica o emergencias.',
  },
  {
    nombre: 'Quiere dejar el programa',
    debajo: 'Puede ser que ya haya recibido lo que buscaba, que algo no le funcione, que el pago le esté apretando o que esté pasando por una etapa difícil. Las cuatro son razones válidas.',
    decir: `Gracias por contármelo antes de irte. La decisión es tuya y no voy a tratar de convencerte.

Me gustaría entenderla contigo. ¿Qué venías buscando cuando empezaste? ¿Qué encontraste y qué te faltó?

(Al final) ¿Quieres irte, hacer una pausa o cambiar algo de cómo trabajamos? Cualquiera de las tres la podemos hablar con calma.`,
    evitar: '«Te vas justo cuando ibas a cambiar», «eso es tu resistencia», ofrecer un descuento de afán o hacerle sentir que falla.',
    seguir: 'Decirle quién del equipo le explica las condiciones y qué día, sin prometer algo que no te corresponde. Si se va, dedicar los últimos minutos a escribir qué se lleva. Anotar la razón con sus palabras y avisar al equipo ese mismo día.',
  },
  {
    nombre: 'Compara su avance con otros',
    debajo: 'Puede ser que esté mirando lo que otros muestran y no lo que les cuesta. También puede ser que no note su propio cambio porque ha sido poco a poco.',
    decir: `¿Con quién te estás comparando? ¿Qué sabes de esa persona y qué estás completando con la imaginación?

(Espera) Ahora miremos algo que sí conocemos. Busca en tu teléfono una foto de cuando empezamos. ¿Qué le preocupaba a esa persona de la foto? ¿Qué hace hoy que en ese momento le costaba?`,
    evitar: '«Cada quien tiene su proceso» y cambiar de tema. Tampoco cuentes cómo va otro cliente, ni para animar.',
    seguir: 'Escribir dos cosas que ya hace distinto y una que quiere seguir trabajando. Si la comparación aparece siempre en la misma aplicación o a la misma hora, probar una semana sin abrirla en ese momento y anotar qué cambió.',
  },
  {
    nombre: 'Cuenta algo delicado de otra persona',
    debajo: 'Puede ser que lleve tiempo cargando algo que no sabe dónde poner. También puede ser que hable de otra persona porque todavía no puede hablar de sí.',
    decir: `Te voy a detener con cuidado. Esa historia le pertenece a alguien que no está aquí, y no necesito los detalles para acompañarte.

Háblame de tu parte. ¿Desde cuándo lo sabes? ¿Qué ha sido lo más difícil de guardarlo?

(Si alguien puede estar en peligro, empieza por aquí y no detengas el relato) Necesito preguntarte algo: ¿esa persona está a salvo hoy?`,
    evitar: 'Pedir nombres o detalles por curiosidad, opinar sobre esa persona o prometer secreto total. Si alguien corre peligro, el secreto no va primero.',
    seguir: 'En las notas, escribir solo lo que le pasa a tu cliente, sin datos de la otra persona. Definir qué le corresponde hacer y qué no. Si hay un riesgo para alguien, y más si es menor de edad, avisar al equipo de inmediato y buscar a las autoridades o a emergencias de su país.',
  },
  {
    nombre: 'Dice que quiere hacerse daño o vive violencia',
    debajo: 'Puede estar pidiendo ayuda de la única forma que encontró. Aunque lo diga de paso o en broma, tómalo en serio. No te toca medir qué tan grave es: te toca acompañar y conectar con quien sí puede atender.',
    decir: `Te creo, y me alegra que me lo hayas dicho. Dejamos a un lado el tema de hoy y yo me quedo contigo. Lo único importante ahora es que estés a salvo.

¿Puedes hablar con libertad ahí? Contéstame solo sí o no.

(Espera) ¿Corres peligro en este momento?

(Si puede hablar) ¿Dónde estás y quién está contigo?

(Si no puede) Te hago preguntas de sí o no. ¿Estás en tu casa? ¿Hay alguien ahí que te dé miedo?

(Si habla de hacerse daño) ¿Estás pensando en quitarte la vida? ¿Tienes cerca algo con lo que podrías hacerte daño?

(Si dice que sí) Aléjate de eso ahora y ve a un lugar donde haya alguien de confianza. No cuelgues, yo sigo aquí contigo.

(Si vive violencia) Lo que te están haciendo no es culpa tuya. No tienes que enfrentar a nadie hoy. ¿Cuál es la forma más segura de comunicarnos?

Vamos a buscar ayuda ya, y me quedo contigo mientras contestan. También le voy a avisar a una persona del equipo para que no estemos solo tú y yo en esto.`,
    evitar: '«Piensa en tu familia», «no es para tanto», «¿por qué no te vas?» o «prométeme que no lo vas a hacer». No guardes el secreto, no intentes tratarlo tú y no le pidas que confronte a quien le hace daño.',
    seguir: 'No cortes la llamada ni dejes a la persona sola. Si se corta y había peligro, llama a emergencias con la ubicación que tengas. Con peligro inmediato, llamar a emergencias de su país y darles la ubicación. Si no lo hay, contactar en ese momento una línea de crisis o de atención a la violencia, o a un profesional de salud mental. Ubicar a alguien de confianza que pueda acompañarle, nunca a quien le hace daño. Avisar al equipo mientras sigues ahí y quedarte hasta que otra persona esté con ella. En violencia, no dejar mensajes que alguien más pueda leer. La mentoría queda en pausa; el equipo define quién llama ese mismo día y al siguiente.',
  },
];

/** Un banco por cada tema de SESSION_TOPICS. */
export const PREGUNTAS_TEMA: PreguntasTema[] = [
  {
    nombre: 'Familia y pareja',
    preguntas: [
      '¿Cómo es la primera media hora cuando llegas a tu casa?',
      '¿Quién te conoce bien hoy, más allá de lo que haces?',
      '¿Qué costumbre con tu gente se perdió sin que nadie lo decidiera?',
      '¿De qué tema se dejó de hablar en tu casa?',
      '¿Cómo se entera la gente que quieres de que algo te duele?',
      '¿Qué aprendiste sobre querer a alguien viendo a quienes te criaron?',
      '¿Qué te gustaría que recordaran de cómo fue vivir cerca de ti?',
    ],
    pensar: [
      'Cuando alguien de tu casa se queda en silencio, ¿qué historia te cuentas antes de preguntar?',
      '¿Qué das por cierto de esa persona que no has vuelto a revisar en años?',
    ],
    seguir: 'Cuéntame una escena de esta semana en tu casa. ¿Quién estaba y qué se dijo?',
  },
  {
    nombre: 'Dinero',
    preguntas: [
      '¿Cómo te das cuenta de que el dinero te está preocupando?',
      '¿En qué gastas con gusto y en qué gastas con culpa?',
      '¿Con quién puedes hablar de dinero con tranquilidad?',
      '¿Qué conversación sobre dinero te cambia el tono de voz?',
      '¿Qué te cuesta más: pedir, cobrar, gastar o recibir? ¿Cómo lo notas?',
      '¿Qué le has pedido al dinero que te dé y todavía no llega?',
      '¿Qué cambiaría en cómo te tratas si este tema estuviera en calma?',
    ],
    pensar: [
      'La última vez que decidiste algo de dinero, ¿venías con miedo, con euforia o con calma? ¿Cómo lo sabes?',
      '¿Qué parte de tu preocupación viene de un dato que ya miraste y qué parte de algo que imaginas?',
    ],
    seguir: '¿Cuándo fue la última vez que sentiste eso? Cuéntame qué estabas haciendo, sin decirme cifras.',
  },
  {
    nombre: 'Cuerpo y energía',
    preguntas: [
      '¿Cómo amaneciste hoy, antes de mirar el teléfono?',
      '¿A qué hora del día te sientes mejor? ¿Qué haces con esa hora?',
      '¿Qué comida de esta semana te comiste con calma?',
      '¿Qué señal te da el cuerpo cuando ya va siendo mucho?',
      '¿Qué haces normalmente cuando aparece esa señal?',
      '¿Qué te dices cuando descansas y todavía quedan cosas por hacer?',
      'Si el cuerpo pudiera pedirte un solo cambio, ¿qué crees que pediría?',
    ],
    pensar: [
      '¿Qué pensamiento se te hace más creíble cuando duermes poco?',
      '¿Cómo distingues una mala idea de una idea que llegó en un día de cansancio?',
    ],
    seguir: '¿En qué parte del cuerpo lo notas y a qué hora suele aparecer?',
  },
  {
    nombre: 'Propósito e identidad',
    preguntas: [
      '¿Qué tema puede tenerte conversando una hora sin mirar el reloj?',
      '¿En qué momento de esta semana sentiste que eras tú, sin esfuerzo?',
      '¿Qué cosas haces hoy solo porque un día dijiste que las hacías?',
      '¿Qué parte de ti casi nadie conoce en tu trabajo?',
      '¿Qué te gustaría que dijeran de ti en una cena donde nadie sabe a qué te dedicas?',
      '¿Qué te sostiene en un día en que nada sale?',
      '¿A quién habrías decepcionado si hubieras escogido otro camino?',
    ],
    pensar: [
      'Cuando dices «yo soy así», ¿quién lo dijo primero?',
      '¿Cómo distingues algo que quieres de algo que esperan de ti?',
    ],
    seguir: '¿Qué estabas haciendo la última vez que lo sentiste, y qué había de ti en eso?',
  },
  {
    nombre: 'Autosabotaje y creencias',
    preguntas: [
      '¿Qué has empezado varias veces este año?',
      '¿En qué punto sueles frenar: al comienzo, en la mitad o cuando ya casi terminas?',
      '¿Qué haces en lugar de lo que dijiste que ibas a hacer?',
      '¿Qué te da ese desvío en el momento?',
      '¿Qué cambiaría en tu vida si esto sí funcionara, y qué parte de ese cambio te incomoda?',
      '¿De qué te ha cuidado esa forma de frenar?',
      '¿Qué frase sobre ti repites tanto que ya parece un hecho?',
    ],
    pensar: [
      '¿Qué excusa suena tan razonable que casi nunca la revisas?',
      '¿Qué prueba has dejado de mirar porque no coincide con lo que crees de ti?',
    ],
    seguir: 'Ponme un ejemplo de estos últimos días. ¿Qué pasó justo antes de frenar?',
  },
  {
    nombre: 'Sobrecarga y delegación',
    preguntas: [
      '¿Qué tienes hoy en la cabeza que no está escrito en ninguna parte?',
      '¿Qué te preguntan todos los días que ya podrían resolver sin ti?',
      '¿Cómo suele ser la última hora de tu jornada?',
      '¿Qué has entregado y luego volviste a tomar? ¿Qué pasó en el medio?',
      '¿Qué parte de tu trabajo te daría tristeza que hiciera otra persona?',
      '¿Qué sientes cuando alguien lo resuelve distinto a como lo harías tú?',
      '¿Quién serías en tu negocio si dejaran de necesitarte para lo urgente?',
    ],
    pensar: [
      'Cuando piensas «lo hago yo, que es más rápido», ¿qué estás dejando por fuera de la cuenta?',
      '¿Cómo sabes que algo es urgente: por una fecha real o por lo que sientes cuando suena el teléfono?',
    ],
    seguir: 'Escoge una sola de esas cosas. ¿Quién más sabe hoy cómo se hace?',
  },
  {
    nombre: 'Regulación emocional',
    preguntas: [
      '¿Qué emoción ha estado más presente esta semana?',
      '¿Cómo se te nota por fuera cuando algo te molesta?',
      '¿Con qué emoción te cuesta quedarte un rato?',
      '¿Qué haces en los diez minutos siguientes a una mala noticia?',
      '¿Qué se hacía en tu casa cuando alguien lloraba o se enojaba?',
      '¿Qué situación pequeña te mueve más de lo que esperarías?',
      '¿Qué crees que intenta cuidar esa emoción cuando aparece?',
    ],
    pensar: [
      '¿Qué pasó de verdad y qué le agregaste tú en los primeros segundos?',
      '¿En qué momento te das cuenta de que ya estás reaccionando: antes, durante o después?',
    ],
    seguir: 'Si le pones un nombre más preciso que «bien» o «mal», ¿cuál sería?',
  },
  {
    nombre: 'Acuerdos y negociación',
    preguntas: [
      '¿Qué conversación pendiente se te aparece cuando te lavas los dientes?',
      '¿Con qué persona te resulta fácil acordar cosas? ¿Qué hace que funcione?',
      '¿A qué dijiste que sí este mes y todavía te incomoda?',
      '¿Cómo te das cuenta, en plena conversación, de que estás cediendo?',
      '¿Qué necesitas tú de ese acuerdo que todavía no has mencionado?',
      '¿Qué crees que le preocupa a la otra persona y no te ha dicho?',
      '¿Qué aceptarías perder con tal de no traicionarte?',
    ],
    pensar: [
      '¿Qué supusiste que la otra persona había entendido, y cómo podrías comprobarlo?',
      '¿Desde qué ánimo dijiste ese sí: ganas, cansancio o miedo a que se fueran?',
    ],
    seguir: '¿Cuáles fueron las palabras exactas, las tuyas y las de la otra persona?',
  },
  {
    nombre: 'Espiritualidad y materia',
    preguntas: [
      '¿En qué lugar sientes calma sin tener que buscarla?',
      '¿Qué significa para ti la palabra espiritual, si es que significa algo?',
      '¿Qué costumbre pequeña te devuelve a ti en un día lleno?',
      '¿Qué has comprado o conseguido que sí te acercó a la vida que quieres?',
      '¿Dónde sientes distancia entre lo que crees y lo que haces en tu trabajo?',
      '¿Qué te cuesta aceptar de querer cosas materiales, o de no quererlas?',
      '¿Qué te gustaría cuidar aunque nunca te diera nada a cambio?',
    ],
    pensar: [
      '¿Qué idea sobre tener o desprenderte heredaste sin haberla pensado?',
      '¿Cuándo usas la palabra «fluir» o «confiar» para no mirar algo concreto?',
    ],
    seguir: '¿Cómo se ve eso un martes cualquiera, con cuentas y platos por lavar?',
  },
  {
    nombre: 'Liderazgo y límites',
    preguntas: [
      '¿Quién te enseñó a dirigir, para bien o para mal?',
      '¿Cómo cambia el ambiente cuando entras a una reunión?',
      '¿Qué permites en tu equipo que en el fondo te molesta?',
      '¿Qué límite has puesto que hoy agradeces?',
      '¿A quién le explicas de más cuando dices que no?',
      '¿Qué verdad te gustaría que tu equipo se atreviera a decirte?',
      '¿Qué temes que piensen de ti si te mantienes firme?',
    ],
    pensar: [
      'Cuando alguien no cumple, ¿qué concluyes sobre esa persona antes de preguntarle qué pasó?',
      '¿Cómo sabes si estás poniendo un límite o cobrando una molestia vieja?',
    ],
    seguir: '¿Qué dijiste ese día y qué te quedaste con ganas de decir?',
  },
  {
    nombre: 'Distracciones y escapes',
    preguntas: [
      '¿Qué es lo primero que abres en el teléfono sin pensarlo?',
      '¿A qué hora del día se te va más fácil el tiempo?',
      '¿Qué haces para descansar que al final no te quita el cansancio?',
      '¿Qué suele pasar justo antes de que busques distraerte?',
      '¿Qué tarea o conversación queda esperando mientras tanto?',
      '¿Qué aparece cuando te quedas un rato sin pantalla, sin ruido y sin pendientes?',
      '¿Qué otra cosa te ha servido en esos momentos, aunque haya sido una sola vez?',
    ],
    pensar: [
      '¿Qué te dices en el segundo exacto en que cambias de pestaña?',
      '¿Cómo distingues un descanso que elegiste de uno que te atrapó?',
    ],
    seguir: 'La última vez que te pasó, ¿qué estabas sintiendo un minuto antes?',
  },
  {
    nombre: 'Duelo y pérdidas',
    preguntas: [
      '¿Cómo te gustaría que habláramos de esto hoy?',
      '¿Qué ha cambiado en tus días desde que pasó?',
      '¿Qué momento de la semana se siente más vacío?',
      '¿Quién te ha acompañado de una forma que te sirvió? ¿Qué hizo?',
      '¿Qué te dicen con buena intención que en realidad no te ayuda?',
      '¿Qué extrañas que casi nadie imaginaría?',
      '¿Qué te gustaría conservar de lo que ya no está, y de qué manera?',
    ],
    pensar: [
      '¿Qué te estás exigiendo sentir, o dejar de sentir, a estas alturas?',
      '¿Qué decisión de estos meses tomaste con el dolor todavía muy cerca, y cómo la ves hoy?',
    ],
    seguir: 'Podemos quedarnos ahí sin afán. Si quieres, cuéntame un recuerdo pequeño, el que venga primero.',
  },
];
