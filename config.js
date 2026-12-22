/**
 * Configuración y contenido editorial de "El jardín que crece contigo".
 * Edita los textos aquí para personalizar el regalo sin tocar la lógica.
 * También puedes usar parámetros en la URL: ?para=Nombre&de=Remitente
 */
export const GARDEN_CONFIG = {
  recipient: 'alguien especial',
  sender: 'alguien que te quiere',
  goal: 21,
  dateLabel: '21 de marzo',

  // 24 mensajes breves y originales que aparecen al plantar cada flor (mínimo 21)
  messages: [
    'Hay presencias que vuelven más tibio el aire.',
    'Todo lo bueno empieza con un gesto pequeño.',
    'Qué fortuna coincidir en este tiempo contigo.',
    'Florecer también es aprender a ir a tu propio ritmo.',
    'Tu forma de mirar le da calma a los días largos.',
    'Gracias por la luz que dejas sin hacer ruido.',
    'La paciencia siempre encuentra tierra donde echar raíz.',
    'Hay personas que son primavera incluso en días grises.',
    'Cada paso tuyo, aunque sea discreto, vale mucho.',
    'Qué bonito ver cómo la ternura sigue abriendo camino.',
    'A veces basta un instante amable para cambiar la tarde.',
    'Que nunca te falte un lugar donde respirar tranquilo.',
    'Lo que se cuida con cariño tarda en crecer, pero dura más.',
    'Me alegra la claridad que traes cuando llegas.',
    'Ojalá te mires con la misma bondad con la que ves a los demás.',
    'Incluso en silencio, tu compañía hace bien.',
    'Hoy es buen día para agradecer lo que sigue brotando.',
    'Las cosas más verdaderas no necesitan prisa ni ruido.',
    'Qué regalo es poder celebrar tu existencia con calma.',
    'Hay luces pequeñas que alcanzan para iluminar todo un campo.',
    'Contigo, lo cotidiano también merece flores.',
    'Que esta estación te encuentre rodeado de paz y abrigo.',
    'Siempre hay un motivo nuevo para volver a abrir los pétalos.',
    'Gracias por ser refugio y comienzo al mismo tiempo.'
  ],

  // 12 mensajes tiernos al tocar una flor ya plantada
  flowerTapMessages: [
    'Esta flor guarda un gracias solo para ti.',
    'Sigue abriéndose despacito, igual que la tarde.',
    'Un poco más de luz para recordarte lo valioso que eres.',
    'Qué bonito volver a detenerse aquí un momento.',
    'Incluso ya florecida, agradece tu cuidado.',
    'Aquí queda un deseo silencioso de calma para ti.',
    'Un destello tibio para el resto de tu día.',
    'Las cosas queridas brillan más cuando se miran de cerca.',
    'Que siempre encuentres tiempo para cuidar lo que te hace bien.',
    'Otra pequeña señal de que eres muy querido.',
    'Esta luz amarilla es una forma sencilla de abrazarte.',
    'Florecer de nuevo también es parte del camino.'
  ],

  // Carta final que se abre suavemente al completar las 21 flores
  letter: {
    title: 'Para {nombre}',
    paragraphs: [
      'Dicen que el 21 de marzo se regalan flores amarillas para desear luz, abrigo y un nuevo comienzo. Más allá de la fecha, quise dejarte un pequeño rincón que pudieras sembrar a tu ritmo, sin prisa y sin ruido, como las cosas que de verdad se aprecian.',
      'Cada flor que acaba de abrirse en este campo representa algo sencillo que vale la pena recordar: la calma que llevas contigo, los detalles pequeños que casi nadie nota y la forma tan genuina en la que haces más amables los días de quienes te rodean.',
      'Ojalá en esta primavera te regales también un poco de la paciencia y la ternura que sueles ofrecer. No todo tiene que resolverse hoy ni florecer al mismo tiempo; basta con cuidar el paso presente y dejar que el sol haga lo suyo.',
      'Cuando sientas que la tarde se alarga demasiado o que el camino se vuelve cuesta arriba, vuelve aquí un instante. Recuerda que hay luz pensada para ti y motivos sinceros para celebrar quién eres.',
      'Gracias por existir, por permanecer y por crecer incluso en las temporadas quietas. Este jardín entero es una manera sencilla de decirte que tu vida merece flores hoy y todos los días.'
    ],
    closing: 'Con cariño,',
    signature: '{remitente}'
  }
};
