"use strict";

const invoke = window.__TAURI__.core.invoke;
const appWindow = window.__TAURI__.window.getCurrentWindow();
const $ = (id) => document.getElementById(id);
const DEFAULT_ACCENT = "#44d62c";

// ---- keyboard layouts ----------------------------------------------------
// Rows of keys [label, matrixRow, matrixCol, width, height, mode]; a plain
// number is a gap in key units. mode "under" stacks a key below the previous one.
function flow(rows, rowY) {
  const keys = [];
  rows.forEach((row, i) => {
    let x = 0, prev = null;
    for (const e of row) {
      if (typeof e === "number") { x += e; continue; }
      const [label, r, c, w = 1, h = 1, mode] = e;
      if (mode === "under") {
        keys.push({ label, row: r, col: c, x: prev.x, y: prev.y + prev.h, w, h });
        continue;
      }
      prev = { label, row: r, col: c, x, y: rowY[i], w, h };
      keys.push(prev);
      x += w;
    }
  });
  return keys;
}

// German ISO layout of the Blade 14; the matrix positions follow the usual
// Blade layout and are not verified per key.
const BLADE_LAYOUT = flow([
  [["Esc",0,1,1,.62],["F1",0,2,1,.62],["F2",0,3,1,.62],["F3",0,4,1,.62],["F4",0,5,1,.62],["F5",0,6,1,.62],["F6",0,7,1,.62],["F7",0,8,1,.62],["F8",0,9,1,.62],["F9",0,10,1,.62],["F10",0,11,1,.62],["F11",0,12,1,.62],["F12",0,13,1,.62],["Entf",0,14,1,.62],["⏻",null,null,1,.62]],
  [["^",1,1],["1",1,2],["2",1,3],["3",1,4],["4",1,5],["5",1,6],["6",1,7],["7",1,8],["8",1,9],["9",1,10],["0",1,11],["ß",1,12],["´",1,13],["⌫",1,14,2]],
  [["Tab",2,1,1.5],["Q",2,2],["W",2,3],["E",2,4],["R",2,5],["T",2,6],["Z",2,7],["U",2,8],["I",2,9],["O",2,10],["P",2,11],["Ü",2,12],["+",2,13],["↵",2,14,1.5]],
  [["Caps",3,1,1.75],["A",3,2],["S",3,3],["D",3,4],["F",3,5],["G",3,6],["H",3,7],["J",3,8],["K",3,9],["L",3,10],["Ö",3,11],["Ä",3,12],["#",3,13],["↵",3,14,1.25]],
  [["⇧",4,1,1.25],["<",4,2],["Y",4,3],["X",4,4],["C",4,5],["V",4,6],["B",4,7],["N",4,8],["M",4,9],[",",4,10],[".",4,11],["-",4,12],["⇧",4,14,2.75]],
  [["Strg",5,1],["Fn",5,2],["⊞",5,3],["Alt",5,5],["",5,7,6],["AltGr",5,9],["Strg",5,10],["←",5,11],["↑",4,15,1,.5],["↓",5,12,1,.5,"under"],["→",5,13]],
], [0, .72, 1.72, 2.72, 3.72, 4.72]);

// German ISO layout of the BlackWidow V4. Matrix positions follow the
// Polychromatic map of the V4 Pro: column 1 macro keys, 16-18 navigation,
// 19-22 numpad, rows 6 and 7 underglow. Media keys and numpad 0 are guesses.
const BLACKWIDOW_V4_LAYOUT = (() => {
  const keys = flow([
    [["M6",0,1],.5,["Esc",0,2],1,["F1",0,4],["F2",0,5],["F3",0,6],["F4",0,7],.5,["F5",0,8],["F6",0,9],["F7",0,10],["F8",0,11],.5,["F9",0,12],["F10",0,13],["F11",0,14],["F12",0,15],.5,["Druck",0,16],["Rollen",0,17],["Pause",0,18],.5,["⏮",0,19],["⏯",0,20],["⏭",0,21],["🔇",0,22]],
    [["M5",1,1],.5,["^",1,2],["1",1,3],["2",1,4],["3",1,5],["4",1,6],["5",1,7],["6",1,8],["7",1,9],["8",1,10],["9",1,11],["0",1,12],["ß",1,13],["´",1,14],["⌫",1,15,2],.5,["Einfg",1,16],["Pos1",1,17],["Bild↑",1,18],.5,["Num",1,19],["/",1,20],["*",1,21],["-",1,22]],
    [["M4",2,1],.5,["Tab",2,2,1.5],["Q",2,3],["W",2,4],["E",2,5],["R",2,6],["T",2,7],["Z",2,8],["U",2,9],["I",2,10],["O",2,11],["P",2,12],["Ü",2,13],["+",2,14],["↵",3,15,1.5],.5,["Entf",2,16],["Ende",2,17],["Bild↓",2,18],.5,["7",2,19],["8",2,20],["9",2,21],["+",2,22,1,2]],
    [["M3",3,1],.5,["Caps",3,2,1.75],["A",3,3],["S",3,4],["D",3,5],["F",3,6],["G",3,7],["H",3,8],["J",3,9],["K",3,10],["L",3,11],["Ö",3,12],["Ä",3,13],["#",3,14],["↵",3,15,1.25],4,["4",3,19],["5",3,20],["6",3,21]],
    [["M2",4,1],.5,["⇧",4,2,1.25],["<",4,3],["Y",4,4],["X",4,5],["C",4,6],["V",4,7],["B",4,8],["N",4,9],["M",4,10],[",",4,11],[".",4,12],["-",4,13],["⇧",4,15,2.75],1.5,["↑",4,17],1.5,["1",4,19],["2",4,20],["3",4,21],["↵",4,22,1,2]],
    [["M1",5,1],.5,["Strg",5,2,1.25],["⊞",5,3,1.25],["Alt",5,4,1.25],["",5,8,6.25],["AltGr",5,12,1.25],["Fn",5,13,1.25],["☰",5,14,1.25],["Strg",5,15,1.25],.5,["←",5,16],["↓",5,17],["→",5,18],.5,["0",5,19,2],[",",5,21]],
  ], [0, 1.25, 2.25, 3.25, 4.25, 5.25]);
  // underglow strips below the keys
  const w = 24.5 / 23;
  for (const [r, y] of [[6, 6.55], [7, 6.95]]) {
    for (let c = 0; c < 23; c++) keys.push({ label: "", row: r, col: c, x: c * w, y, w: w - .12, h: .22, led: true });
  }
  return keys;
})();

