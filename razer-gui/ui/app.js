"use strict";

const invoke = window.__TAURI__.core.invoke;
const $ = (id) => document.getElementById(id);
const ROWS = 6, COLS = 16;

// German ISO layout of the Blade 14. [label, row, col, width]; the matrix
// positions follow the usual Blade layout and are not verified per key.
const LAYOUT = [
  [["Esc",0,1],["F1",0,2],["F2",0,3],["F3",0,4],["F4",0,5],["F5",0,6],["F6",0,7],["F7",0,8],["F8",0,9],["F9",0,10],["F10",0,11],["F11",0,12],["F12",0,13],["Entf",0,14],["⏻",null,null]],
  [["^",1,1],["1",1,2],["2",1,3],["3",1,4],["4",1,5],["5",1,6],["6",1,7],["7",1,8],["8",1,9],["9",1,10],["0",1,11],["ß",1,12],["´",1,13],["⌫",1,14,2]],
  [["Tab",2,1,1.5],["Q",2,2],["W",2,3],["E",2,4],["R",2,5],["T",2,6],["Z",2,7],["U",2,8],["I",2,9],["O",2,10],["P",2,11],["Ü",2,12],["+",2,13],["↵",2,14,1.5]],
  [["Caps",3,1,1.75],["A",3,2],["S",3,3],["D",3,4],["F",3,5],["G",3,6],["H",3,7],["J",3,8],["K",3,9],["L",3,10],["Ö",3,11],["Ä",3,12],["#",3,13],["↵",3,14,1.25]],
  [["⇧",4,1,1.25],["<",4,2],["Y",4,3],["X",4,4],["C",4,5],["V",4,6],["B",4,7],["N",4,8],["M",4,9],[",",4,10],[".",4,11],["-",4,12],["⇧",4,14,2.75]],
  [["Strg",5,1],["Fn",5,2],["⊞",5,3],["Alt",5,5],["",5,7,6],["AltGr",5,9],["Strg",5,10],["←",5,11],["ARROWS"],["→",5,13]],
];

const ICONS = {
  battery: '<svg viewBox="0 0 24 24"><path d="M16 4h-1.5V2h-5v2H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2m0 9H8V6h8z"/></svg>',
  silent: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 9 9c0-.5 0-.9-.1-1.4A5.5 5.5 0 0 1 12 3.1z"/></svg>',
  balanced: '<svg viewBox="0 0 24 24"><path d="M12 3 4 7v2h16V7zm-7 8 -3 6a4 4 0 0 0 6 0zm14 0-3 6a4 4 0 0 0 6 0zM11 9h2v10h4v2H7v-2h4z"/></svg>',
  performance: '<svg viewBox="0 0 24 24"><path d="M13.5 2 5 13h6l-1.6 9L19 10h-6z"/></svg>',
  hyperboost: '<svg viewBox="0 0 24 24"><path d="M12 2c1 4 6 5.5 6 11a6 6 0 0 1-12 0c0-2.5 1.2-4.2 2.5-5.5C8.7 10 10 11 11 11c0-3 1-6 1-9"/></svg>',
  custom: '<svg viewBox="0 0 24 24"><path d="M3 17v2h6v-2zm0-12v2h10V5zm10 16v-2h8v-2h-8v-2h-2v6zM7 9v2H3v2h4v2h2V9zm14 4v-2H11v2zm-6-4h2V7h4V5h-4V3h-2z"/></svg>',
  off: '<svg viewBox="0 0 24 24"><path d="M13 3h-2v10h2zm4.8 2.2-1.4 1.4A6.9 6.9 0 0 1 19 12a7 7 0 1 1-11.4-5.4L6.2 5.2A9 9 0 1 0 21 12c0-2.7-1.2-5.2-3.2-6.8"/></svg>',
  static: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/></svg>',
  breath: '<svg viewBox="0 0 24 24"><path d="M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16m0 3a5 5 0 1 1 0 10 5 5 0 0 1 0-10"/></svg>',
};

