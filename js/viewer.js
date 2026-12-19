/* ==========================================================================
   viewer.js - visor de prendas

   Dos modos:
   - "spin": secuencia de imágenes con ángulo (000.webp, 015.webp, ...).
             Se gira arrastrando con ratón o dedo; el sentido sigue el movimiento.
   - "flat": solo frente y espalda, con botones. No finge un giro.

   Convención de ángulos: 0° = frente, 180° = espalda.
   Arrastrar hacia la DERECHA aumenta el ángulo (0° -> 90° -> 180°).
   90° = costado derecho de quien lleva puesta la prenda.
   270° = costado izquierdo.
   ========================================================================== */

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mod360 = (a) => ((a % 360) + 360) % 360;
/** Diferencia con signo y por el camino más corto: a - b, en (-180, 180]. */
const angDiff = (a, b) => {
  const d = mod360(a - b);
  return d > 180 ? d - 360 : d;
};
const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const ICON_ZOOM =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21M10.5 8v5M8 10.5h5"/></svg>';
const ICON_LEFT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7"/></svg>';
const ICON_RIGHT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';

/* ======================================================================
   Visor
   ====================================================================== */
export class ProductViewer {
  /**
   * @param {HTMLElement} root  contenedor donde se construye el visor
   */
  constructor(root) {
    this.root = root;
    root.innerHTML = `
      <div class="viewer" data-mode="flat">
        <div class="viewer__stage" tabindex="0" role="group" aria-label="Visor de la prenda. Usa las flechas para girar y Enter para ampliar.">
          <div class="viewer__frames"></div>
          <div class="viewer__missing" hidden>Foto próximamente</div>
          <div class="viewer__chip viewer__angle spin-only" hidden aria-hidden="true">000°</div>
          <div class="viewer__chip viewer__hint spin-only" hidden>Arrastra para girar</div>
          <div class="viewer__loading" hidden><span><i></i></span><b>Cargando vistas</b></div>
        </div>
        <div class="viewer__bar">
          <div class="viewer__left">
            <div class="seg" role="group" aria-label="Vista de la prenda">
              <button type="button" data-side="front" aria-pressed="true">Frente</button>
              <button type="button" data-side="back" aria-pressed="false">Espalda</button>
            </div>
            <div class="seg spin-only" role="group" aria-label="Girar">
              <button type="button" data-step="-1" aria-label="Girar a la izquierda">${ICON_LEFT}</button>
              <button type="button" data-step="1" aria-label="Girar a la derecha">${ICON_RIGHT}</button>
            </div>
          </div>
          <button type="button" class="tool" data-zoom>${ICON_ZOOM}<span>Ampliar</span></button>
        </div>
      </div>`;

    this.el = root.querySelector(".viewer");
    this.stage = root.querySelector(".viewer__stage");
    this.framesBox = root.querySelector(".viewer__frames");
    this.missing = root.querySelector(".viewer__missing");
    this.angleChip = root.querySelector(".viewer__angle");
    this.hint = root.querySelector(".viewer__hint");
    this.loading = root.querySelector(".viewer__loading");
    this.loadingBar = this.loading.querySelector("i");
    this.sideBtns = [...root.querySelectorAll("[data-side]")];

    this.frames = [];
    this.current = null;
    this.angle = 0;
    this.spin = false;
    this.ready = false;
    this.drag = null;
    this.raf = 0;
    this.images = {};
    this.token = 0;

    this.bind();
  }

  /* ---------------- API ---------------- */

  /**
   * @param {{images:{front?:string,back?:string,cover?:string}, spin?:{enabled:boolean,frames:{angle:number,src:string}[]}}} source
   */
  setSource(source) {
    this.clear();
    const token = ++this.token;
    const images = source.images || {};
    this.images = images;

    let frames = [];
    const spin = source.spin;
    if (spin && spin.enabled && Array.isArray(spin.frames)) {
      frames = spin.frames
        .filter((f) => f && f.src && Number.isFinite(Number(f.angle)))
        .map((f) => ({ angle: mod360(Number(f.angle)), src: f.src }))
        .sort((a, b) => a.angle - b.angle);
    }
    this.spin = frames.length >= 4;
    if (spin && spin.enabled && !this.spin) {
      console.warn("[MORAX] El giro está activado pero tiene menos de 4 vistas; se muestran Frente y Espalda.");
    }
    if (this.spin) this.checkCoverage(frames);

    if (!this.spin) {
      const front = images.front || images.cover;
      frames = [];
      if (front) frames.push({ angle: 0, src: front });
      if (images.back) frames.push({ angle: 180, src: images.back });
    }

    this.el.dataset.mode = this.spin ? "spin" : "flat";
    this.missing.hidden = frames.length > 0;
    this.sideBtns[0].disabled = frames.length === 0;
    this.sideBtns[1].disabled = this.spin ? false : !images.back;

    this.frames = frames.map((f) => {
      const img = document.createElement("img");
      img.className = "viewer__frame";
      img.alt = "";
      img.draggable = false;
      img.decoding = "async";
      this.framesBox.appendChild(img);
      return { ...f, el: img, loaded: false, failed: false };
    });

    this.angle = 0;
    this.ready = !this.spin; // el modo plano no necesita precarga completa
    this.loadFrames(token);
    this.render();
  }