const ICONS = {
  battery: '<svg viewBox="0 0 24 24"><path d="M15 4h-1V2h-4v2H9a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2m0 6H9V6h6z"/></svg>',
  silent: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 9 9c0-.5 0-.9-.1-1.4A5.5 5.5 0 0 1 12 3.1z"/></svg>',
  balanced: '<svg viewBox="0 0 24 24"><path d="M12 4a9 9 0 0 0-9 9 9 9 0 0 0 1.2 4.5h15.6A9 9 0 0 0 21 13a9 9 0 0 0-9-9m0 2a7 7 0 0 1 6.8 9.5H5.2A7 7 0 0 1 12 6m-.8 2v5.3a1.5 1.5 0 1 0 1.6 0V8z"/></svg>',
  performance: '<svg viewBox="0 0 24 24"><path d="M12 4a9 9 0 0 0-9 9 9 9 0 0 0 1.2 4.5h15.6A9 9 0 0 0 21 13a9 9 0 0 0-9-9m0 2a7 7 0 0 1 6.8 9.5H5.2A7 7 0 0 1 12 6m4.6 2.2-4.2 4a1.5 1.5 0 1 0 1.2 1.2l4-4.2z"/></svg>',
  hyperboost: '<svg viewBox="0 0 24 24"><path d="M13.5 2 5 13h6l-1.6 9L19 10h-6z"/></svg>',
  custom: '<svg viewBox="0 0 24 24"><path d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.3 7.3 0 0 0-1.7-1L15 3h-4l-.4 2.7a7.3 7.3 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.3 7.3 0 0 0 1.7 1L11 21h4l.4-2.7a7.3 7.3 0 0 0 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7" transform="translate(-1 0)"/></svg>',
  keyboard: '<svg viewBox="0 0 24 24"><path d="M3 6h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1m1 2v8h16V8zm1 1h2v2H5zm3 0h2v2H8zm3 0h2v2h-2zm3 0h2v2h-2zm3 0h2v2h-2zM5 12h2v2H5zm3 0h8v2H8zm9 0h2v2h-2z"/></svg>',
};

const MODES = [
  { id: "Battery", name: "Akku", icon: "battery" },
  { id: "Silent", name: "Leise", icon: "silent" },
  { id: "Balanced", name: "Ausgewogen", icon: "balanced" },
  { id: "Performance", name: "Leistung", icon: "performance" },
  { id: "Hyperboost", name: "Hyperboost", icon: "hyperboost" },
  { id: "Custom", name: "Benutzerdefiniert", icon: "custom" },
];
const BOOST_NAMES = { Low: "NIEDRIG", Medium: "MITTEL", High: "HOCH", Boost: "BOOST", Undervolt: "UNDERVOLT" };

const EFFECTS = [
  { id: null, name: "Unverändert" },
  { id: "Off", name: "Aus" },
  { id: "Static", name: "Statisch" },
  { id: "Breathing", name: "Atmen" },
  { id: "BreathingDual", name: "Atmen (2 Farben)" },
  { id: "BreathingRandom", name: "Atmen (zufällig)" },
  { id: "Wave", name: "Welle" },
  { id: "Spectrum", name: "Farbspektrum" },
  { id: "Reactive", name: "Reaktiv" },
  { id: "Starlight", name: "Sternenlicht" },
];
const SWATCHES = [[68,214,44],[255,255,255],[0,255,255],[0,120,255],[160,0,255],[255,0,128],[255,0,0],[255,140,0],[255,230,0],[0,0,0]];

let info = null;
let config = null;
let target = "ac_state";
let acPower = true;
let brush = [68, 214, 44];
let lastBrightness = 255;
let lastBho = "Percent80";
let periph = null;          // the external keyboard shown in the keyboard view
let periphBrightness = 255;

const prof = () => config[target];
const hex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const has = (f) => info.features.includes(f);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const fromTemplate = (root, id) => { root.replaceChildren($(id).content.cloneNode(true)); return root; };

// ---- serde helpers -------------------------------------------------------
const variant = (v) => (v === null ? null : typeof v === "string" ? v : Object.keys(v)[0]);
const payload = (v) => (v && typeof v === "object" ? Object.values(v)[0] : undefined);

function effectColors(e) {
  const p = payload(e);
  switch (variant(e)) {
    case "Static": case "Breathing": return [p];
    case "BreathingDual": return p;
    case "Reactive": case "Starlight": return [p[1]];
    default: return [];
  }
}

