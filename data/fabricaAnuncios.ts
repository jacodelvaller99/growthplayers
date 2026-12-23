/**
 * Fábrica — piezas de anuncio por perfil, en el orden de PERFILES. Borradores:
 * nada se publica sin el equipo. «Quien se está levantando» no se pauta.
 */
export interface KitAnuncio {
  nombre: string;
  ganchos: string[];
  video: { segundos: string; voz: string; pantalla: string }[];
  carrusel: string[];
  correo: { asunto: string; cuerpo: string };
  respuestas: { dice: string; responder: string }[];
}

export const KITS_ANUNCIO: KitAnuncio[] = [
  {
    nombre: 'Quien ya llegó',
    ganchos: [
      'La meta se cumplió. La alegría duró hasta el lunes.',
      'El negocio está en orden. ¿Y quien lo dirige?',
      'Hay vacaciones en las que solo descansa la maleta.',
      '¿Qué parte de tu agenda elegirías otra vez?',
      'Si hoy nadie te necesitara, ¿qué harías con la tarde?',
      'Descansar se olvida con los años. También se vuelve a aprender.',
    ],
    video: [
      {
        segundos: '0 a 6 s',
        voz: 'Llega la noticia que esperabas. Sonríes, contestas los mensajes… y a los diez minutos ya estás en lo siguiente.',
        pantalla: 'Diez minutos después',
      },
      {
        segundos: '6 a 13 s',
        voz: 'Pasa mucho cuando se dirige un negocio. Todo marcha, y aun así cuesta quedarse un rato en lo que salió bien.',
        pantalla: 'Todo marcha. ¿Y tú?',
      },
      {
        segundos: '13 a 22 s',
        voz: 'Haz una prueba hoy. Recuerda tu último logro y pregúntate: ¿qué pensé justo después? Tal vez fue «ya era hora». Tal vez fue «falta más».',
        pantalla: '¿Qué pensé justo después?',
      },
      {
        segundos: '22 a 30 s',
        voz: 'Esa frase pasó rápido, y desde ahí elegiste lo que seguía. (pausa) Cuando la ves, puedes elegir de nuevo.',
        pantalla: 'Verla te deja elegir',
      },
      {
        segundos: '30 a 36 s',
        voz: 'En Polaris trabajamos eso en mentoría uno a uno, con método y seguimiento.',
        pantalla: 'Mentoría uno a uno',
      },
      {
        segundos: '36 a 43 s',
        voz: 'Persigue el estado, no el resultado. Solo para empresarios y dueños de negocio. Pide tu llamada.',
        pantalla: 'Solo para empresarios y dueños de negocio',
      },
    ],
    carrusel: [
      'Un domingo sin pendientes.',
      'El café está servido. La casa está en calma. La mano busca el teléfono.',
      '¿Qué pensamiento llegó justo antes? «Algo se me está olvidando.» «Debería aprovechar el día.»',
      'Suena como una orden. Lleva tantos años ahí que ya casi ni se oye.',
      'Prueba hoy: deja el teléfono en otro cuarto y termina el café. Después anota qué pensaste.',
      'Persigue el estado, no el resultado. Mentoría uno a uno. Solo para empresarios y dueños de negocio.',
    ],
    correo: {
      asunto: '¿Qué hiciste después de la buena noticia?',
      cuerpo: `Hola:

Piensa en la última buena noticia del negocio. Un proyecto entregado, un cliente que volvió, un mes tranquilo.

¿Qué hiciste diez minutos después?

Muchas veces abrimos el correo y buscamos el siguiente pendiente. Por fuera parece disciplina. Por dentro puede haber una idea vieja: «si me detengo, lo pierdo».

Esta semana prueba algo pequeño. Cuando algo salga bien, quédate dos minutos ahí, sin abrir otra pantalla. Luego escribe la primera frase que te pasó por la cabeza. Ahí se nota desde dónde estás decidiendo.

Si quieres mirarla con alguien, en Polaris acompañamos uno a uno. Solo para empresarios y dueños de negocio. Pide tu llamada en el enlace y vemos juntos si tiene sentido para ti.

Persigue el estado, no el resultado.

Norman`,
    },
    respuestas: [
      {
        dice: '«Me va bien. No sé si necesito esto.»',
        responder: '«Puede que no lo necesites, y está bien. Te hago una sola pregunta: ¿hay algo que te gustaría vivir distinto, aunque el negocio siga igual? Si la respuesta es no, te agradezco el rato y lo dejamos aquí.»',
      },
      {
        dice: '«Ya hice cursos, retiros y tuve mentores.»',
        responder: '«Entonces ya sabes qué te sirve y qué no. ¿Qué cambió de verdad en un día normal después de eso? ¿Y qué volvió a ser igual al mes? Con esas dos respuestas te digo con honestidad si aquí hay algo nuevo para ti.»',
      },
      {
        dice: '«¿Qué resultado me garantizan?»',
        responder: '«Ninguno, y prefiero decírtelo desde ya. Lo que sí puedo contarte es cómo trabajamos: sesiones uno a uno, un compromiso por semana y una revisión de cómo vas. Lo que pase con eso depende también de ti. ¿Qué tendría que ser distinto en tu día para que sintieras que valió la pena?»',
      },
      {
        dice: '«Déjame pensarlo.»',
        responder: '«Claro. Tómate el tiempo que necesites. ¿Quieres que te ayude a ordenar qué es lo que vas a pensar? A veces es el momento, a veces es el precio y a veces es que algo no te convenció. Me puedes decir cualquiera de las tres. Y si prefieres pensarlo a solas, también está bien. Me escribes cuando quieras.»',
      },
    ],
  },
  {
    nombre: 'Quien carga con todo',
    ganchos: [
      'Son las nueve de la noche y todavía falta «un mensajito».',
      '¿Cuántas decisiones de hoy podía tomar otra persona?',
      '«Yo lo hago más rápido.» ¿Cuántas tardes ha costado esa frase?',
      'Dos horas con el teléfono apagado. ¿Qué imaginas que pasaría?',
      'Hay acuerdos de negocio que solo existen en un audio viejo.',
      'El equipo pregunta. Alguien contesta. Mañana llega la misma pregunta.',
    ],
    video: [
      {
        segundos: '0 a 5 s',
        voz: '«Déjame, yo lo hago más rápido.» ¿Cuántas veces salió esa frase esta semana?',
        pantalla: '«Yo lo hago más rápido»',
      },
      {
        segundos: '5 a 13 s',
        voz: 'Y es cierto. Hoy es más rápido. Mañana vuelve la misma tarea, al mismo escritorio, con la misma persona esperando.',
        pantalla: 'Mañana vuelve',
      },
      {
        segundos: '13 a 22 s',
        voz: 'La próxima vez, detente un momento antes de contestar. Pregúntate: ¿qué estoy suponiendo? Quizás «lo van a hacer mal». Quizás «van a creer que no estoy pendiente».',
        pantalla: '¿Qué estoy suponiendo?',
      },
      {
        segundos: '22 a 31 s',
        voz: 'Ahora ponlo a prueba en pequeño. Una tarea, una persona, una fecha. Y hasta ese día, sin entrar a corregir.',
        pantalla: 'Una tarea. Una persona. Una fecha.',
      },
      {
        segundos: '31 a 36 s',
        voz: 'En la mentoría uno a uno de Polaris vamos así: una cosa a la vez.',
        pantalla: 'Una cosa a la vez',
      },
      {
        segundos: '36 a 42 s',
        voz: 'Solo para empresarios y dueños de negocio. Si es tu momento, pide tu llamada.',
        pantalla: 'Solo para empresarios y dueños de negocio',
      },
    ],
    carrusel: [
      '«Te pregunto una cosita rápida.»',
      'Así empieza la mañana. A las once van diez cositas, y lo importante sigue sin abrir.',
      'Antes de contestar la siguiente, mira qué supusiste. Tal vez: «si no respondo yo, sale mal».',
      'Devuelve una pregunta: «¿Tú qué harías?». Y espera la respuesta completa.',
      'Si la respuesta sirve, deja que salga así. Aunque tú lo hubieras hecho de otra manera.',
      'Decidir con más calma se practica. Mentoría uno a uno. Solo para empresarios y dueños de negocio.',
    ],
    correo: {
      asunto: 'La tarea que siempre vuelve a tu escritorio',
      cuerpo: `Hola:

Hay tareas que se entregan tres veces. Y las tres vuelven.

Antes de entregarla otra vez, mira el momento en que la recogiste. ¿Qué viste? ¿Qué supusiste? A veces había un error de verdad. A veces solo estaba hecha de otra manera, y eso incomodó.

Esta semana prueba con una sola. Escribe en tres renglones qué tiene que quedar listo, quién lo hace y qué día lo revisan. Hasta ese día, no intervengas. Si te dan ganas de preguntar cómo va, anota la hora y qué estabas sintiendo.

En Polaris trabajamos esto en mentoría uno a uno, una cosa a la vez. Solo para empresarios y dueños de negocio. Si quieres conversarlo, pide tu llamada en el enlace.

Norman`,
    },
    respuestas: [
      {
        dice: '«No tengo ni una hora libre a la semana.»',
        responder: '«Te creo. Miremos eso un momento: ¿qué hay esta semana en tu agenda que podría hacer otra persona? Si aparece algo, ahí está la hora. Si de verdad no hay espacio, prefiero que lo dejemos para después. Esto no debería ser un peso más.»',
      },
      {
        dice: '«El problema es mi equipo. Yo estoy bien.»',
        responder: '«Puede ser, y hay cosas del equipo que se arreglan con el equipo. Cuéntame la última vez que entregaste algo importante. ¿Qué pasó? ¿Y qué hiciste tú cuando viste cómo iba? En la mentoría trabajamos esa segunda parte. Si lo que falta es contratar o capacitar, te lo digo.»',
      },
      {
        dice: '«Lo tengo que hablar con mi socio.»',
        responder: '«Me parece bien. Háblalo con calma. Si te sirve, cuéntale dos cosas: qué quieres cambiar en tu manera de trabajar y cuánto tiempo te pide a la semana. Si tiene preguntas, las respondo con gusto. ¿Qué día quieres que volvamos a hablar, o prefieres escribirme tú?»',
      },
      {
        dice: '«Me interesa, pero ahora tengo deudas.»',
        responder: '«Gracias por decírmelo. Entonces hoy no es el momento de entrar, y no te voy a ofrecer otra forma de pagarlo. Primero va tu tranquilidad. Te comparto contenido abierto para que tengas algo útil estos días. Cuando estés estable, si todavía te interesa, me escribes y conversamos sin afán.»',
      },
    ],
  },
  {
    nombre: 'Quien se está levantando',
    ganchos: [
      'Hoy también cuenta lo que lograste cuidar.',
      'Un tropiezo en el negocio no borra lo que sabes hacer.',
      '¿Qué cosa pequeña sí salió hoy?',
      'Hay decisiones que se ven distintas después de dormir.',
      'Contarlo en la cocina, con un café, puede quitarle peso.',
      'Se puede tener miedo y hacer bien una cosa hoy.',
    ],
    video: [
      {
        segundos: '0 a 6 s',
        voz: 'Después de un golpe en el negocio, hasta escoger el almuerzo puede costar. Se empieza a dudar de todo.',
        pantalla: 'Cuando todo se duda',
      },
      {
        segundos: '6 a 14 s',
        voz: 'La cabeza repite: «si me equivoqué en eso, me voy a equivocar en esto». Suena lógico. Pero es una suposición.',
        pantalla: 'Es una suposición',
      },
      {
        segundos: '14 a 22 s',
        voz: 'Toma un papel y haz dos columnas. En una, lo que pasó. En la otra, lo que te dices sobre lo que pasó.',
        pantalla: 'Lo que pasó | Lo que me digo',
      },
      {
        segundos: '22 a 30 s',
        voz: '«Tuve que cerrar» va en la primera. «Ya no sirvo para esto» va en la segunda. (pausa) Léelas por separado.',
        pantalla: 'Léelas por separado',
      },
      {
        segundos: '30 a 36 s',
        voz: 'Después escoge una sola cosa para hoy. Pequeña, de las que se terminan antes de la cena.',
        pantalla: 'Una cosa para hoy',
      },
      {
        segundos: '36 a 44 s',
        voz: 'Y si pesa demasiado, cuéntaselo hoy a alguien de confianza o busca ayuda profesional. No tienes que llevarlo a solas.',
        pantalla: 'Habla con alguien hoy',
      },
    ],
    carrusel: [
      'Para los días en que cuesta confiar en el propio criterio.',
      'Escribe una decisión que tomaste bien este mes. Vale una pequeña: llamar, descansar, decir que no.',
      '¿Cómo la tomaste? ¿Habías dormido? ¿Lo hablaste con alguien? ¿Te diste tiempo?',
      'Ahí hay un criterio que sigue funcionando.',
      'Úsalo en la próxima. Si te piden decidir ya, puedes contestar: «Te respondo mañana».',
      'Guarda esto para un día difícil. Si el peso es mucho, habla con alguien de confianza o busca ayuda profesional. Si hay peligro, llama ahora a la línea de emergencias de tu país.',
    ],
    correo: {
      asunto: 'Tres cosas que hoy cuidaste',
      cuerpo: `Hola:

Hoy no te escribo para ofrecerte nada.

Cuando algo se cae en el negocio, la atención se va toda para allá. Es natural. Y a veces deja por fuera lo que sigue en pie.

Te propongo algo para esta noche. Siéntate en la cocina con una hoja y escribe tres cosas que hoy cuidaste. Una llamada que contestaste. Una comida. Un sobre que abriste, aunque diera miedo.

Luego lee la lista como si la hubiera escrito alguien a quien quieres. ¿Qué le dirías a esa persona? Fíjate si te hablas igual.

Si estos días pesan demasiado, cuéntaselo a alguien de confianza o busca ayuda profesional. Y si hay peligro, llama ahora a la línea de emergencias de tu país.

Norman`,
    },
    respuestas: [
      {
        dice: '«Quiero entrar ya. Consigo la plata prestada.»',
        responder: '«Gracias por la confianza. No te voy a recibir así. Esto no debería costarte una deuda. Quédate por ahora con el contenido abierto y cuida lo básico: la casa, el sueño, la comida. Cuando haya estabilidad, conversamos. La puerta no se cierra.»',
      },
      {
        dice: '«Necesito que esto me funcione rápido.»',
        responder: '«Entiendo la prisa. Sería injusto decirte que esto resuelve una situación económica, y menos en poco tiempo. ¿Qué es lo que tiene fecha esta semana? Eso va primero, y vale la pena hablarlo con alguien que conozca del tema. Hoy no tienes que decidir nada con nosotros.»',
      },
      {
        dice: '«Ya no le creo a nadie que ofrezca ayuda.»',
        responder: '«Tiene sentido que lo mires con cuidado. No te voy a pedir que me creas ni te voy a vender nada. El contenido abierto está ahí: tomas lo que te sirva y dejas lo demás. ¿Tienes cerca a alguien en quien sí confíes para hablar de esto?»',
      },
      {
        dice: '«Me da vergüenza contar lo que me pasó.»',
        responder: '«No tienes que contármelo. Puedes quedarte con lo que quieras decir hoy, y hasta ahí llegamos. Si algún día lo hablas, empieza por una persona que te escuche sin arreglarte la vida. Y te pregunto con cariño: ¿tienes compañía estos días? Si sientes que corres peligro, paramos aquí y buscamos ayuda profesional o la línea de emergencias de tu país ahora mismo.»',
      },
    ],
  },
  {
    nombre: 'Quien sabe que da para más',
    ganchos: [
      '¿Cuántos archivos tuyos se llaman «versión final 3»?',
      'La idea lleva meses guardada en las notas del teléfono.',
      '«Cuando tenga más tiempo» también es una decisión.',
      'Mostrar algo sencillo cuesta más que imaginar algo perfecto.',
      '¿Con qué proyecto te quedarías si solo pudieras tener uno?',
      'Cuaderno nuevo. Tres páginas escritas. Y luego, otro cuaderno.',
    ],
    video: [
      {
        segundos: '0 a 5 s',
        voz: 'Abre las notas del teléfono. Busca la idea más vieja que todavía te gusta.',
        pantalla: 'Tu idea más vieja',
      },
      {
        segundos: '5 a 13 s',
        voz: '¿Qué pasó con ella? Muchas veces iba bien, hasta que tocó mostrarla. Y ahí apareció otra idea, más nueva y más cómoda.',
        pantalla: 'Hasta que tocó mostrarla',
      },
      {
        segundos: '13 a 21 s',
        voz: 'Fíjate en ese momento. ¿Qué pensaste? «Le falta.» «¿Quién soy yo para esto?» «Primero hago otro curso.»',
        pantalla: '¿Qué pensaste ahí?',
      },
      {
        segundos: '21 a 30 s',
        voz: 'Ese pensamiento cambió el plan sin avisar. La próxima vez que llegue, escríbelo… y sigue quince minutos más con lo mismo.',
        pantalla: 'Quince minutos más',
      },
      {
        segundos: '30 a 35 s',
        voz: 'Mañana, otros quince. Sin anunciarlo y sin dejar tu trabajo.',
        pantalla: 'Mañana, otros quince',
      },
      {
        segundos: '35 a 41 s',
        voz: 'Si quieres un lugar para empezar, está El Despertar. Es la puerta de entrada a Polaris.',
        pantalla: 'Empieza por El Despertar',
      },
    ],
    carrusel: [
      'El borrador está casi listo. Falta enseñárselo a alguien.',
      'Ahí llegan frases conocidas: «Le falta un poco.» «Mejor empiezo de nuevo.»',
      'Escríbelas tal como suenan. En el papel se ven más pequeñas.',
      'Ahora haz memoria: un trabajo entregado, una mudanza, un favor difícil. Ya sabes cerrar cosas.',
      'Escoge un solo proyecto. Haz una versión de una página y escribe el nombre de quien la va a ver.',
      '¿Quieres una guía para dar el primer paso? Empieza por El Despertar.',
    ],
    correo: {
      asunto: 'La carpeta que lleva meses cerrada',
      cuerpo: `Hola:

Quien tiene muchas ideas suele tener una carpeta así. Un nombre, un dibujo a medias, una lista de pasos. La última vez que se abrió fue hace meses.

Ábrela hoy, cinco minutos. Solo para ver en qué punto quedó.

Luego contesta en una línea: ¿qué estaba a punto de pasar? Tal vez tocaba enseñarla, pedir una opinión o ponerle fecha. Recuerda qué pensaste justo ahí. Es probable que ya conozcas esa frase de otros proyectos.

Si todavía te importa, escoge el paso más pequeño que quepa esta semana. Uno solo. Las demás ideas pueden esperar en otra hoja.

Y si quieres empezar con una guía, El Despertar es la puerta de entrada a Polaris. Lo encuentras en el enlace, para cuando tenga sentido para ti.

Norman`,
    },
    respuestas: [
      {
        dice: '«He comprado muchos cursos y no termino ninguno.»',
        responder: '«Gracias por decirlo así de claro. Entonces no compres otro todavía. Escoge uno de los que ya tienes y termina una sola lección esta semana. Fíjate en qué momento te dan ganas de dejarla y qué piensas ahí. Si después de eso quieres entrar a El Despertar, vas a llegar sabiendo qué buscas.»',
      },
      {
        dice: '«¿Con esto voy a poder dejar mi trabajo?»',
        responder: '«No te lo puedo prometer, y tampoco te sugiero dejarlo por entrar aquí. El Despertar es un primer paso para mirar cómo piensas y cómo decides. Tu trabajo puede seguir mientras avanzas en algo propio, a un paso que puedas sostener. ¿Qué te gustaría haber terminado, aunque todo lo demás siguiera igual?»',
      },
      {
        dice: '«Prefiero una llamada con Norman de una vez.»',
        responder: '«Te entiendo. Una pregunta para orientarte bien: ¿ya tienes un negocio en marcha? Si es así, miramos la llamada. Si todavía es una idea o un proyecto que empieza, la mentoría uno a uno no es lo que más te va a servir ahora. El Despertar está pensado para ese comienzo.»',
      },
      {
        dice: '«Me gusta, pero ahora no me alcanza.»',
        responder: '«Entonces lo dejamos para otro momento, con toda tranquilidad. No uses una tarjeta ni pidas prestado para esto. Mientras tanto, toma una idea que ya tengas y muéstrale una versión sencilla a alguien de confianza. Eso lo puedes hacer hoy. Y el contenido abierto sigue ahí para ti.»',
      },
    ],
  },
];
