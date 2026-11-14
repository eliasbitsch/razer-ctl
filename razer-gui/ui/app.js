"use strict";

const invoke = window.__TAURI__.core.invoke;
const appWindow = window.__TAURI__.window.getCurrentWindow();
const $ = (id) => document.getElementById(id);
const ROWS = 6, COLS = 16;
const DEFAULT_ACCENT = "#44d62c";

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
  battery: '<svg viewBox="0 0 24 24"><path d="M15 4h-1V2h-4v2H9a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2m0 6H9V6h6z"/></svg>',
  silent: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 9 9c0-.5 0-.9-.1-1.4A5.5 5.5 0 0 1 12 3.1z"/></svg>',
  balanced: '<svg viewBox="0 0 24 24"><path d="M12 4a9 9 0 0 0-9 9 9 9 0 0 0 1.2 4.5h15.6A9 9 0 0 0 21 13a9 9 0 0 0-9-9m0 2a7 7 0 0 1 6.8 9.5H5.2A7 7 0 0 1 12 6m-.8 2v5.3a1.5 1.5 0 1 0 1.6 0V8z"/></svg>',
  performance: '<svg viewBox="0 0 24 24"><path d="M12 4a9 9 0 0 0-9 9 9 9 0 0 0 1.2 4.5h15.6A9 9 0 0 0 21 13a9 9 0 0 0-9-9m0 2a7 7 0 0 1 6.8 9.5H5.2A7 7 0 0 1 12 6m4.6 2.2-4.2 4a1.5 1.5 0 1 0 1.2 1.2l4-4.2z"/></svg>',
  hyperboost: '<svg viewBox="0 0 24 24"><path d="M13.5 2 5 13h6l-1.6 9L19 10h-6z"/></svg>',
  custom: '<svg viewBox="0 0 24 24"><path d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.3 7.3 0 0 0-1.7-1L15 3h-4l-.4 2.7a7.3 7.3 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.3 7.3 0 0 0 1.7 1L11 21h4l.4-2.7a7.3 7.3 0 0 0 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7" transform="translate(-1 0)"/></svg>',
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
  { id: "Custom", name: "Pro Taste" },
];
const SWATCHES = [[68,214,44],[255,255,255],[0,255,255],[0,120,255],[160,0,255],[255,0,128],[255,0,0],[255,140,0],[255,230,0],[0,0,0]];

let info = null;
let config = null;
let target = "ac_state";
let acPower = true;
let brush = [68, 214, 44];
let rowFillArmed = false;
let lastBrightness = 255;
let lastBho = "Percent80";

const prof = () => config[target];
const hex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const has = (f) => info.features.includes(f);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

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
  const keep = effectColors(prof().kbd_effect)[0] || [68, 214, 44];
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

// ---- navigation ----------------------------------------------------------
function showView(name) {
  document.querySelectorAll("#apptabs button").forEach((b) => b.classList.toggle("active", b.dataset.view === name));
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + name));
  document.body.classList.toggle("device", name === "device");
  $("nav-title").textContent = name === "device" ? info.name : name === "home" ? "Start" : "Einstellungen";
  history.pushState({ view: name }, "");
}

function showPage(name) {
  document.querySelectorAll("#pages-nav button").forEach((b) => b.classList.toggle("active", b.dataset.page === name));
  document.querySelectorAll(".page").forEach((p) => p.classList.toggle("active", p.id === "page-" + name));
}

// ---- pages ---------------------------------------------------------------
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

  const p = prof();
  const current = variant(p.kbd_effect);
  const custom = current === "Custom";
  document.querySelectorAll("#effect-kind button").forEach((k) => k.classList.toggle("active", (k.dataset.kind === "custom") === custom));
  $("effect-note").textContent = custom
    ? "Jede Taste bekommt eine eigene Farbe. Bearbeitet wird das Muster auf der Seite TASTATUR."
    : "Schnelleffekte laufen direkt in der Tastatur und brauchen keinen Hintergrunddienst.";
  const sel = $("effect-select");
  sel.parentElement.hidden = custom;
  if (!sel.options.length) {
    for (const fx of EFFECTS.filter((f) => f.id !== "Custom")) {
      const o = el("option");
      o.value = fx.id ?? "";
      o.textContent = fx.name;
      sel.append(o);
    }
  }
  sel.value = current ?? "";

  const params = $("effect-params");
  params.replaceChildren();
  const val = payload(p.kbd_effect);
  const update = (next) => { p.kbd_effect = next; previewKeyboard(); changed(); };
  const param = (label, ...children) => {
    const d = el("div", "param");
    const span = el("span");
    span.textContent = label;
    const row = el("div", "row");
    row.append(...children);
    d.append(span, row);
    params.append(d);
  };
  switch (current) {
    case "Static": case "Breathing":
      param("Farbe", colorBox(val, (c) => update({ [current]: c })));
      break;
    case "BreathingDual":
      param("Farben",
        colorBox(val[0], (c) => update({ BreathingDual: [c, payload(p.kbd_effect)[1]] })),
        colorBox(val[1], (c) => update({ BreathingDual: [payload(p.kbd_effect)[0], c] })));
      break;
    case "Wave": {
      const g = el("div", "pillgroup small");
      pillgroup(g, [["Left", "Nach links"], ["Right", "Nach rechts"]], val, (d) => update({ Wave: d }));
      param("Richtung", g);
      break;
    }
    case "Reactive": case "Starlight": {
      param("Farbe", colorBox(val[1], (c) => update({ [current]: [payload(p.kbd_effect)[0], c] })));
      const g = el("div", "pillgroup small");
      pillgroup(g, [[1, "Schnell"], [2, "Mittel"], [3, "Langsam"]], val[0],
        (s) => update({ [current]: [s, payload(p.kbd_effect)[1]] }));
      param("Dauer", g);
      break;
    }
  }
}