function defaultEffect(id, previous) {
  const keep = effectColors(previous)[0] || [68, 214, 44];
  switch (id) {
    case "Static": return { Static: keep };
    case "Breathing": return { Breathing: keep };
    case "BreathingDual": return { BreathingDual: [keep, [0, 120, 255]] };
    case "Wave": return { Wave: "Right" };
    case "Reactive": return { Reactive: [2, keep] };
    case "Starlight": return { Starlight: [2, keep] };
    default: return id;
  }
}

const blankFrame = (rows, cols, c = [255, 255, 255]) =>
  Array.from({ length: rows }, () => Array.from({ length: cols }, () => [...c]));

function hsl(h) {
  const f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (0.5 - 0.5 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return [f(0), f(8), f(4)];
}

/// Colour shown for a key in the on-screen keyboard.
function keyColor(effect, frame, row, col, cols) {
  if (row === null) return [60, 60, 60];
  switch (variant(effect)) {
    case "Custom": return frame ? frame[row][col] : [255, 255, 255];
    case "Off": return [0, 0, 0];
    case null: return [110, 110, 110];
    case "Spectrum": case "Wave": case "BreathingRandom": return hsl((col / cols) * 360);
    default: return effectColors(effect)[0] || [255, 255, 255];
  }
}

// ---- toast ---------------------------------------------------------------
let toastTimer = null;
function toast(msg, error = false) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.toggle("error", error);
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), error ? 5000 : 1600);
}

/// Runs `fn` at most once at a time; calls arriving meanwhile collapse into one rerun.
function serialized(fn, delay = 40) {
  let timer = null, busy = false, pending = false;
  const run = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (busy) { pending = true; return; }
      busy = true;
      try { await fn(); } catch (err) { toast(String(err), true); }
      busy = false;
      if (pending) { pending = false; run(); }
    }, delay);
  };
  return run;
}

// ---- generic widgets -----------------------------------------------------
function pillgroup(container, options, current, onPick) {
  container.replaceChildren(...options.map(([value, label]) => {
    const b = el("button", value === current ? "active" : "");
    b.textContent = label;
    b.onclick = () => onPick(value);
    return b;
  }));
}

function radios(container, options, current, onPick) {
  container.replaceChildren(...options.map(([value, label]) => {
    const b = el("button", "radio" + (value === current ? " active" : ""), `<i></i>${label}`);
    b.onclick = () => onPick(value);
    return b;
  }));
}

function fillRange(input) {
  const p = ((input.value - input.min) / (input.max - input.min || 1)) * 100;
  input.style.setProperty("--p", p + "%");
  return p;
}

/// Positions the value tag above a range thumb.
function placeTag(input, tag, text) {
  const p = fillRange(input) / 100;
  tag.textContent = text;
  tag.style.left = `calc(${p * 100}% + ${6.5 - 13 * p}px)`;
}

function ticks(container, labels) {
  container.replaceChildren(...labels.map((l) => { const s = el("span"); s.textContent = l; return s; }));
}

function colorBox(value, onInput) {
  const label = el("label", "colorbox");
  const input = el("input");
  input.type = "color";
  input.value = hex(value);
  const chip = el("span");
  chip.style.background = hex(value);
  input.oninput = () => { chip.style.background = input.value; onInput(rgb(input.value)); };
  label.append(input, chip, el("i", "caret"));
  return label;
}

// ---- effect editor -------------------------------------------------------
/// Effect card shared by the laptop and external keyboards.
/// ctx: { get(), set(effect), optional, live(), onCustom() }
function effectEditor(root, ctx) {
  fromTemplate(root, "tpl-effects");
  const q = (s) => root.querySelector(s);
  const select = q(".fx-select");
  for (const fx of EFFECTS.filter((f) => ctx.optional || f.id !== null)) {
    const o = el("option");
    o.value = fx.id ?? "";
    o.textContent = fx.name;
    select.append(o);
  }
  const pick = (id) => { if (variant(ctx.get()) !== id) ctx.set(defaultEffect(id, ctx.get())); };
  select.onchange = () => pick(select.value || null);
  root.querySelectorAll(".fx-kind button").forEach((b) => (b.onclick = () => {
    if (b.dataset.kind === "custom") { pick("Custom"); ctx.onCustom(); }
    else if (variant(ctx.get()) === "Custom") pick("Static");
  }));
  ctx.live = () => q(".fx-live").checked;
  let shown = null;

  return function render() {
    const e = ctx.get();
    const current = variant(e);
    const custom = current === "Custom";
    root.querySelectorAll(".fx-kind button").forEach((k) => k.classList.toggle("active", (k.dataset.kind === "custom") === custom));
    q(".fx-note").textContent = custom
      ? "Jede Taste bekommt eine eigene Farbe. Bearbeitet wird das Muster auf der Seite TASTATUR."
      : "Schnelleffekte laufen direkt in der Tastatur.";
    select.parentElement.hidden = custom;
    select.value = current ?? "";

    // rebuild the parameters only when they change shape, so an open colour
    // picker is not replaced while it is being dragged
    const val = payload(e);
    const shape = JSON.stringify([current, current === "Wave" ? val : Array.isArray(val) ? val[0] : null]);
    if (shape === shown) return;
    shown = shape;
    const params = q(".fx-params");
    params.replaceChildren();
    const param = (label, ...children) => {
      const d = el("div", "param");
      const span = el("span");
      span.textContent = label;
      const row = el("div", "row");
      row.append(...children);
      d.append(span, row);
      params.append(d);
    };
    const upd = (next) => ctx.set(next, { quiet: true });
    switch (current) {
      case "Static": case "Breathing":
        param("Farbe", colorBox(val, (c) => upd({ [current]: c })));
        break;
      case "BreathingDual":
        param("Farben",
          colorBox(val[0], (c) => upd({ BreathingDual: [c, payload(ctx.get())[1]] })),
          colorBox(val[1], (c) => upd({ BreathingDual: [payload(ctx.get())[0], c] })));
        break;
      case "Wave": {
        const g = el("div", "pillgroup small");
        pillgroup(g, [["Left", "Nach links"], ["Right", "Nach rechts"]], val, (d) => ctx.set({ Wave: d }));
        param("Richtung", g);
        break;
      }
      case "Reactive": case "Starlight": {
        param("Farbe", colorBox(val[1], (c) => upd({ [current]: [payload(ctx.get())[0], c] })));
        const g = el("div", "pillgroup small");
        pillgroup(g, [[1, "Schnell"], [2, "Mittel"], [3, "Langsam"]], val[0],
          (s) => ctx.set({ [current]: [s, payload(ctx.get())[1]] }));
        param("Dauer", g);
        break;
      }
    }
  };
}

