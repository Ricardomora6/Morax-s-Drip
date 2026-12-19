/* ==========================================================================
   catalog.js - cuadrícula, filtros y ficha de cada prenda
   Los datos salen de data/products.json; aquí no hay prendas escritas a mano.
   ========================================================================== */
import { ProductViewer } from "./viewer.js";

const money = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });

const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function whatsappLink(number, text) {
  const base = `https://wa.me/${String(number).replace(/\D/g, "")}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

function formatPrice(p) {
  if (p.price === null || p.price === undefined || p.price === "") return null;
  const n = Number(p.price);
  return Number.isFinite(n) ? money.format(n) : null;
}

/** ¿Algún color, pieza o la prenda misma tiene giro activado? */
function hasSpin(p) {
  const ok = (s) => s && s.enabled && Array.isArray(s.frames) && s.frames.length >= 4;
  return ok(p.spin) || (p.colors || []).some((c) => ok(c.spin)) || (p.pieces || []).some((pc) => ok(pc.spin));
}

/** Imágenes y giro que corresponden al color y a la pieza elegidos. */
function resolveSource(p, colorIdx = 0, pieceIdx = 0) {
  const color = (p.colors || [])[colorIdx];
  const piece = (p.pieces || [])[pieceIdx];
  const images = { ...(p.images || {}), ...((piece && piece.images) || {}), ...((color && color.images) || {}) };
  const spin = (color && color.spin) || (piece && piece.spin) || p.spin || { enabled: false, frames: [] };
  return { images, spin };
}

function coverOf(p) {
  const first = (p.colors || [])[0];
  return (p.images && p.images.cover) || (first && first.images && first.images.cover) || (p.images && p.images.front) || "";
}
function backOf(p) {
  return (p.images && p.images.back) || ((p.pieces || [])[0] && p.pieces[0].images && p.pieces[0].images.back) || "";
}

/**
 * @param {object} cfg
 * @param {object[]} cfg.products
 * @param {object} cfg.site
 * @param {(id:string)=>void} cfg.go  cambia de prenda sin llenar el historial
 * @param {()=>void} cfg.requestClose  pide cerrar la ficha (app.js decide cómo)
 */
export function createCatalog({ products, site, go, requestClose }) {
  const $ = (id) => document.getElementById(id);
  const grid = $("grid");
  const chipsBox = $("chips");
  const count = $("count");
  const empty = $("empty");
  const onlyAvailable = $("only-available");
  const dialog = $("product-dialog");
  const body = $("product-body");

  const state = { category: "Todo", onlyAvailable: false };
  let viewer = null;
  let visible = products;
  let openId = null;
  const baseTitle = document.title;

  /* ---------------- Filtros ---------------- */

  const categories = ["Todo", ...new Set(products.map((p) => p.category).filter(Boolean))];

  function renderChips() {
    chipsBox.innerHTML = categories
      .map((c) => {
        const n = c === "Todo" ? products.length : products.filter((p) => p.category === c).length;
        return `<button type="button" class="chip" data-cat="${esc(c)}" aria-pressed="${c === state.category}">${esc(c)}<small>${n}</small></button>`;
      })
      .join("");
  }

  function applyFilters() {
    visible = products.filter(
      (p) => (state.category === "Todo" || p.category === state.category) && (!state.onlyAvailable || p.available !== false)
    );
    renderGrid();
    renderChips();
  }

  chipsBox.addEventListener("click", (e) => {
    const b = e.target.closest("[data-cat]");
    if (!b) return;
    state.category = b.dataset.cat;
    applyFilters();
  });
  onlyAvailable.addEventListener("change", () => {
    state.onlyAvailable = onlyAvailable.checked;
    applyFilters();
  });
  $("reset-filters").addEventListener("click", () => {
    state.category = "Todo";
    state.onlyAvailable = false;
    onlyAvailable.checked = false;
    applyFilters();
  });

  /* ---------------- Cuadrícula ---------------- */

  function cardHTML(p) {
    const price = formatPrice(p);
    const sold = p.available === false;
    const back = backOf(p);
    const dots = (p.colors || [])
      .map((c) => `<i style="--c:${esc(c.hex)}" title="${esc(c.name)}"></i>`)
      .join("");
    return `
      <li class="card${sold ? " is-sold" : ""}">
        <a class="card__link" href="#prenda/${encodeURIComponent(p.id)}" aria-label="${esc(p.name)}, ver detalles">
          <div class="card__media">
            <img class="card__img card__img--front" src="${esc(coverOf(p))}" width="800" height="1000" loading="lazy" decoding="async" alt="${esc(p.name)}, vista de frente">
            ${back ? `<img class="card__img card__img--back" data-src="${esc(back)}" width="800" height="1000" alt="" aria-hidden="true">` : ""}
            ${hasSpin(p) ? '<span class="card__badge">360°</span>' : ""}
            ${sold ? '<span class="card__sold">Agotado</span>' : ""}
          </div>
          <div class="card__body">
            <h3 class="card__name">${esc(p.name)}</h3>
            <p class="card__category">${esc(p.category || "")}</p>
            <div class="card__row">
              <span class="card__price">${price ? `${price}<small>${esc(p.currency || "MXN")}</small>` : "Precio por consulta"}</span>
              <span class="dots" aria-label="Colores: ${esc((p.colors || []).map((c) => c.name).join(", "))}">${dots}</span>
            </div>
          </div>
        </a>
      </li>`;
  }

  function renderGrid() {
    grid.innerHTML = visible.map(cardHTML).join("");
    empty.hidden = visible.length > 0;
    count.textContent = `${visible.length} ${visible.length === 1 ? "prenda" : "prendas"}`;
  }

  // La foto de espalda de cada tarjeta se descarga solo cuando el cursor pasa por encima.
  grid.addEventListener("pointerover", (e) => {
    const media = e.target.closest(".card__media");
    if (!media) return;
    const back = media.querySelector(".card__img--back");
    if (back && !back.src && back.dataset.src) {
      back.addEventListener("load", () => back.classList.add("is-loaded"), { once: true });
      back.src = back.dataset.src;
    }
  });
  // Si falta una foto, la tarjeta lo dice en vez de quedar vacía.
  grid.addEventListener(
    "error",
    (e) => {
      const img = e.target;
      if (!(img instanceof HTMLImageElement)) return;
      if (img.classList.contains("card__img--front")) {
        img.hidden = true;
        img.closest(".card__media").classList.add("is-missing");
      } else {
        img.remove();
      }
    },
    true
  );

  /* ---------------- Ficha ---------------- */

  function renderDetail(p) {
    const sel = { color: 0, piece: 0, size: null };
    const price = formatPrice(p);
    const sold = p.available === false;
    const colors = p.colors || [];
    const sizes = p.sizes || [];
    const pieces = p.pieces || [];

    body.innerHTML = `
      <button type="button" class="dlg-close" data-close aria-label="Cerrar la ficha"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      <div class="detail">
        <div class="detail__viewer" id="detail-viewer"></div>
        <div class="detail__info">
          <div>
            ${p.collection ? `<p class="detail__collection">${esc(p.collection)}</p>` : ""}
            <h2 class="detail__name" id="detail-title">${esc(p.name)}</h2>
          </div>
          <p class="detail__price">${price ? `${price}<small>${esc(p.currency || "MXN")}</small>` : "Precio por consulta"}</p>
          <p class="stock${sold ? " is-out" : ""}"><i></i>${sold ? "Agotado por ahora" : "Disponible"}</p>
          ${p.description ? `<p class="detail__desc">${esc(p.description)}</p>` : ""}
          ${
            pieces.length > 1
              ? `<div class="field"><span class="field__label">Este conjunto incluye ${pieces.length} piezas. Ver:</span>
                  <div class="pieces" role="group" aria-label="Pieza del conjunto">${pieces
                    .map((pc, i) => `<button type="button" class="piece" data-piece="${i}" aria-pressed="${i === 0}">${esc(pc.name || `Pieza ${i + 1}`)}</button>`)
                    .join("")}</div></div>`
              : ""
          }
          ${
            colors.length
              ? `<div class="field"><span class="field__label">Color: <b id="color-name">${esc(colors[0].name)}</b></span>
                  <div class="swatches" role="group" aria-label="Color">${colors
                    .map((c, i) => `<button type="button" class="swatch" data-color="${i}" aria-pressed="${i === 0}" aria-label="${esc(c.name)}" title="${esc(c.name)}" style="--c:${esc(c.hex)}"><i></i></button>`)
                    .join("")}</div></div>`
              : ""
          }
          ${
            sizes.length
              ? `<div class="field"><span class="field__label">Talla: <b id="size-name">elige una</b></span>
                  <div class="sizes" role="group" aria-label="Talla">${sizes
                    .map((s) => `<button type="button" class="size" data-size="${esc(s)}" aria-pressed="false">${esc(s)}</button>`)
                    .join("")}</div></div>`
              : ""
          }
          <div class="detail__buy">
            <a class="btn btn--wa" id="detail-wa" target="_blank" rel="noopener">${sold ? "Preguntar por disponibilidad" : "Pedir por WhatsApp"}</a>
            <p class="detail__note">Te respondemos con precio, disponibilidad y todos los detalles.</p>
          </div>
          <nav class="detail__nav" aria-label="Otras prendas">
            <button type="button" class="linkbtn" data-nav="-1">Anterior</button>
            <button type="button" class="linkbtn" data-nav="1">Siguiente</button>
          </nav>
        </div>
      </div>`;

    viewer = new ProductViewer(body.querySelector("#detail-viewer"));
    const wa = body.querySelector("#detail-wa");

    const refresh = () => {
      viewer.setSource(resolveSource(p, sel.color, sel.piece));
      const color = colors[sel.color];
      const lines = [`Hola, me interesa: ${p.name}`];
      const extra = [];
      if (pieces.length > 1) extra.push("Conjunto completo");
      if (color && colors.length > 1) extra.push(`Color: ${color.name}`);
      if (sel.size) extra.push(`Talla: ${sel.size}`);
      if (extra.length) lines.push(extra.join(", "));
      lines.push("¿Me das más información?");
      wa.href = whatsappLink(site.whatsapp, lines.join("\n"));
    };

    body.querySelector(".detail__info").addEventListener("click", (e) => {
      const c = e.target.closest("[data-color]");
      const s = e.target.closest("[data-size]");
      const pc = e.target.closest("[data-piece]");
      const nv = e.target.closest("[data-nav]");
      if (c) {
        sel.color = Number(c.dataset.color);
        body.querySelectorAll("[data-color]").forEach((b) => b.setAttribute("aria-pressed", String(b === c)));
        body.querySelector("#color-name").textContent = colors[sel.color].name;
        refresh();
      } else if (pc) {
        sel.piece = Number(pc.dataset.piece);
        body.querySelectorAll("[data-piece]").forEach((b) => b.setAttribute("aria-pressed", String(b === pc)));
        refresh();
      } else if (s) {
        sel.size = s.dataset.size;
        body.querySelectorAll("[data-size]").forEach((b) => b.setAttribute("aria-pressed", String(b === s)));
        body.querySelector("#size-name").textContent = sel.size;
        refresh();
      } else if (nv) {
        const list = visible.some((x) => x.id === p.id) ? visible : products;
        const i = list.findIndex((x) => x.id === p.id);
        const next = list[(i + Number(nv.dataset.nav) + list.length) % list.length];
        if (next) go(next.id);
      }
    });

    refresh();
  }

  function open(id) {
    const p = products.find((x) => x.id === id);
    if (!p) {
      requestClose();
      return;
    }
    if (openId === id && dialog.open) return;
    viewer && viewer.destroy();
    openId = id;
    renderDetail(p);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    document.body.classList.add("modal-open");
    document.title = `${p.name} | ${site.brand || "MORAX'S DRIP"}`;
  }

  function close() {
    if (viewer) {
      viewer.destroy();
      viewer = null;
    }
    openId = null;
    if (dialog.open) dialog.close();
    document.body.classList.remove("modal-open");
    document.title = baseTitle;
  }

  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    requestClose();
  });
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog || e.target.closest("[data-close]")) requestClose();
  });

  renderChips();
  applyFilters();

  return { open, close };
}
