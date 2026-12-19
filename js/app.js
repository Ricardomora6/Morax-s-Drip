/* ==========================================================================
   app.js - arranque y navegación
   - Carga data/site.json y data/products.json (rutas relativas: funciona en
     GitHub Pages aunque el sitio esté dentro de una carpeta del repositorio).
   - Cada prenda tiene su propio enlace: index.html#prenda/hoodie-001
   - Para probar el giro con una prenda de ejemplo: index.html?demo
   ========================================================================== */
import { createCatalog, whatsappLink } from "./catalog.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

async function getJSON(path) {
  const res = await fetch(new URL(path, document.baseURI), { cache: "no-cache" });
  if (!res.ok) throw new Error(`${path} respondió ${res.status}`);
  return res.json();
}

function applySite(site) {
  const map = {
    slogan: site.slogan,
    brand: site.brand,
    established: site.established,
    phone: site.whatsappDisplay || site.whatsapp,
  };
  $$("[data-site]").forEach((el) => {
    const v = map[el.dataset.site];
    if (!v) return;
    if (el.dataset.site === "slogan") {
      // el lema se parte en líneas después de cada punto
      el.replaceChildren(
        ...v.split(/(?<=\.)\s+/).flatMap((line, i) => (i ? [document.createElement("br"), line] : [line]))
      );
    } else {
      el.textContent = v;
    }
  });
  const general = "Hola, vi el catálogo de MORAX'S DRIP y quiero información.";
  $$("[data-wa]").forEach((a) => (a.href = whatsappLink(site.whatsapp, general)));
}

function showError(err) {
  const box = $("#load-error");
  const local = location.protocol === "file:";
  box.innerHTML = local
    ? `<strong>Abre el catálogo desde un servidor local.</strong><br>Los navegadores no dejan leer <code>data/products.json</code> al abrir el archivo con doble clic. Usa la extensión Live Server de VS Code o ejecuta <code>python -m http.server</code> dentro de la carpeta y abre <code>http://localhost:8000</code>. Los pasos están en el README.`
    : `<strong>No se pudo cargar el catálogo.</strong><br>Revisa que existan <code>data/products.json</code> y <code>data/site.json</code> y que el JSON no tenga errores de comas o comillas.`;
  box.hidden = false;
  $("#count").textContent = "";
  console.error("[MORAX]", err);
}

function setupNavigation() {
  const topbar = $("#topbar");
  const onScroll = () => topbar.classList.toggle("is-scrolled", window.scrollY > 24);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  const links = $$("[data-nav]", topbar);
  const sections = ["inicio", "catalogo", "contacto"].map((id) => document.getElementById(id));
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        links.forEach((a) => a.classList.toggle("is-current", a.dataset.nav === en.target.id));
      });
    },
    { rootMargin: "-45% 0px -50% 0px" }
  );
  sections.forEach((s) => s && io.observe(s));
}

async function init() {
  setupNavigation();

  let site;
  let products;
  try {
    [site, products] = await Promise.all([getJSON("data/site.json"), getJSON("data/products.json")]);
    if (!Array.isArray(products)) throw new Error("products.json debe ser una lista []");
    if (new URLSearchParams(location.search).has("demo")) {
      products = [await getJSON("data/demo-spin.json"), ...products];
    }
  } catch (err) {
    showError(err);
    return;
  }
  applySite(site);

  // ----- Rutas de la ficha: #prenda/<id> -----
  let cameFromApp = false; // true si la ficha se abrió navegando dentro del sitio

  const catalog = createCatalog({
    products,
    site,
    go(id) {
      history.replaceState(null, "", `#prenda/${encodeURIComponent(id)}`);
      route(false);
    },
    requestClose() {
      if (cameFromApp) {
        history.back();
      } else {
        history.replaceState(null, "", `${location.pathname}${location.search}#catalogo`);
        route(false);
      }
    },
  });

  function route(fromHashChange) {
    const m = location.hash.match(/^#prenda\/(.+)$/);
    if (m) {
      if (fromHashChange) cameFromApp = true;
      catalog.open(decodeURIComponent(m[1]));
    } else {
      cameFromApp = false;
      catalog.close();
    }
  }

  window.addEventListener("hashchange", () => route(true));
  route(false);
}

init();