// ---- keyboard painter ----------------------------------------------------
/// Per-key colour editor shared by the laptop and external keyboards.
/// ctx: { layout, rows, cols, wide, getEffect(), getFrame(), setFrame(f), changed(), preview(), enableCustom() }
function painter(root, ctx) {
  fromTemplate(root, "tpl-painter");
  const q = (s) => root.querySelector(s);
  const kbd = q(".kbd");
  kbd.classList.toggle("wide", !!ctx.wide);
  let painting = false, rowFillArmed = false;
  const custom = () => variant(ctx.getEffect()) === "Custom";

  const width = Math.max(...ctx.layout.map((k) => k.x + k.w));
  const height = Math.max(...ctx.layout.map((k) => k.y + k.h));
  kbd.style.width = `calc(${width} * (var(--u) + var(--g)) - var(--g))`;
  kbd.style.height = `calc(${height} * (var(--u) + var(--g)) - var(--g))`;

  const paint = (row, col) => {
    const frame = ctx.getFrame();
    if (frame[row][col].every((v, i) => v === brush[i])) return;
    frame[row][col] = [...brush];
    render();
    ctx.preview();
  };

  for (const k of ctx.layout) {
    const b = el("button", "key" + (k.row === null ? " unmapped" : "") + (k.h < 1 ? " short" : "") + (k.led ? " led" : ""));
    b.textContent = k.label;
    b.style.cssText = `--x:${k.x};--y:${k.y};--w:${k.w};--h:${k.h}`;
    b.dataset.row = k.row ?? "";
    b.dataset.col = k.col ?? "";
    if (k.row !== null) {
      b.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        if (!custom()) return;
        brush = [...ctx.getFrame()[k.row][k.col]];
        render();
      });
      b.addEventListener("mousedown", (ev) => {
        if (ev.button !== 0 || !custom()) return;
        if (rowFillArmed) {
          rowFillArmed = false;
          const frame = ctx.getFrame();
          frame[k.row] = frame[k.row].map(() => [...brush]);
          ctx.changed();
          ctx.preview();
          return;
        }
        painting = true;
        paint(k.row, k.col);
      });
      b.addEventListener("mouseenter", () => { if (painting) paint(k.row, k.col); });
    }
    kbd.append(b);
  }
  window.addEventListener("mouseup", () => {
    if (painting) { painting = false; ctx.changed(); }
  });

  q(".k-enable").onclick = ctx.enableCustom;
  q(".k-brush").oninput = (ev) => { brush = rgb(ev.target.value); render(); };
  q(".k-fill-all").onclick = () => { ctx.setFrame(blankFrame(ctx.rows, ctx.cols, brush)); ctx.changed(); ctx.preview(); };
  q(".k-clear").onclick = () => { ctx.setFrame(blankFrame(ctx.rows, ctx.cols, [0, 0, 0])); ctx.changed(); ctx.preview(); };
  q(".k-fill-row").onclick = () => { rowFillArmed = !rowFillArmed; render(); };

  function render() {
    const effect = ctx.getEffect();
    const isCustom = custom();
    const frame = isCustom ? ctx.getFrame() : null;
    kbd.classList.toggle("locked", !isCustom);
    kbd.querySelectorAll(".key").forEach((k) => {
      const row = k.dataset.row === "" ? null : +k.dataset.row;
      const col = k.dataset.col === "" ? null : +k.dataset.col;
      const c = keyColor(effect, frame, row, col, ctx.cols);
      k.style.setProperty("--c", (c.every((v) => v < 30) ? [70, 70, 70] : c).join(","));
    });
    q(".kbd-tools").hidden = !isCustom;
    q(".k-hint").hidden = !isCustom;
    q(".kbd-locked").hidden = isCustom;
    q(".k-brush").value = hex(brush);
    q(".k-chip").style.background = hex(brush);
    q(".k-hex").textContent = hex(brush).toUpperCase();
    q(".k-fill-row").classList.toggle("armed", rowFillArmed);
    q(".swatches").replaceChildren(...SWATCHES.map((c) => {
      const s = el("button", "swatch" + (hex(c) === hex(brush) ? " active" : ""));
      s.style.background = hex(c);
      s.onclick = () => { brush = [...c]; renderAll(); };
      return s;
    }));
  }
  return render;
}