  destroy() {
    this.clear();
    this.token++;
    this.root.innerHTML = "";
  }

  /** Abre la foto ampliada de frente o de espalda según el lado visible. */
  zoom() {
    const items = [];
    const front = this.images.front || this.images.cover;
    if (front) items.push({ label: "Frente", src: front });
    if (this.images.back) items.push({ label: "Espalda", src: this.images.back });
    if (!items.length) return;
    const side = this.currentSide();
    const index = side === "back" && items.length > 1 ? 1 : 0;
    openLightbox({ items, index });
  }

  /* ---------------- Carga ---------------- */

  loadFrames(token) {
    const total = this.frames.length;
    if (!total) return;
    let done = 0;

    const onDone = (f, ok) => {
      if (token !== this.token) return;
      f.loaded = ok;
      f.failed = !ok;
      done++;
      if (this.spin) {
        this.loading.hidden = done >= total;
        this.loadingBar.style.width = `${(done / total) * 100}%`;
      }
      this.render();
      if (done >= total) this.finishLoading();
    };

    const start = (f) => {
      f.el.onload = () => onDone(f, true);
      f.el.onerror = () => onDone(f, false);
      f.el.src = f.src;
    };

    if (this.spin) {
      this.loading.hidden = false;
      // primero el frente y la espalda; después el resto
      const byDist = (target) => [...this.frames].sort((a, b) => Math.abs(angDiff(a.angle, target)) - Math.abs(angDiff(b.angle, target)))[0];
      const first = [byDist(0), byDist(180)].filter((f, i, arr) => arr.indexOf(f) === i);
      const rest = this.frames.filter((f) => !first.includes(f));
      first.forEach(start);
      let launched = false;
      const launchRest = () => {
        if (launched) return;
        launched = true;
        rest.forEach(start);
      };
      first[0].el.addEventListener("load", launchRest, { once: true });
      first[0].el.addEventListener("error", launchRest, { once: true });
    } else {
      this.frames.forEach(start);
    }
  }

  finishLoading() {
    if (!this.spin) return;
    const ok = this.frames.filter((f) => f.loaded);
    if (ok.length < 4) {
      console.warn("[MORAX] No se pudieron cargar suficientes vistas del giro; se muestran Frente y Espalda.");
      this.spin = false;
      this.el.dataset.mode = "flat";
      return;
    }
    this.ready = true;
    this.hint.hidden = false;
    this.hint.classList.remove("is-hidden");
    this.angleChip.hidden = false;
    this.render();
  }

  checkCoverage(frames) {
    let maxGap = 0;
    for (let i = 0; i < frames.length; i++) {
      const next = frames[(i + 1) % frames.length];
      const gap = mod360(next.angle - frames[i].angle) || 360;
      maxGap = Math.max(maxGap, gap);
    }
    if (maxGap > 45) {
      console.warn(`[MORAX] Hay un hueco de ${maxGap}° entre vistas. Con 15° a 30° entre fotos el giro se ve fluido.`);
    }
  }

  /* ---------------- Dibujo ---------------- */