const MODES = [
  { id: "Battery", name: "Akku", desc: "Minimaler Verbrauch", icon: "battery" },
  { id: "Silent", name: "Leise", desc: "Kühl und flüsterleise", icon: "silent" },
  { id: "Balanced", name: "Ausgewogen", desc: "Alltag und Office", icon: "balanced" },
  { id: "Performance", name: "Leistung", desc: "Gaming und Rendering", icon: "performance" },
  { id: "Hyperboost", name: "Hyperboost", desc: "Maximale Leistung", icon: "hyperboost" },
  { id: "Custom", name: "Benutzerdefiniert", desc: "CPU und GPU einzeln", icon: "custom" },
];
const BOOST_NAMES = { Low: "Niedrig", Medium: "Mittel", High: "Hoch", Boost: "Boost", Undervolt: "Undervolt" };

const EFFECTS = [
  { id: null, name: "Unverändert", fx: "fx-none" },
  { id: "Off", name: "Aus", fx: "fx-off" },
  { id: "Static", name: "Statisch", fx: "" },
  { id: "Breathing", name: "Atmen", fx: "fx-breath" },
  { id: "BreathingDual", name: "Atmen 2-farbig", fx: "fx-breath" },
  { id: "BreathingRandom", name: "Atmen zufällig", fx: "fx-breath fx-spectrum" },
  { id: "Wave", name: "Welle", fx: "fx-wave" },
  { id: "Spectrum", name: "Spektrum", fx: "fx-spectrum" },
  { id: "Reactive", name: "Reaktiv", fx: "fx-reactive" },
  { id: "Starlight", name: "Sternenlicht", fx: "fx-star" },
  { id: "Custom", name: "Pro Taste", fx: "fx-custom" },
];
const SWATCHES = [[255,255,255],[45,212,191],[56,189,248],[139,92,246],[244,63,94],[251,146,60],[250,204,21],[34,197,94],[0,0,0]];

let info = null;
let config = null;
let target = "ac_state";
let acPower = true;
let brush = [45, 212, 191];
let rowFillArmed = false;

const prof = () => config[target];
const hex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const has = (f) => info.features.includes(f);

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

function defaultEffect(id) {
  const keep = effectColors(prof().kbd_effect)[0] || [255, 255, 255];
  switch (id) {
    case "Static": return { Static: keep };
    case "Breathing": return { Breathing: keep };
    case "BreathingDual": return { BreathingDual: [keep, [56, 189, 248]] };
    case "Wave": return { Wave: "Right" };
    case "Reactive": return { Reactive: [2, keep] };
    case "Starlight": return { Starlight: [2, keep] };
    default: return id;
  }
}

// ---- persistence ---------------------------------------------------------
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

let previewTimer = null, previewBusy = false, previewPending = false;
function previewKeyboard() {
  if (!$("live-preview").checked || !has("kbd-rgb")) return;
  const e = prof().kbd_effect;
  if (e === null) return;
  clearTimeout(previewTimer);
  previewTimer = setTimeout(async () => {
    if (previewBusy) { previewPending = true; return; }
    previewBusy = true;
    try {
      await invoke("preview_keyboard", { effect: e, frame: variant(e) === "Custom" ? prof().kbd_frame : null });
    } catch (err) {
      toast(String(err), true);
    }
    previewBusy = false;
    if (previewPending) { previewPending = false; previewKeyboard(); }
  }, 40);
}

let toastTimer = null;
function toast(msg, error = false) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.toggle("error", error);
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), error ? 5000 : 1600);
}

// ---- generic widgets -----------------------------------------------------
function option({ active, title, sub = "", extra = "", onClick }) {
  const b = document.createElement("button");
  b.className = "option" + (active ? " active" : "");
  b.innerHTML = `<i class="radio"></i><span><b>${title}</b>${sub ? `<small>${sub}</small>` : ""}</span>${extra}`;
  b.onclick = onClick;
  return b;
}

function segmented(el, options, current, onPick) {
  el.replaceChildren(...options.map(([value, label]) => {
    const b = document.createElement("button");
    b.textContent = label;
    b.classList.toggle("active", value === current);
    b.onclick = () => onPick(value);
    return b;
  }));
}

function fillRange(input) {
  const p = ((input.value - input.min) / (input.max - input.min)) * 100;
  input.style.setProperty("--p", p + "%");
}