// ---- laptop persistence --------------------------------------------------
let saveTimer = null;
function changed({ immediate = false } = {}) {
  render();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, immediate ? 0 : 350);
}

async function save() {
  try {
    toast(await invoke("save_config", { config }));
  } catch (e) {
    toast(String(e), true);
  }
}

const laptopFx = { optional: true, live: () => true };
const previewLaptop = serialized(async () => {
  if (!laptopFx.live() || !has("kbd-rgb")) return;
  const e = prof().kbd_effect;
  if (e === null) return;
  await invoke("preview_keyboard", { effect: e, frame: variant(e) === "Custom" ? prof().kbd_frame : null });
});

// ---- navigation ----------------------------------------------------------
function applyView(name) {
  document.querySelectorAll("#apptabs button").forEach((b) => b.classList.toggle("active", b.dataset.view === name));
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + name));
  document.body.classList.toggle("device", name === "device");
  document.body.classList.toggle("kbd-view", name === "kbd");
  $("nav-title").textContent = { device: info.name, kbd: periph?.name ?? "", home: "Start", settings: "Einstellungen" }[name];
}

function showView(name) {
  applyView(name);
  history.pushState({ view: name }, "");
}

function showPage(nav, name) {
  $(nav).querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.page === name));
  const view = nav === "pages-nav" ? "view-device" : "view-kbd";
  $(view).querySelectorAll(".page").forEach((p) => p.classList.toggle("active", p.id === "page-" + name));
}

// ---- laptop pages --------------------------------------------------------
function renderProfile() {
  $("profile-select").value = target;
  $("profile-live").innerHTML = `Aktiv: <b>${acPower ? "Netzteil" : "Akku"}</b>`;
  document.querySelectorAll("#perf-target button").forEach((b) => {
    b.classList.toggle("active", b.dataset.target === target);
    const live = (b.dataset.target === "ac_state") === acPower;
    b.innerHTML = (b.dataset.target === "ac_state" ? "Netzteil" : "Akku") + (live ? '<i class="live" title="Gerade aktiv"></i>' : "");
  });
}

function renderPerformance() {
  const p = prof();
  const current = variant(p.perf_mode);
  $("perf-modes").replaceChildren(...MODES.map((m) => {
    const b = el("button", "tile" + (current === m.id ? " active" : ""), `<span class="ring">${ICONS[m.icon]}</span>${m.name}`);
    b.onclick = () => {
      p.perf_mode = m.id === "Custom"
        ? (current === "Custom" ? p.perf_mode : { Custom: ["High", "Medium"] })
        : m.id;
      changed({ immediate: true });
    };
    return b;
  }));

  $("custom-sliders").hidden = current !== "Custom";
  if (current === "Custom") {
    const [cpu, gpu] = payload(p.perf_mode);
    for (const [key, list, value] of [["cpu", info.cpu_boost, cpu], ["gpu", info.gpu_boost, gpu]]) {
      const input = $(key + "-boost");
      input.max = list.length - 1;
      input.value = Math.max(0, list.indexOf(value));
      fillRange(input);
      ticks($(key + "-ticks"), list.map((b) => BOOST_NAMES[b] || b));
    }
  }

  const manual = variant(p.fan_speed) === "Manual";
  radios($("fan-mode"), [["auto", "Automatisch"], ["manual", "Manuell"]], manual ? "manual" : "auto", (v) => {
    p.fan_speed = v === "auto" ? "Auto" : { Manual: { fan1: 3500, fan2: 3500 } };
    changed({ immediate: true });
  });
  $("fan-manual").hidden = !manual;
  if (manual) {
    const f = payload(p.fan_speed);
    for (const k of ["fan1", "fan2"]) {
      $(k + "-rpm").value = f[k];
      $(k + "-out").textContent = f[k] + " RPM";
      fillRange($(k + "-rpm"));
    }
  }

  pillgroup($("hz"), [[null, "Unverändert"], ...info.refresh_rates.map((hz) => [hz, hz + " Hz"])], p.refresh_rate,
    (v) => { p.refresh_rate = v; if (v) info.current_refresh_rate = v; changed({ immediate: true }); });
  $("hz-note").textContent = info.current_refresh_rate ? `Aktuell: ${info.current_refresh_rate} Hz` : "";
}

function renderLighting() {
  const l = prof().lights_mode;
  const pct = Math.round(l.keyboard_brightness / 2.55);
  if (l.keyboard_brightness > 0) lastBrightness = l.keyboard_brightness;
  $("bright-on").checked = l.keyboard_brightness > 0;
  const b = $("brightness");
  b.value = pct;
  b.disabled = l.keyboard_brightness === 0;
  placeTag(b, $("bright-tag"), pct);
  $("lights-off-idle").checked = l.always_on !== "Enable";
  $("logo-mode").value = l.logo_mode;
}

function renderBattery() {
  const p = prof();
  const limits = info.battery_care.filter((o) => o.id !== "Disable");
  const on = p.battery_care !== "Disable";
  if (on) lastBho = p.battery_care;
  $("bho-on").checked = on;
  const input = $("bho");
  input.max = limits.length - 1;
  const idx = limits.findIndex((o) => o.id === (on ? p.battery_care : lastBho));
  input.value = Math.max(0, idx);
  input.disabled = !on;
  placeTag(input, $("bho-tag"), limits[input.value].label.replace(" ", ""));
  ticks($("bho-ticks"), [limits[0].label, limits[limits.length - 1].label]);
}