  render() {
    let best = null;
    let bestD = Infinity;
    for (const f of this.frames) {
      if (!f.loaded) continue;
      const d = Math.abs(angDiff(f.angle, this.angle));
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    if (best && best !== this.current) {
      if (this.current) this.current.el.classList.remove("is-active");
      best.el.classList.add("is-active");
      this.current = best;
    }
    if (this.spin) this.angleChip.textContent = `${String(Math.round(mod360(this.angle)) % 360).padStart(3, "0")}°`;
    const side = this.currentSide();
    this.sideBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.side === side)));
  }

  currentSide() {
    if (!this.spin) return this.current && this.current.angle === 180 ? "back" : "front";
    if (Math.abs(angDiff(this.angle, 0)) <= 45) return "front";
    if (Math.abs(angDiff(this.angle, 180)) <= 45) return "back";
    return null;
  }

  clear() {
    cancelAnimationFrame(this.raf);
    this.drag = null;
    this.el.classList.remove("is-dragging");
    this.framesBox.innerHTML = "";
    this.frames = [];
    this.current = null;
    this.loading.hidden = true;
    this.loadingBar.style.width = "0";
    this.hint.hidden = true;
    this.angleChip.hidden = true;
    this.ready = false;
  }

  /* ---------------- Movimiento ---------------- */

  degPerPx() {
    const w = this.stage.clientWidth || 360;
    return 360 / (w * 1.6); // un deslizamiento del ancho completo ≈ 225°
  }

  stopMotion() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  animateTo(target) {
    this.stopMotion();
    const delta = angDiff(target, this.angle);
    if (!this.spin || !this.ready || reduceMotion() || Math.abs(delta) < 0.5) {
      this.angle = mod360(target);
      this.render();
      return;
    }
    const from = this.angle;
    const dur = clamp(Math.abs(delta) * 5, 260, 900);
    const t0 = performance.now();
    const step = (now) => {
      const t = clamp((now - t0) / dur, 0, 1);
      const e = 1 - Math.pow(1 - t, 3);
      this.angle = mod360(from + delta * e);
      this.render();
      if (t < 1) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  inertia(v) {
    if (reduceMotion()) return;
    v = clamp(v, -1.4, 1.4);
    let last = performance.now();
    const step = (now) => {
      const dt = now - last;
      last = now;
      this.angle = mod360(this.angle + v * dt);
      v *= Math.exp(-dt / 380);
      this.render();
      if (Math.abs(v) > 0.006) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  step(dir) {
    if (!this.spin || !this.ready) return;
    const stepDeg = 360 / Math.max(this.frames.length, 8);
    this.animateTo(this.angle + dir * stepDeg * 2);
  }

  showSide(side) {
    const target = side === "back" ? 180 : 0;
    if (!this.spin) {
      const f = this.frames.find((fr) => fr.angle === target);
      if (!f) return;
      this.angle = target;
      this.render();
      return;
    }
    this.animateTo(target);
  }

  /* ---------------- Eventos ---------------- */

  bind() {
    const stage = this.stage;

    this.sideBtns.forEach((b) => b.addEventListener("click", () => this.showSide(b.dataset.side)));
    this.root.querySelectorAll("[data-step]").forEach((b) =>
      b.addEventListener("click", () => this.step(Number(b.dataset.step)))
    );
    this.root.querySelector("[data-zoom]").addEventListener("click", () => this.zoom());

    stage.addEventListener("pointerdown", (e) => {
      this.moved = 0;
      if (!this.spin || !this.ready) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      this.stopMotion();
      this.drag = { id: e.pointerId, x: e.clientX, a: this.angle, lastX: e.clientX, lastT: e.timeStamp, v: 0 };
      try {
        stage.setPointerCapture(e.pointerId);
      } catch (_) { /* el navegador puede negarse; el giro sigue funcionando */ }
      this.el.classList.add("is-dragging");
    });

    stage.addEventListener("pointermove", (e) => {
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x;
      this.moved = Math.max(this.moved, Math.abs(dx));
      // El ángulo depende de la distancia desde el inicio del gesto:
      // si cambias de sentido, el giro cambia de sentido en ese mismo instante.
      this.angle = mod360(d.a + dx * this.degPerPx());
      const dt = e.timeStamp - d.lastT;
      if (dt > 0) {
        const inst = ((e.clientX - d.lastX) * this.degPerPx()) / dt;
        d.v = d.v * 0.6 + inst * 0.4;
      }
      d.lastX = e.clientX;
      d.lastT = e.timeStamp;
      if (this.moved > 4) this.hint.classList.add("is-hidden");
      this.render();
    });

    const end = (e) => {
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      this.drag = null;
      this.el.classList.remove("is-dragging");
      if (e.type === "pointerup" && this.moved > 6 && Math.abs(d.v) > 0.02) this.inertia(d.v);
    };
    stage.addEventListener("pointerup", end);
    stage.addEventListener("pointercancel", end);

    // Un toque o clic sin arrastre amplía la foto.
    stage.addEventListener("click", () => {
      if ((this.moved || 0) > 6) return;
      this.zoom();
    });

    stage.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        const dir = e.key === "ArrowRight" ? 1 : -1;
        if (this.spin) this.step(dir);
        else this.showSide(dir > 0 ? "back" : "front");
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        this.zoom();
      }
    });

    // En modo giro, el arrastre horizontal es del visor; el vertical sigue desplazando la página (touch-action: pan-y).
    stage.addEventListener("dragstart", (e) => e.preventDefault());
  }
}

/* ======================================================================
   Ampliar fotos (frente / espalda, acercar y mover)
   ====================================================================== */
let lightbox = null;

export function openLightbox({ items, index = 0 }) {
  if (!lightbox) lightbox = buildLightbox();
  lightbox.open(items, index);
}

