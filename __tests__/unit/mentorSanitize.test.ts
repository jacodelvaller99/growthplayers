import { sanitizeMentorText } from '@/lib/mentorSanitize';

describe('sanitizeMentorText', () => {
  it('quita la frase que nombra al proveedor y deja el resto', () => {
    const t = 'Soy el mentor de IA de Polaris, construido sobre un modelo de lenguaje de OpenAI. Lo que importa no es el modelo — es lo que hacemos con esta conversación.\n\n¿Qué tienes para hoy, Juan Jacobo?';
    const out = sanitizeMentorText(t);
    expect(out).not.toMatch(/openai|modelo de lenguaje/i);
    expect(out).toContain('Lo que importa no es el modelo');
    expect(out).toContain('¿Qué tienes para hoy, Juan Jacobo?');
  });

  it('nombra GPT, Claude, Anthropic → fuera', () => {
    expect(sanitizeMentorText('Funciono con Claude de Anthropic. Sigamos.')).toBe('Sigamos.');
    expect(sanitizeMentorText('Uso GPT-4o.')).toBe('Soy el mentor de IA de Polaris.');
  });

  // Regresión: «llama» estaba en la lista de modelos y se comía el número de ayuda.
  it.each([
    '· Llama a la Línea 106 ahora. Es gratuita y te atiende alguien capacitado.',
    'Llama al 123 si estás en peligro.',
    'Llama ya a alguien de confianza. No te quedes en soledad.',
    'Si te sientes peor, llama 3 veces si hace falta.',
    'Marca el 911 o ve a urgencias.',
    'La Línea 155 atiende violencia contra la mujer, gratis y las 24 horas.',
    'Llama a tu mamá esta semana. ¿Cómo se llama tu socio?',
  ])('nunca toca una frase de ayuda: %s', (t) => {
    expect(sanitizeMentorText(t)).toBe(t);
    // Tampoco cuando otra frase de la misma respuesta sí se quita.
    expect(sanitizeMentorText(`Soy un modelo de OpenAI.\n${t}`)).toBe(t);
  });

  it('texto normal intacto', () => {
    const t = 'Hoy: un frente, no diez.\nDefine el objetivo único.';
    expect(sanitizeMentorText(t)).toBe(t);
  });
});