// ---- pages ---------------------------------------------------------------
function showPage(name) {
  document.querySelectorAll("#nav button").forEach((b) => b.classList.toggle("active", b.dataset.page === name));
  document.querySelectorAll(".page").forEach((p) => p.classList.toggle("active", p.id === "page-" + name));
}

function renderPerformance() {
  const p = prof();
  const current = variant(p.perf_mode);
  $("perf-modes").replaceChildren(...MODES.map((m) => option({
    active: current === m.id, title: m.name, sub: m.desc,
    onClick: () => {
      p.perf_mode = m.id === "Custom"
        ? (current === "Custom" ? p.perf_mode : { Custom: ["High", "Medium"] })
        : m.id;
      changed({ immediate: true });
    },
  })));

  $("custom-card").hidden = current !== "Custom";
  if (current === "Custom") {
    const [cpu, gpu] = payload(p.perf_mode);
    segmented($("cpu-boost"), info.cpu_boost.map((b) => [b, BOOST_NAMES[b] || b]), cpu,
      (v) => { p.perf_mode = { Custom: [v, gpu] }; changed({ immediate: true }); });
    segmented($("gpu-boost"), info.gpu_boost.map((b) => [b, BOOST_NAMES[b] || b]), gpu,
      (v) => { p.perf_mode = { Custom: [cpu, v] }; changed({ immediate: true }); });
  }

  const manual = variant(p.fan_speed) === "Manual";
  segmented($("fan-mode"), [["auto", "Automatisch"], ["manual", "Manuell"]], manual ? "manual" : "auto", (v) => {
    p.fan_speed = v === "auto" ? "Auto" : { Manual: { fan1: 3500, fan2: 3500 } };
    changed({ immediate: true });
  });
  $("fan-manual").hidden = !manual;
  $("fan-auto-hint").hidden = manual;
  if (manual) {
    const f = payload(p.fan_speed);
    for (const k of ["fan1", "fan2"]) {
      const input = $(k + "-rpm");
      input.value = f[k];
      $(k + "-out").textContent = f[k] + " U/min";
      fillRange(input);
    }
  }
}

function renderLighting() {
  const l = prof().lights_mode;
  const b = $("brightness");
  b.value = l.keyboard_brightness;
  fillRange(b);
  const pct = Math.round((l.keyboard_brightness / 255) * 100);
  $("bright-out").textContent = pct + " %";
  segmented($("bright-presets"), [0, 25, 50, 75, 100].map((v) => [v, v + " %"]), pct,
    (v) => { l.keyboard_brightness = Math.round(v * 2.55); changed({ immediate: true }); });
  segmented($("logo-modes"), [["Off", "Aus"], ["Static", "Statisch"], ["Breathing", "Atmen"]], l.logo_mode,
    (v) => { l.logo_mode = v; changed({ immediate: true }); });
  $("always-on").checked = l.always_on === "Enable";
}

// ---- keyboard ------------------------------------------------------------
function blankFrame(c = [255, 255, 255]) {
  return Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => [...c]));
}

/// Colour shown for a key in the on-screen keyboard.
function keyColor(row, col) {
  const e = prof().kbd_effect;
  if (row === null) return [40, 48, 64];
  switch (variant(e)) {
    case "Custom": return (prof().kbd_frame || blankFrame())[row][col];
    case "Off": return [24, 28, 36];
    case null: return [70, 80, 100];
    case "Spectrum": case "Wave": case "BreathingRandom": {
      const h = (col / COLS) * 360;
      return hsl(h);
    }
    default: return effectColors(e)[0] || [255, 255, 255];
  }
}

