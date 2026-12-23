/**
 * Frases de crisis (suicidio, autolesión) sobre texto en minúsculas y sin acentos.
 * Una sola lista para el buscador y el internista: ampliarla en uno y olvidar el
 * otro dejaba pasar «quiero suicidarme». Ante la duda, mostrar ayuda.
 */
export const CRISIS =
  /suicid|matarme|me (quiero|voy a) matar|morirme|quiero morir|ganas de morir|quitarme la vida|acabar con (mi vida|todo)|hacerme dano|lastimarme|cortarme|me corto (cuando|los? braz|las? pierna|la piel|para)|autolesion|no quiero (vivir|seguir viviendo|existir)|sentido a (la|mi) vida/;