function buildLightbox() {
  const dlg = document.createElement("dialog");
  dlg.className = "lightbox";
  dlg.setAttribute("aria-label", "Foto ampliada");
  dlg.innerHTML = `
    <div class="lightbox__top">
      <div class="seg" role="group" aria-label="Vista"></div>
      <div class="lightbox__tools">
        <button type="button" class="tool" data-z="out" aria-label="Alejar"><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button>
        <button type="button" class="tool" data-z="in" aria-label="Acercar"><svg viewBox="0 0 24 24"><path d="M5 12h14M12 5v14"/></svg></button>
        <button type="button" class="tool" data-close aria-label="Cerrar"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      </div>
    </div>
    <div class="lightbox__stage"><img alt=""></div>
    <p class="lightbox__hint">Toca la foto para acercar. Arrastra para moverla.</p>`;
  document.body.appendChild(dlg);

  const tabs = dlg.querySelector(".seg");
  const stage = dlg.querySelector(".lightbox__stage");
  const img = stage.querySelector("img");

  let items = [];
  let idx = 0;
  let s = 1;
  let tx = 0;
  let ty = 0;
  const pointers = new Map();
  let pan = null;
  let pinch = null;
  let moved = 0;

  const apply = () => {
    img.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
    stage.classList.toggle("is-zoomed", s > 1.01);
  };
  const clampPan = () => {
    const mx = Math.max(0, (img.clientWidth * s - stage.clientWidth) / 2);
    const my = Math.max(0, (img.clientHeight * s - stage.clientHeight) / 2);
    tx = clamp(tx, -mx, mx);
    ty = clamp(ty, -my, my);
  };
  const zoomAt = (cx, cy, next) => {
    const r = stage.getBoundingClientRect();
    const px = cx - (r.left + r.width / 2);
    const py = cy - (r.top + r.height / 2);
    next = clamp(next, 1, 4);
    const k = next / s;
    tx = px - (px - tx) * k;
    ty = py - (py - ty) * k;
    s = next;
    if (s <= 1.01) {
      s = 1;
      tx = ty = 0;
    }
    clampPan();
    apply();
  };
  const reset = () => {
    s = 1;
    tx = ty = 0;
    apply();
  };
  const show = (i) => {
    idx = clamp(i, 0, items.length - 1);
    img.src = items[idx].src;
    img.alt = items[idx].label;
    reset();
    [...tabs.children].forEach((b, n) => b.setAttribute("aria-pressed", String(n === idx)));
  };

  stage.addEventListener("pointerdown", (e) => {
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = 0;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s };
      pan = null;
    } else if (pointers.size === 1) {
      pan = { x: e.clientX, y: e.clientY, tx, ty };
    }
  });
  stage.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      moved = 99;
      zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, pinch.s * (d / pinch.d));
    } else if (pan && s > 1) {
      moved = Math.max(moved, Math.hypot(e.clientX - pan.x, e.clientY - pan.y));
      tx = pan.tx + (e.clientX - pan.x);
      ty = pan.ty + (e.clientY - pan.y);
      clampPan();
      stage.classList.add("is-panning");
      apply();
    } else if (pan) {
      moved = Math.max(moved, Math.hypot(e.clientX - pan.x, e.clientY - pan.y));
    }
  });
  const up = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    stage.classList.remove("is-panning");
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0) {
      if (e.type === "pointerup" && moved < 6) zoomAt(e.clientX, e.clientY, s > 1.01 ? 1 : 2.6);
      pan = null;
    }
  };
  stage.addEventListener("pointerup", up);
  stage.addEventListener("pointercancel", up);
  stage.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, s * (e.deltaY < 0 ? 1.2 : 1 / 1.2));
    },
    { passive: false }
  );

  dlg.addEventListener("click", (e) => {
    const t = e.target.closest("[data-z],[data-close],[data-i]");
    if (!t) return;
    if (t.hasAttribute("data-close")) dlg.close();
    else if (t.dataset.z) {
      const r = stage.getBoundingClientRect();
      zoomAt(r.left + r.width / 2, r.top + r.height / 2, s * (t.dataset.z === "in" ? 1.5 : 1 / 1.5));
    } else if (t.dataset.i !== undefined) show(Number(t.dataset.i));
  });
  dlg.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") show(idx - 1);
    else if (e.key === "ArrowRight") show(idx + 1);
    else if (e.key === "+" || e.key === "=") dlg.querySelector('[data-z="in"]').click();
    else if (e.key === "-") dlg.querySelector('[data-z="out"]').click();
  });
  dlg.addEventListener("close", () => {
    img.removeAttribute("src");
    reset();
  });
  window.addEventListener("resize", () => {
    if (dlg.open) {
      clampPan();
      apply();
    }
  });

  return {
    open(list, start) {
      items = list;
      tabs.innerHTML = items.map((it, n) => `<button type="button" data-i="${n}" aria-pressed="false">${it.label}</button>`).join("");
      tabs.hidden = items.length < 2;
      if (!dlg.open) dlg.showModal();
      show(start);
    },
  };
}
