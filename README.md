# MORAX'S DRIP | Catálogo digital

Showroom digital de streetwear premium. Sitio estático (HTML, CSS y JavaScript sin dependencias): no necesita instalar nada y se publica gratis en GitHub Pages.

## Estructura

```text
morax-drip/
├── index.html              Estructura de la página
├── css/styles.css          Identidad visual, diseño adaptable y animaciones
├── js/
│   ├── app.js              Arranque, navegación y enlaces de cada prenda
│   ├── catalog.js          Cuadrícula, filtros y ficha de cada prenda
│   └── viewer.js           Visor de giro, Frente/Espalda y ampliar fotos
├── data/
│   ├── products.json       TODAS las prendas (aquí se agrega y se edita)
│   ├── site.json           WhatsApp, lema y datos generales de la marca
│   └── demo-spin.json      Prenda de prueba del giro (se puede borrar)
├── assets/
│   ├── branding/           Tu logotipo y los iconos (favicon)
│   ├── fonts/              Tipografías alojadas en el proyecto (licencia OFL)
│   ├── products/<id>/      Una carpeta por prenda
│   └── demo-spin/          Fotos de la prenda de prueba (se pueden borrar)
├── robots.txt, sitemap.xml Para Google (ver "Publicar e indexar")
└── favicon.ico
```

## 1. Abrir el catálogo en tu computadora

El navegador no deja leer `data/products.json` si abres `index.html` con doble clic. Hay que abrirlo con un servidor local, y es muy fácil:

- **VS Code:** instala la extensión *Live Server*, clic derecho sobre `index.html` y **Open with Live Server**.
- **Python:** abre una terminal dentro de la carpeta `morax-drip` y ejecuta `python -m http.server 8000`. Luego entra a `http://localhost:8000`.

Para ver el giro funcionando con una prenda de ejemplo, agrega `?demo` a la dirección (`http://localhost:8000/?demo`). Esa prenda aparece primero en el catálogo. Arrástrala con el ratón, o con el dedo en el celular.

## 2. Dónde van las fotos y cómo se asocian a cada prenda

Cada prenda tiene una carpeta en `assets/products/` con el mismo nombre que su `id` en `products.json`:

```text
assets/products/hoodie-001/
├── cover.webp     Foto de la cuadrícula (normalmente igual al frente)
├── front.webp     Frente
├── back.webp      Espalda
└── spin/          (opcional) vistas del giro: 000.webp, 015.webp, ...
```

**Para reemplazar una foto de muestra:** copia tu foto con el mismo nombre encima de la de muestra (por ejemplo `front.webp`). No hay que tocar nada más.

Recomendaciones para las fotos:

- Formato **WebP**, proporción **4:5** vertical (por ejemplo 1600 × 2000 px), pesando menos de 250 KB. Puedes convertirlas gratis en squoosh.app.
- Todas las fotos de una misma prenda con el mismo encuadre, tamaño y fondo.
- Prenda centrada, con un poco de espacio alrededor.
- Sin espacios, acentos ni mayúsculas en los nombres de archivo.

## 3. Agregar una prenda

Abre `data/products.json`, copia un bloque `{ ... }` completo, pégalo con una coma después del anterior y cambia sus datos:

```json
{
  "id": "hoodie-005",
  "name": "Nombre de la prenda",
  "collection": "Drop 01",
  "category": "Sudaderas",
  "price": 699,
  "currency": "MXN",
  "colors": [{ "name": "Negro", "hex": "#161616" }],
  "sizes": ["S", "M", "L", "XL"],
  "available": true,
  "images": {
    "cover": "assets/products/hoodie-005/cover.webp",
    "front": "assets/products/hoodie-005/front.webp",
    "back": "assets/products/hoodie-005/back.webp"
  },
  "spin": { "enabled": false, "frames": [] }
}
```

- `id`: único, sin espacios ni acentos. Es también el nombre de su carpeta y su enlace (`index.html#prenda/hoodie-005`).
- `category`: los botones de filtro se crean solos con las categorías que existan.
- `available`: `true` o `false`. Si es `false`, la tarjeta dice **Agotado**.
- `price`: solo el número. Si lo dejas en `null`, se muestra "Precio por consulta".
- `description` (opcional): un texto corto que aparece en la ficha.
- Si el JSON tiene un error (una coma de más o de menos), la página lo avisa y no carga las prendas. Revisa que cada bloque termine con coma, menos el último.

Para **quitar** una prenda, borra su bloque de `products.json`.

### Colores con fotos propias

Si una prenda tiene varios colores y cada color tiene sus fotos, agrega `images` (y `spin`) dentro del color. Un ejemplo funcionando está en `tee-002`:

```json
"colors": [
  { "name": "Negro", "hex": "#161616" },
  {
    "name": "Blanco",
    "hex": "#f2f2f2",
    "images": {
      "cover": "assets/products/tee-002/blanco-cover.webp",
      "front": "assets/products/tee-002/blanco-front.webp",
      "back": "assets/products/tee-002/blanco-back.webp"
    },
    "spin": { "enabled": false, "frames": [] }
  }
]
```