function renderHome() {
  const p = prof();
  const mode = MODES.find((m) => m.id === variant(p.perf_mode));
  $("home-device").textContent = info.name;
  $("home-sub").textContent = `${mode ? mode.name : "–"} · ${target === "ac_state" ? "Netzteil" : "Akku"}`;
  $("st-hz").textContent = p.refresh_rate ?? info.current_refresh_rate ?? "–";
  $("st-mode").textContent = p.refresh_rate ? "Im Profil festgelegt" : "Vom Profil nicht verändert";
  document.querySelectorAll(".device-tile[data-pid]").forEach((t) => {
    const pi = info.peripherals.find((x) => x.pid === +t.dataset.pid);
    t.querySelector("span").textContent = pi.connected ? "Verbunden" : "Nicht angeschlossen";
  });
}

// ---- external keyboard ---------------------------------------------------
let periphSaveTimer = null;
function periphChanged({ immediate = false } = {}) {
  renderPeriph();
  clearTimeout(periphSaveTimer);
  const p = periph;
  periphSaveTimer = setTimeout(async () => {
    try { toast(await invoke("peripheral_save", { pid: p.pid, state: p.state })); }
    catch (e) { toast(String(e), true); }
  }, immediate ? 0 : 350);
}

const periphFx = { optional: false, live: () => true };
const previewPeriph = serialized(async () => {
  if (!periph?.connected || !periphFx.live()) return;
  await invoke("peripheral_preview", { pid: periph.pid, state: periph.state });
});

let renderPeriphFx = () => {}, renderPeriphPainter = () => {};

function selectPeripheral(p) {
  periph = p;
  if (!p.state) {
    // never seen: placeholder until the keyboard is plugged in and reports its state
    p.state = { brightness: 255, effect: "Spectrum", frame: null, poll_rate: null };
    p.placeholder = true;
  }
  const s = () => periph.state;
  renderPeriphFx = effectEditor($("fx-kbd"), Object.assign(periphFx, {
    get: () => s().effect,
    set: (effect, { quiet } = {}) => {
      s().effect = effect;
      if (variant(effect) === "Custom" && !s().frame) s().frame = blankFrame(p.rows, p.cols, brush);
      periphChanged({ immediate: !quiet });
      if (quiet) previewPeriph();
    },
    onCustom: () => showPage("k-pages-nav", "k-keys"),
  }));
  renderPeriphPainter = painter($("paint-kbd"), {
    layout: BLACKWIDOW_V4_LAYOUT, rows: p.rows, cols: p.cols, wide: true,
    getEffect: () => s().effect,
    getFrame: () => s().frame || (s().frame = blankFrame(p.rows, p.cols)),
    setFrame: (f) => { s().frame = f; },
    changed: () => periphChanged(),
    preview: previewPeriph,
    enableCustom: () => periphFx.set("Custom"),
  });
  renderPeriph();
}

// ---- lighting presets ----------------------------------------------------
let presets = [], presetEditing = -1;
const clone = (v) => JSON.parse(JSON.stringify(v));
const lightingOf = (s) => ({ effect: s.effect, frame: variant(s.effect) === "Custom" ? s.frame : null });

function presetSwatch(p) {
  const c = effectColors(p.effect);
  if (variant(p.effect) === "Custom" && p.frame) return hex(p.frame[0][0]);
  if (c.length > 1) return `linear-gradient(90deg, ${hex(c[0])} 50%, ${hex(c[1])} 50%)`;
  if (c.length) return hex(c[0]);
  return "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)";
}

async function storePresets() {
  try { await invoke("save_presets", { presets }); }
  catch (e) { toast(String(e), true); }
}

function renderPresets() {
  if (!periph) return;
  const now = JSON.stringify(lightingOf(periph.state));
  $("k-presets").replaceChildren(...presets.map((p, i) => {
    const b = el("button", "preset" + (JSON.stringify(lightingOf(p)) === now ? " active" : ""));
    const dot = el("i");
    dot.style.background = presetSwatch(p);
    const name = el("span");
    name.textContent = p.name;
    const edit = el("span", "edit", "✎");
    edit.title = "Bearbeiten";
    edit.onclick = (ev) => { ev.stopPropagation(); presetEditing = i; renderPresets(); };
    b.append(dot, name, edit);
    b.onclick = () => {
      Object.assign(periph.state, clone(lightingOf(p)));
      periphChanged({ immediate: true });
    };
    return b;
  }));
  const editing = presets[presetEditing];
  $("k-preset-edit").hidden = !editing;
  $("k-preset-add").hidden = !!editing;
  if (editing && document.activeElement !== $("k-preset-name")) $("k-preset-name").value = editing.name;
}

function wirePresets() {
  $("k-preset-add").onclick = async () => {
    presets.push({ name: `Preset ${presets.length + 1}`, ...clone(lightingOf(periph.state)) });
    presetEditing = presets.length - 1;
    await storePresets();
    renderPresets();
    $("k-preset-name").focus();
    $("k-preset-name").select();
  };
  $("k-preset-name").oninput = (ev) => {
    presets[presetEditing].name = ev.target.value.trim() || "Ohne Namen";
    renderPresets();
  };
  $("k-preset-name").onchange = storePresets;
  $("k-preset-overwrite").onclick = async () => {
    Object.assign(presets[presetEditing], clone(lightingOf(periph.state)));
    await storePresets();
    renderPresets();
    toast("Preset aktualisiert");
  };
  $("k-preset-delete").onclick = async () => {
    presets.splice(presetEditing, 1);
    presetEditing = -1;
    await storePresets();
    renderPresets();
  };
  $("k-preset-done").onclick = async () => { presetEditing = -1; await storePresets(); renderPresets(); };
}