// ---- keyboard ------------------------------------------------------------
function blankFrame(c = [255, 255, 255]) {
  return Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => [...c]));
}

/// Colour shown for a key in the on-screen keyboard.
function keyColor(row, col) {
  const e = prof().kbd_effect;
  if (row === null) return [60, 60, 60];
  switch (variant(e)) {
    case "Custom": return (prof().kbd_frame || blankFrame())[row][col];
    case "Off": return [0, 0, 0];
    case null: return [110, 110, 110];
    case "Spectrum": case "Wave": case "BreathingRandom": return hsl((col / COLS) * 360);
    default: return effectColors(e)[0] || [255, 255, 255];
  }
}

function hsl(h) {
  const f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (0.5 - 0.5 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return [f(0), f(8), f(4)];
}

let painting = false;
function buildKeyboard() {
  $("kbd").replaceChildren(...LAYOUT.map((row, r) => {
    const div = el("div", "kbd-row");
    for (const k of row) {
      if (k[0] === "ARROWS") {
        const stack = el("div", "key-stack");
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
  const b = el("button", "key " + cls + (row === null ? " unmapped" : ""));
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
    k.style.setProperty("--c", (c.every((v) => v < 30) ? [70, 70, 70] : c).join(","));
  });
  $("paint-tools").hidden = !custom;
  $("kbd-locked").hidden = custom;
  $("paint-hint").hidden = !custom;
  $("brush").value = hex(brush);
  $("brush-chip").style.background = hex(brush);
  $("brush-hex").textContent = hex(brush).toUpperCase();
  $("fill-row").classList.toggle("armed", rowFillArmed);
  $("swatches").replaceChildren(...SWATCHES.map((c) => {
    const s = el("button", "swatch" + (hex(c) === hex(brush) ? " active" : ""));
    s.style.background = hex(c);
    s.onclick = () => { brush = [...c]; renderKeyboard(); };
    return s;
  }));
}

function setEffect(id) {
  const p = prof();
  if (variant(p.kbd_effect) === id) return;
  p.kbd_effect = defaultEffect(id);
  if (id === "Custom" && !p.kbd_frame) p.kbd_frame = blankFrame(effectColors(p.kbd_effect)[0] || brush);
  changed({ immediate: true });
  previewKeyboard();
}

// ---- battery -------------------------------------------------------------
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

// ---- home ----------------------------------------------------------------
function renderHome() {
  const p = prof();
  const mode = MODES.find((m) => m.id === variant(p.perf_mode));
  $("home-device").textContent = info.name;
  $("home-sub").textContent = `${mode ? mode.name : "–"} · ${target === "ac_state" ? "Netzteil" : "Akku"}`;
  $("st-hz").textContent = p.refresh_rate ?? info.current_refresh_rate ?? "–";
  $("st-mode").textContent = p.refresh_rate ? "Im Profil festgelegt" : "Vom Profil nicht verändert";
}

function render() {
  renderProfile();
  renderPerformance();
  renderLighting();
  renderKeyboard();
  renderBattery();
  renderHome();
}

// ---- live data -----------------------------------------------------------
async function poll() {
  try {
    const l = await invoke("live");
    if (acPower !== l.ac_power) { acPower = l.ac_power; renderProfile(); }
    const pct = l.battery_percent;
    const src = l.ac_power ? "Am Netzteil" : "Im Akkubetrieb";
    $("st-batt").textContent = $("batt-pct").textContent = pct ?? "–";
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
  window.addEventListener("popstate", (ev) => {
    const name = ev.state?.view || "device";
    document.querySelectorAll("#apptabs button").forEach((b) => b.classList.toggle("active", b.dataset.view === name));
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + name));
    document.body.classList.toggle("device", name === "device");
  });
  $("nav-reload").onclick = async () => {
    info = await invoke("get_info");
    config = info.config;
    render();
    toast("Neu eingelesen");
  };

  document.querySelectorAll("#apptabs button").forEach((b) => (b.onclick = () => showView(b.dataset.view)));
  document.querySelectorAll("[data-goto-view]").forEach((b) => (b.onclick = () => showView(b.dataset.gotoView)));
  document.querySelectorAll("#pages-nav button").forEach((b) => (b.onclick = () => showPage(b.dataset.page)));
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
  $("effect-select").onchange = (ev) => setEffect(ev.target.value || null);
  document.querySelectorAll("#effect-kind button").forEach((b) => (b.onclick = () => {
    if (b.dataset.kind === "custom") { setEffect("Custom"); showPage("keyboard"); }
    else if (variant(prof().kbd_effect) === "Custom") setEffect("Static");
  }));
  $("live-preview").onchange = previewKeyboard;

  $("enable-custom").onclick = () => setEffect("Custom");
  $("brush").oninput = (ev) => { brush = rgb(ev.target.value); renderKeyboard(); };
  $("fill-all").onclick = () => { prof().kbd_frame = blankFrame(brush); changed(); previewKeyboard(); };
  $("clear-all").onclick = () => { prof().kbd_frame = blankFrame([0, 0, 0]); changed(); previewKeyboard(); };
  $("fill-row").onclick = () => { rowFillArmed = !rowFillArmed; renderKeyboard(); };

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
  buildKeyboard();
  wire();
  history.replaceState({ view: "device" }, "");
  document.body.classList.add("device");
  $("nav-title").textContent = info.name;
  render();
  poll();
  setInterval(poll, 2000);
}

init().catch((e) => toast(String(e), true));
