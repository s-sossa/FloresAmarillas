# El jardín que crece contigo

Una experiencia web poética e interactiva pensada para el **21 de marzo** (Día de las Flores Amarillas). Comienza como un campo al atardecer que se llena de girasoles, margaritas y tulipanes amarillos con cada toque o pulsación. Al plantar las **21 flores**, el jardín se reúne formando un **corazón**, el cielo cae suavemente hacia la noche con luciérnagas y se abre una carta personalizada.

Funciona completamente en el navegador con HTML, CSS y JavaScript (ES Modules), sin dependencias externas, sin imágenes externas y sin CDNs.

---

## Cómo probarlo localmente

Al usar ES Modules (`type="module"`), el navegador requiere servir los archivos mediante HTTP local en lugar de abrir `index.html` con `file://`.

### Opción 1: Python
Desde la carpeta raíz del proyecto:

```bash
python -m http.server 8000
```

Después abre `http://localhost:8000` en tu navegador.

### Opción 2: Extensión Live Server (VS Code)
Abre la carpeta del proyecto en VS Code, haz clic derecho en `index.html` y selecciona **Open with Live Server**.

---

## Cómo personalizarlo

### 1. Personalizar desde `config.js`
Abre [config.js](./config.js) y edita `GARDEN_CONFIG`:

- `recipient`: nombre por defecto de quien recibe el regalo.
- `sender`: nombre por defecto de quien lo envía.
- `goal`: cantidad de flores para activar el final (por defecto `21`).
- `dateLabel`: etiqueta de la fecha (por defecto `"21 de marzo"`).
- `messages`: lista de mensajes breves que aparecen al plantar cada flor (incluye 24 mensajes originales; se recomiendan al menos tantos como `goal`).
- `flowerTapMessages`: mensajes breves que aparecen al tocar una flor ya plantada.
- `letter`: objeto con `title`, `paragraphs`, `closing` y `signature`. Puedes usar `{nombre}` y `{remitente}` como marcadores de posición.

### 2. Personalizar mediante la URL
También puedes compartir un enlace personalizado sin editar ningún archivo:

```text
https://tu-usuario.github.io/tu-repositorio/?para=Valeria&de=Mateo
```

- `para`: nombre de la persona destinataria (opcional; recorta espacios y limita longitud).
- `de`: nombre de quien dedica el jardín (opcional).

Por seguridad, ambos valores se insertan únicamente como **texto plano** (mediante `textContent`, nunca como HTML), por lo que no se ejecuta código ni se inyectan etiquetas.

---

## Estructura del proyecto

```text
.
├── index.html      # Estructura semántica y accesible de la aplicación
├── styles.css      # Estilos mobile-first, glassmorphism sutil y diseño de la carta
├── config.js       # Textos, mensajes y carta personalizable
├── flowers.js      # Dibujo procedural de girasoles, margaritas y tulipanes + sprites
├── scene.js        # Escena Canvas 2D: cielo atardecer/noche, colinas, viento y luciérnagas
├── main.js         # Interacción, audio ambiental Web Audio, compartir y lógica del final
└── README.md       # Guía de uso y publicación
```

---

## Cómo publicarlo en GitHub Pages

Todos los enlaces de la aplicación usan rutas relativas (`./styles.css`, `./main.js`, etc.), por lo que funciona directamente en subrutas de GitHub Pages:

1. Crea un repositorio en GitHub y sube los archivos de la raíz del proyecto (`index.html`, `styles.css`, `config.js`, `flowers.js`, `scene.js`, `main.js`, `README.md`).
2. Entra en **Settings** → **Pages** dentro de tu repositorio.
3. En **Source**, selecciona **Deploy from a branch**.
4. Elige la rama principal (por ejemplo `main`) y la carpeta `/ (root)`, luego haz clic en **Save**.
5. Espera uno o dos minutos y abre la URL publicada. Puedes añadir `?para=Nombre&de=TuNombre` al final para compartirlo.

---

## Accesibilidad, teclado y audio

- **Teclado**: con el jardín enfocado (`#garden-canvas`), usa las **flechas** para mover el cursor dorado, **Enter** o **Espacio** para plantar una flor o iluminar una ya plantada, **Tab** para navegar por los botones (`Reiniciar`, `Silenciar`, `Compartir`) y **Escape** para cerrar la carta.
- **Lectores de pantalla**: incluye etiquetas ARIA claras, contador y mensajes con `aria-live="polite"`, ayuda invisible `.sr-only` y modal con `role="dialog"` y `aria-modal="true"`.
- **Sonido apagado por defecto**: no se crea ningún `AudioContext` ni se reproduce audio hasta que el usuario activa el botón **Silenciar**, respetando las políticas de autoplay del navegador.
- **Movimiento reducido**: respeta la preferencia del sistema `prefers-reduced-motion: reduce`, atenuando transiciones, viento y partículas para una experiencia más serena.