function renderPeriph() {
  if (!periph) return;
  renderPresets();
  const s = periph.state;
  if (s.brightness > 0) periphBrightness = s.brightness;
  const pct = Math.round(s.brightness / 2.55);
  $("k-bright-on").checked = s.brightness > 0;
  $("k-brightness").value = pct;
  $("k-brightness").disabled = s.brightness === 0;
  placeTag($("k-brightness"), $("k-bright-tag"), pct);
  pillgroup($("k-poll"), periph.poll_rates.map((hz) => [hz, hz >= 1000 ? hz / 1000 + " kHz" : hz + " Hz"]), s.poll_rate,
    (hz) => { s.poll_rate = hz; periphChanged({ immediate: true }); });
  $("k-offline").hidden = periph.connected;
  $("k-conn").querySelector(".dot").className = "dot " + (periph.connected ? "on" : "off");
  $("k-conn").querySelector("span").textContent = periph.connected ? "VERBUNDEN" : "NICHT ANGESCHLOSSEN";
  document.querySelectorAll(".apptabs .tabdot").forEach((d) => {
    const pi = info.peripherals.find((x) => x.pid === +d.dataset.pid);
    d.classList.toggle("on", pi.connected);
  });
  renderPeriphFx();
  renderPeriphPainter();
}

function buildPeripheralTabs() {
  const settingsTab = document.querySelector('#apptabs [data-view="settings"]');
  for (const p of info.peripherals) {
    const b = el("button", "", `${ICONS.keyboard}<span>${p.name.toUpperCase()}</span><i class="tabdot" data-pid="${p.pid}"></i>`);
    b.dataset.view = "kbd";
    b.onclick = () => { selectPeripheral(p); showView("kbd"); };
    settingsTab.before(b);

    const tile = el("button", "device-tile", `<svg viewBox="0 0 120 70" class="laptop"><rect x="4" y="18" width="112" height="38" rx="4"/><rect x="10" y="24" width="100" height="26" class="screen"/></svg><b>${p.name}</b><span></span>`);
    tile.dataset.pid = p.pid;
    tile.onclick = () => { selectPeripheral(p); showView("kbd"); };
    document.querySelector(".device-tiles").append(tile);
  }
  if (info.peripherals.length) selectPeripheral(info.peripherals[0]);
}

// ---- all -----------------------------------------------------------------
let renderLaptopFx = () => {}, renderLaptopPainter = () => {};

function render() {
  renderProfile();
  renderPerformance();
  renderLighting();
  renderLaptopFx();
  renderLaptopPainter();
  renderBattery();
  renderHome();
}

function renderAll() {
  render();
  renderPeriph();
}

// ---- live data -----------------------------------------------------------
async function poll() {
  try {
    const l = await invoke("live");
    if (acPower !== l.ac_power) { acPower = l.ac_power; renderProfile(); }
    const pct = l.battery_percent;
    const src = l.ac_power ? "Am Netzteil" : "Im Akkubetrieb";
    $("st-batt").textContent = pct ?? "–";
    $("batt-pct").textContent = pct == null ? "–" : pct + " %";
    $("st-power").textContent = $("batt-src").textContent = src;
    $("batt-fill").style.width = (pct ?? 0) + "%";
    for (const k of ["fan1", "fan2"]) {
      const v = l[k] == null ? "–" : l[k].toLocaleString("de-DE");
      $(k).textContent = $("st-" + k).textContent = v;
    }
    $("tray-state").querySelector(".dot").className = "dot " + (l.tray_running ? "on" : "off");
    $("tray-text").textContent = l.tray_running ? "DIENST AKTIV" : "DIENST AUS";
    $("svc-note").textContent = l.tray_running
      ? "Der Hintergrunddienst läuft. Änderungen übernimmt er sofort."
      : "Der Hintergrunddienst läuft nicht. Änderungen setzt diese App direkt.";

    let plugged = false, changedConn = false;
    for (const p of info.peripherals) {
      const now = l.peripherals_connected.includes(p.pid);
      if (now !== p.connected) { changedConn = true; plugged ||= now && p.placeholder; }
      p.connected = now;
    }
    if (plugged) {
      // first contact: adopt what the keyboard reports
      const fresh = await invoke("get_info");
      for (const p of info.peripherals) {
        const f = fresh.peripherals.find((x) => x.pid === p.pid);
        if (f?.state && p.placeholder) { p.state = f.state; p.placeholder = false; }
      }
      if (periph) selectPeripheral(periph);
    }
    if (changedConn) { renderPeriph(); renderHome(); }
  } catch (e) {
    console.error(e);
  }
}