El color que no lleve `images` usa las fotos generales de la prenda.

### Conjunto de 2 piezas

Un conjunto es un solo producto con `"pieces"` (ver `set-001`). La ficha muestra botones para ver cada pieza por separado, y el mensaje de WhatsApp pide el conjunto completo.

## 4. Giro de 360°

**Antes de activarlo**, la prenda solo muestra los botones **Frente** y **Espalda**, sin fingir un giro.

Convención de los nombres de archivo (el ángulo en grados, con tres dígitos):

| Ángulo | Vista |
|---|---|
| `000` | Frente (tu foto original) |
| `090` | Costado derecho de quien lleva puesta la prenda |
| `180` | Espalda (tu foto original) |
| `270` | Costado izquierdo de quien lleva puesta la prenda |

Arrastrar a la derecha aumenta el ángulo (0° → 90° → 180°). Si tus vistas intermedias salen con el giro en sentido contrario, renombra los ángulos de las vistas generadas (por ejemplo `090` ↔ `270`).

Cuando tengas las vistas de una prenda:

1. Guárdalas en `assets/products/<id>/spin/` como `000.webp`, `015.webp`, `030.webp`... Los ángulos no tienen que ir de 15 en 15; el visor acepta cualquier lista. Con **15° a 30°** entre vistas el giro se ve fluido. Con más espacio entre vistas se nota el salto.
2. Registra cada vista en `products.json` y cambia `enabled` a `true`:

```json
"spin": {
  "enabled": true,
  "frames": [
    { "angle": 0,   "src": "assets/products/hoodie-001/spin/000.webp" },
    { "angle": 15,  "src": "assets/products/hoodie-001/spin/015.webp" },
    { "angle": 30,  "src": "assets/products/hoodie-001/spin/030.webp" }
  ]
}
```

Las fotos originales de frente (`000`) y espalda (`180`) deben ser tus fotos reales, sin retocar. El visor necesita al menos 4 vistas; si hay menos, vuelve a mostrar Frente y Espalda.

**Revisión de las vistas generadas con IA**, antes de publicarlas:

- La forma de la prenda (largo, ancho, caída) es igual a la de las fotos originales.
- El color es el mismo en todas las vistas, sin cambios de tono.
- Los estampados, bordados y logos no cambian, no se deforman y no se inventan en las vistas laterales.
- Todas las vistas tienen el mismo tamaño, el mismo encuadre y la prenda en el mismo lugar. Si una vista se mueve, el giro "tiembla".
- Los costados son lisos, como tus prendas reales.

Si una vista sale mal, bórrala de la lista `frames`. El visor salta a la vista más cercana.

## 5. WhatsApp y datos de la marca

Se editan en `data/site.json`:

```json
{
  "whatsapp": "525614406755",
  "whatsappDisplay": "56 1440 6755",
  "slogan": "NO COPIES EL ESTILO. HAZ QUE EL ESTILO TE COPIE"
}
```

`whatsapp` va con lada de país (`52`) y los 10 dígitos, sin espacios ni signos. En cada ficha, el botón abre un mensaje ya escrito con el nombre de la prenda, el color y la talla que el cliente eligió.

## 6. Publicar en GitHub Pages

1. Crea un repositorio nuevo en GitHub (por ejemplo `morax-drip`).
2. Sube **el contenido** de la carpeta `morax-drip` (que `index.html` quede en la raíz del repositorio).
3. En el repositorio entra a **Settings → Pages**. En *Build and deployment* elige **Deploy from a branch**, rama **main** y carpeta **/ (root)**, y guarda.
4. En uno o dos minutos el sitio queda en `https://TU-USUARIO.github.io/NOMBRE-DEL-REPO/`.

Todas las rutas son relativas, así que funciona igual dentro de una carpeta del repositorio.

## 7. Aparecer en Google

Cuando ya tengas la dirección final:

1. En `sitemap.xml` y `robots.txt` cambia `https://TU-USUARIO.github.io/NOMBRE-DEL-REPO/` por tu dirección real.
2. En `index.html`, dentro de `<head>`, agrega `<link rel="canonical" href="TU-DIRECCION">`. También conviene agregar `<meta property="og:url" ...>` y una imagen para compartir en redes (`og:image` con dirección completa).
3. Entra a **Google Search Console** (search.google.com/search-console), agrega tu sitio como propiedad *Prefijo de URL* y verifícalo. La forma más fácil con GitHub Pages es el archivo HTML que Google te da: súbelo a la raíz del repositorio.
4. En Search Console: **Sitemaps → agrega `sitemap.xml`**, y en **Inspección de URL** pega tu dirección y pulsa **Solicitar indexación**.

Google tarda de unos días a un par de semanas en mostrar el sitio.

## Créditos

Tipografías: *UnifrakturCook* y *Manrope*, con licencia SIL Open Font License (ver `assets/fonts/`).