function hsl(h) {
  const f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (0.5 - 0.5 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return [f(0), f(8), f(4)];
}

let painting = false;
function buildKeyboard() {
  const kbd = $("kbd");
  kbd.replaceChildren(...LAYOUT.map((row, r) => {
    const div = document.createElement("div");
    div.className = "kbd-row";
    for (const k of row) {
      if (k[0] === "ARROWS") {
        const stack = document.createElement("div");
        stack.className = "key-stack";
        stack.append(makeKey(["↑", 4, 15], "small"), makeKey(["↓", 5, 12], "small"));
        div.append(stack);
      } else {
        div.append(makeKey(k, r === 0 ? "top" : ""));
      }
    }
    return div;
  }));
  window.addEventListener("mouseup", () => {
    if (painting) { painting = false; changed(); }
  });
}

function makeKey([label, row, col, w = 1], cls) {
  const b = document.createElement("button");
  b.className = "key " + cls + (row === null ? " unmapped" : "");
  b.textContent = label;
  b.style.setProperty("--w", w);
  b.dataset.row = row ?? "";
  b.dataset.col = col ?? "";
  b.addEventListener("contextmenu", (ev) => {
    ev.preventDefault();
    if (row === null || variant(prof().kbd_effect) !== "Custom") return;
    brush = [...prof().kbd_frame[row][col]];
    renderKeyboard();
  });
  b.addEventListener("mousedown", (ev) => {
    if (ev.button !== 0 || row === null || variant(prof().kbd_effect) !== "Custom") return;
    if (rowFillArmed) {
      rowFillArmed = false;
      prof().kbd_frame[row] = prof().kbd_frame[row].map(() => [...brush]);
      changed();
      previewKeyboard();
      return;
    }
    painting = true;
    paint(row, col);
  });
  b.addEventListener("mouseenter", () => { if (painting && row !== null) paint(row, col); });
  return b;
}

function paint(row, col) {
  const frame = prof().kbd_frame;
  if (frame[row][col].every((v, i) => v === brush[i])) return;
  frame[row][col] = [...brush];
  renderKeyboard();
  previewKeyboard();
}

function renderKeyboard() {
  const custom = variant(prof().kbd_effect) === "Custom";
  $("kbd").classList.toggle("locked", !custom);
  document.querySelectorAll(".key").forEach((k) => {
    const row = k.dataset.row === "" ? null : +k.dataset.row;
    const col = k.dataset.col === "" ? null : +k.dataset.col;
    const c = keyColor(row, col);
    const visible = c.every((v) => v < 30) ? [40, 46, 58] : c;
    k.style.setProperty("--c", visible.join(","));
  });
  $("paint-tools").hidden = !custom;
  $("brush").value = hex(brush);
  $("brush-chip").style.background = hex(brush);
  $("brush-hex").textContent = hex(brush).toUpperCase();
  $("fill-row").classList.toggle("armed", rowFillArmed);
  $("swatches").replaceChildren(...SWATCHES.map((c) => {
    const s = document.createElement("button");
    s.className = "swatch" + (hex(c) === hex(brush) ? " active" : "");
    s.style.background = hex(c);
    s.onclick = () => { brush = [...c]; renderKeyboard(); };
    return s;
  }));
}

function colorInput(value, onInput) {
  const label = document.createElement("label");
  label.className = "color-field";
  const input = document.createElement("input");
  input.type = "color";
  input.value = hex(value);
  const chip = document.createElement("span");
  chip.style.background = hex(value);
  const text = document.createElement("b");
  text.textContent = hex(value).toUpperCase();
  input.oninput = () => {
    chip.style.background = input.value;
    text.textContent = input.value.toUpperCase();
    onInput(rgb(input.value));
  };
  label.append(input, chip, text);
  return label;
}

function renderEffects() {
  const p = prof();
  const current = variant(p.kbd_effect);
  const accent = effectColors(p.kbd_effect)[0] || [255, 255, 255];
  $("effects").replaceChildren(...EFFECTS.map((fx) => {
    const style = fx.id === "Static" || fx.id === "Breathing" || fx.id === "BreathingDual"
      ? `background:${hex(accent)}` : "";
    return option({
      active: current === fx.id, title: fx.name,
      extra: `<i class="fx ${fx.fx}" style="--c:${hex(accent)};${style}"></i>`,
      onClick: () => {
        if (current === fx.id) return;
        p.kbd_effect = defaultEffect(fx.id);
        if (fx.id === "Custom" && !p.kbd_frame) p.kbd_frame = blankFrame(accent);
        changed({ immediate: true });
        previewKeyboard();
      },
    });
  }));

  const params = $("effect-params");
  params.replaceChildren();
  const e = p.kbd_effect;
  const val = payload(e);
  const update = (next) => { p.kbd_effect = next; renderKeyboard(); previewKeyboard(); changed(); };
  const param = (label, el) => {
    const d = document.createElement("div");
    d.className = "param";
    const span = document.createElement("span");
    span.textContent = label;
    d.append(span, el);
    params.append(d);
  };
  if (!effectColors(e).length && current !== "Wave") {
    params.innerHTML = '<p class="hint">Für diesen Effekt gibt es keine weiteren Einstellungen.</p>';
  }
  switch (current) {
    case "Static": case "Breathing":
      param("Farbe", colorInput(val, (c) => update({ [current]: c })));
      break;
    case "BreathingDual":
      param("Farbe 1", colorInput(val[0], (c) => update({ BreathingDual: [c, payload(p.kbd_effect)[1]] })));
      param("Farbe 2", colorInput(val[1], (c) => update({ BreathingDual: [payload(p.kbd_effect)[0], c] })));
      break;
    case "Wave": {
      const seg = document.createElement("div");
      seg.className = "segmented small";
      segmented(seg, [["Left", "← Nach links"], ["Right", "Nach rechts →"]], val, (d) => update({ Wave: d }) || renderEffects());
      param("Richtung", seg);
      break;
    }
    case "Reactive": case "Starlight": {
      param("Farbe", colorInput(val[1], (c) => update({ [current]: [payload(p.kbd_effect)[0], c] })));
      const seg = document.createElement("div");
      seg.className = "segmented small";
      segmented(seg, [[1, "Schnell"], [2, "Mittel"], [3, "Langsam"]], val[0],
        (s) => { update({ [current]: [s, payload(p.kbd_effect)[1]] }); renderEffects(); });
      param("Tempo", seg);
      break;
    }
  }
}

// ---- system --------------------------------------------------------------
function renderSystem() {
  const p = prof();
  segmented($("bho"), info.battery_care.map((o) => [o.id, o.label]), p.battery_care,
    (v) => { p.battery_care = v; changed({ immediate: true }); });

  $("hz-current").textContent = info.current_refresh_rate ? `Aktuell ${info.current_refresh_rate} Hz.` : "";
  segmented($("hz"), [[null, "Unverändert"], ...info.refresh_rates.map((hz) => [hz, hz + " Hz"])], p.refresh_rate,
    (v) => { p.refresh_rate = v; if (v) info.current_refresh_rate = v; changed({ immediate: true }); });
}

// ---- overview ------------------------------------------------------------
function renderOverview() {
  const p = prof();
  const mode = MODES.find((m) => m.id === variant(p.perf_mode));
  $("ov-mode").textContent = mode ? mode.name : "–";
  $("ov-mode-sub").textContent = variant(p.perf_mode) === "Custom"
    ? payload(p.perf_mode).map((b) => BOOST_NAMES[b] || b).join(" / ")
    : variant(p.fan_speed) === "Manual" ? "Lüfter manuell" : "Lüfter automatisch";

  const hz = p.refresh_rate ?? info.current_refresh_rate;
  $("ov-hz").textContent = hz ?? "–";
  $("ov-hz-bar").style.width = hz ? (hz / Math.max(...info.refresh_rates, hz)) * 100 + "%" : "0";
  $("ov-hz-sub").textContent = p.refresh_rate ? "Im Profil festgelegt" : "Vom Profil nicht verändert";

  const fx = EFFECTS.find((f) => f.id === variant(p.kbd_effect));
  $("ov-kbd-sub").textContent = `${fx ? fx.name : "–"} · Helligkeit ${Math.round(p.lights_mode.keyboard_brightness / 2.55)} %`;
  const mini = $("ov-kbd");
  if (!mini.children.length) for (let i = 0; i < ROWS * COLS; i++) mini.append(document.createElement("i"));
  [...mini.children].forEach((cell, i) => {
    cell.style.background = hex(keyColor(Math.floor(i / COLS), i % COLS));
  });
}

function renderProfileSwitch() {
  document.querySelectorAll("#profile-switch button").forEach((b) => {
    b.classList.toggle("active", b.dataset.target === target);
    b.classList.toggle("live", (b.dataset.target === "ac_state") === acPower);
  });
}

function render() {
  renderProfileSwitch();
  renderOverview();
  renderPerformance();
  renderLighting();
  renderKeyboard();
  renderEffects();
  renderSystem();
}

// ---- live data -----------------------------------------------------------
async function poll() {
  try {
    const l = await invoke("live");
    const wasAc = acPower;
    acPower = l.ac_power;
    if (wasAc !== acPower) renderProfileSwitch();
    const pct = l.battery_percent;
    $("ov-battery-pct").textContent = pct == null ? "–" : pct + " %";
    $("ov-power").textContent = l.ac_power ? "Am Netzteil" : "Im Akkubetrieb";
    $("ov-battery-bar").style.width = (pct ?? 0) + "%";
    for (const k of ["fan1", "fan2"]) {
      const rpm = l[k];
      $(k).textContent = rpm == null ? "–" : rpm.toLocaleString("de-DE");
      $(k + "-bar").style.width = ((rpm ?? 0) / 5500) * 100 + "%";
    }
    $("tray-dot").className = "dot " + (l.tray_running ? "on" : "off");
    $("tray-text").textContent = l.tray_running ? "Hintergrunddienst aktiv" : "Hintergrunddienst aus";
  } catch (e) {
    console.error(e);
  }
}

// ---- wiring --------------------------------------------------------------
function wire() {
  document.querySelectorAll("#nav button").forEach((b) => (b.onclick = () => showPage(b.dataset.page)));
  document.querySelectorAll("[data-goto]").forEach((c) => (c.onclick = () => showPage(c.dataset.goto)));
  document.querySelectorAll("#profile-switch button").forEach((b) => (b.onclick = () => {
    target = b.dataset.target;
    render();
  }));

  for (const k of ["fan1", "fan2"]) {
    $(k + "-rpm").oninput = (ev) => {
      const f = payload(prof().fan_speed);
      f[k] = +ev.target.value;
      if ($("fan-link").checked) f.fan1 = f.fan2 = f[k];
      changed();
    };
  }
  $("brightness").oninput = (ev) => { prof().lights_mode.keyboard_brightness = +ev.target.value; changed(); };
  $("always-on").onchange = (ev) => { prof().lights_mode.always_on = ev.target.checked ? "Enable" : "Disable"; changed({ immediate: true }); };

  $("brush").oninput = (ev) => { brush = rgb(ev.target.value); renderKeyboard(); };
  $("fill-all").onclick = () => { prof().kbd_frame = blankFrame(brush); changed(); previewKeyboard(); };
  $("clear-all").onclick = () => { prof().kbd_frame = blankFrame([0, 0, 0]); changed(); previewKeyboard(); };
  $("fill-row").onclick = () => { rowFillArmed = !rowFillArmed; renderKeyboard(); };
  $("live-preview").onchange = previewKeyboard;
  $("accent").oninput = (ev) => setAccent(ev.target.value);
}

/// The accent colour is a per-user preference of this window only.
function setAccent(color) {
  document.documentElement.style.setProperty("--accent", color);
  $("accent").value = color;
  try { localStorage.setItem("accent", color); } catch {}
}

async function init() {
  let saved = null;
  try { saved = localStorage.getItem("accent"); } catch {}
  setAccent(saved || "#00d1ff");
  info = await invoke("get_info");
  config = info.config;
  $("device-name").textContent = info.name;
  document.querySelectorAll("[data-feature]").forEach((el) => el.classList.toggle("unsupported", !has(el.dataset.feature)));
  if (info.notice) {
    $("ov-notice").hidden = false;
    $("ov-notice").textContent = info.notice;
  }
  const l = await invoke("live").catch(() => ({ ac_power: true }));
  acPower = l.ac_power;
  target = acPower ? "ac_state" : "battery_state";
  buildKeyboard();
  wire();
  render();
  poll();
  setInterval(poll, 2000);
}

init().catch((e) => toast(String(e), true));