// ---- wiring --------------------------------------------------------------
function wire() {
  $("win-min").onclick = () => appWindow.minimize();
  $("win-max").onclick = () => appWindow.toggleMaximize();
  $("win-close").onclick = () => appWindow.close();
  $("nav-back").onclick = () => history.back();
  window.addEventListener("popstate", (ev) => applyView(ev.state?.view || "device"));
  $("nav-reload").onclick = async () => {
    info = await invoke("get_info");
    config = info.config;
    render();
    toast("Neu eingelesen");
  };

  document.querySelectorAll('#apptabs button[data-view]:not([data-view="kbd"])').forEach((b) => (b.onclick = () => showView(b.dataset.view)));
  document.querySelectorAll("[data-goto-view]").forEach((b) => (b.onclick = () => showView(b.dataset.gotoView)));
  document.querySelectorAll("#pages-nav button").forEach((b) => (b.onclick = () => showPage("pages-nav", b.dataset.page)));
  document.querySelectorAll("#k-pages-nav button").forEach((b) => (b.onclick = () => showPage("k-pages-nav", b.dataset.page)));
  $("profile-select").onchange = (ev) => { target = ev.target.value; render(); };
  document.querySelectorAll("#perf-target button").forEach((b) => (b.onclick = () => { target = b.dataset.target; render(); }));

  for (const key of ["cpu", "gpu"]) {
    $(key + "-boost").oninput = (ev) => {
      const [cpu, gpu] = payload(prof().perf_mode);
      const v = info[key + "_boost"][+ev.target.value];
      prof().perf_mode = { Custom: key === "cpu" ? [v, gpu] : [cpu, v] };
      changed();
    };
  }
  for (const k of ["fan1", "fan2"]) {
    $(k + "-rpm").oninput = (ev) => {
      const f = payload(prof().fan_speed);
      f[k] = +ev.target.value;
      if ($("fan-link").checked) f.fan1 = f.fan2 = f[k];
      changed();
    };
  }

  $("bright-on").onchange = (ev) => {
    prof().lights_mode.keyboard_brightness = ev.target.checked ? lastBrightness : 0;
    changed({ immediate: true });
  };
  $("brightness").oninput = (ev) => { prof().lights_mode.keyboard_brightness = Math.round(+ev.target.value * 2.55); changed(); };
  $("lights-off-idle").onchange = (ev) => { prof().lights_mode.always_on = ev.target.checked ? "Disable" : "Enable"; changed({ immediate: true }); };
  $("logo-mode").onchange = (ev) => { prof().lights_mode.logo_mode = ev.target.value; changed({ immediate: true }); };

  renderLaptopFx = effectEditor($("fx-laptop"), Object.assign(laptopFx, {
    get: () => prof().kbd_effect,
    set: (effect, { quiet } = {}) => {
      const p = prof();
      p.kbd_effect = effect;
      if (variant(effect) === "Custom" && !p.kbd_frame) p.kbd_frame = blankFrame(6, 16, effectColors(effect)[0] || brush);
      changed({ immediate: !quiet });
      previewLaptop();
    },
    onCustom: () => showPage("pages-nav", "keyboard"),
  }));
  renderLaptopPainter = painter($("paint-laptop"), {
    layout: BLADE_LAYOUT, rows: 6, cols: 16,
    getEffect: () => prof().kbd_effect,
    getFrame: () => prof().kbd_frame || (prof().kbd_frame = blankFrame(6, 16)),
    setFrame: (f) => { prof().kbd_frame = f; },
    changed: () => changed(),
    preview: previewLaptop,
    enableCustom: () => laptopFx.set("Custom"),
  });

  $("k-bright-on").onchange = (ev) => { periph.state.brightness = ev.target.checked ? periphBrightness : 0; periphChanged({ immediate: true }); };
  $("k-brightness").oninput = (ev) => { periph.state.brightness = Math.round(+ev.target.value * 2.55); periphChanged(); };

  $("bho-on").onchange = (ev) => { prof().battery_care = ev.target.checked ? lastBho : "Disable"; changed({ immediate: true }); };
  $("bho").oninput = (ev) => {
    const limits = info.battery_care.filter((o) => o.id !== "Disable");
    prof().battery_care = limits[+ev.target.value].id;
    changed();
  };

  $("accent").oninput = (ev) => setAccent(ev.target.value);
  $("accent-reset").onclick = () => setAccent(DEFAULT_ACCENT);
}

/// The accent colour is a per-user preference of this window only.
function setAccent(color) {
  document.documentElement.style.setProperty("--accent", color);
  $("accent").value = color;
  $("accent-chip").style.background = color;
  try { localStorage.setItem("accent-color", color); } catch {}
}

async function init() {
  let saved = null;
  try { saved = localStorage.getItem("accent-color"); } catch {}
  setAccent(saved || DEFAULT_ACCENT);
  info = await invoke("get_info");
  config = info.config;
  $("device-tab").textContent = info.name.toUpperCase();
  document.querySelectorAll("[data-feature]").forEach((e) => e.classList.toggle("unsupported", !has(e.dataset.feature)));
  if (info.notice) {
    $("notice-card").hidden = false;
    $("notice").textContent = info.notice;
  }
  const l = await invoke("live").catch(() => ({ ac_power: true }));
  acPower = l.ac_power;
  target = acPower ? "ac_state" : "battery_state";
  wire();
  presets = await invoke("get_presets").catch(() => []);
  wirePresets();
  buildPeripheralTabs();
  // Without a supported Razer laptop (e.g. BlackWidow on another notebook) only the keyboards are shown.
  const laptop = info.features.length > 0;
  document.querySelector('#apptabs [data-view="device"]').hidden = !laptop;
  document.querySelector('.device-tile[data-goto-view="device"]').hidden = !laptop;
  const startView = laptop || !info.peripherals.length ? "device" : "kbd";
  history.replaceState({ view: startView }, "");
  applyView(startView);
  render();
  poll();
  setInterval(poll, 2000);
}

init().catch((e) => toast(String(e), true));
