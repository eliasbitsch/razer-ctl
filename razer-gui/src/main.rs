#![windows_subsystem = "windows"]

use clap::ValueEnum;
use eframe::egui;
use librazer::descriptor::SUPPORTED;
use librazer::device::Device;
use librazer::profile::{ConfigState, DeviceState, FanSpeed, PerfMode};
use librazer::types::{
    BatteryCare, CpuBoost, GpuBoost, KbdEffect, KbdFrame, LightsAlwaysOn, LogoMode, Rgb,
    WaveDirection, FAN_RPM_MAX, FAN_RPM_MIN, KBD_COLS, KBD_ROWS,
};

/// razer-tray owns the profiles; both programs share its config file.
const CONFIG_APP: &str = "razer-tray";

#[derive(PartialEq, Clone, Copy)]
enum Tab {
    Performance,
    Lighting,
    Keyboard,
    System,
}

#[derive(PartialEq, Clone, Copy)]
enum Target {
    Ac,
    Battery,
}

struct App {
    config: ConfigState,
    target: Target,
    tab: Tab,
    features: &'static [&'static str],
    model: String,
    rates: Vec<u32>,
    brush: Rgb,
    status: String,
    dirty: bool,
}

#[cfg(windows)]
fn on_ac_power() -> bool {
    use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    let mut status = SYSTEM_POWER_STATUS::default();
    unsafe { GetSystemPowerStatus(&mut status) }.is_err() || status.ACLineStatus != 0
}

#[cfg(not(windows))]
fn on_ac_power() -> bool {
    true
}

fn tray_running() -> bool {
    // the probe instance is dropped right away so it never blocks the tray
    single_instance::SingleInstance::new("razer-tray")
        .map(|i| !i.is_single())
        .unwrap_or(false)
}

/// Loads the shared profiles without creating the file: confy::load would write
/// defaults for a missing file, so the current device state is adopted instead.
fn load_config() -> (ConfigState, String) {
    let exists = confy::get_configuration_file_path(CONFIG_APP, None).is_ok_and(|p| p.exists());
    if exists {
        return match confy::load::<ConfigState>(CONFIG_APP, None) {
            Ok(c) => (c, String::new()),
            Err(e) => (ConfigState::default(), format!("Konfiguration unlesbar: {e}")),
        };
    }
    match Device::detect().and_then(|d| DeviceState::read(&d, &DeviceState::default())) {
        Ok(state) => (
            ConfigState { ac_state: state, battery_state: state },
            "Noch keine Konfiguration, aktueller Gerätezustand übernommen".into(),
        ),
        Err(e) => (ConfigState::default(), format!("Gerät nicht lesbar: {e}")),
    }
}

impl App {
    fn new() -> Self {
        let (model, features) = match Device::enumerate() {
            Ok((_, model)) => {
                let features = SUPPORTED
                    .iter()
                    .find(|d| d.model_number_prefix == model)
                    .map(|d| d.features)
                    .unwrap_or(&[]);
                (model, features)
            }
            Err(e) => (format!("{e}"), &[][..]),
        };
        let (config, status) = load_config();
        #[cfg(windows)]
        let rates = librazer::display::available_refresh_rates().unwrap_or_default();
        #[cfg(not(windows))]
        let rates = Vec::new();

        Self {
            config,
            target: if on_ac_power() { Target::Ac } else { Target::Battery },
            tab: Tab::Performance,
            features,
            model,
            rates,
            brush: [0, 255, 128],
            status,
            dirty: false,
        }
    }

    fn has(&self, feature: &str) -> bool {
        self.features.contains(&feature)
    }

    fn profile(&mut self) -> &mut DeviceState {
        match self.target {
            Target::Ac => &mut self.config.ac_state,
            Target::Battery => &mut self.config.battery_state,
        }
    }

    /// Persists the profiles. The tray picks the change up within a second;
    /// without a running tray the active profile is applied directly.
    fn save(&mut self) {
        if let Err(e) = confy::store(CONFIG_APP, None, self.config) {
            self.status = format!("Speichern fehlgeschlagen: {e}");
            return;
        }
        if tray_running() {
            self.status = "Gespeichert, razer-tray wendet an".into();
            return;
        }
        let active = if on_ac_power() { self.config.ac_state } else { self.config.battery_state };
        self.status = match Device::detect().and_then(|d| active.apply(&d)) {
            Ok(()) => "Gespeichert und angewendet".into(),
            Err(e) => format!("Gespeichert, Anwenden fehlgeschlagen: {e}"),
        };
    }

    fn performance_tab(&mut self, ui: &mut egui::Ui) {
        let has_fan = self.has("fan");
        let p = self.profile();
        let mut changed = false;

        ui.heading("Leistungsmodus");
        let modes = [
            (PerfMode::Battery, "Akku"),
            (PerfMode::Silent, "Leise"),
            (PerfMode::Balanced, "Ausgewogen"),
            (PerfMode::Performance, "Leistung"),
            (PerfMode::Hyperboost, "Hyperboost"),
        ];
        ui.horizontal_wrapped(|ui| {
            for (mode, label) in modes {
                changed |= ui.selectable_value(&mut p.perf_mode, mode, label).changed();
            }
            let custom = matches!(p.perf_mode, PerfMode::Custom(..));
            if ui.selectable_label(custom, "Benutzerdefiniert").clicked() && !custom {
                p.perf_mode = PerfMode::Custom(CpuBoost::High, GpuBoost::Medium);
                changed = true;
            }
        });

        if let PerfMode::Custom(cpu, gpu) = &mut p.perf_mode {
            ui.add_space(6.0);
            egui::Grid::new("boost").num_columns(2).show(ui, |ui| {
                ui.label("CPU");
                egui::ComboBox::from_id_salt("cpu")
                    .selected_text(format!("{cpu:?}"))
                    .show_ui(ui, |ui| {
                        for b in CpuBoost::value_variants() {
                            changed |= ui.selectable_value(cpu, *b, format!("{b:?}")).changed();
                        }
                    });
                ui.end_row();
                ui.label("GPU");
                egui::ComboBox::from_id_salt("gpu")
                    .selected_text(format!("{gpu:?}"))
                    .show_ui(ui, |ui| {
                        for b in GpuBoost::value_variants() {
                            changed |= ui.selectable_value(gpu, *b, format!("{b:?}")).changed();
                        }
                    });
                ui.end_row();
            });
        }

        if has_fan {
            ui.add_space(12.0);
            ui.heading("Lüfter");
            let mut manual = matches!(p.fan_speed, FanSpeed::Manual { .. });
            ui.horizontal(|ui| {
                changed |= ui.radio_value(&mut manual, false, "Automatisch").changed();
                changed |= ui.radio_value(&mut manual, true, "Manuell").changed();
            });
            p.fan_speed = match (manual, p.fan_speed) {
                (false, _) => FanSpeed::Auto,
                (true, FanSpeed::Auto) => FanSpeed::Manual { fan1: 3500, fan2: 3500 },
                (true, f) => f,
            };
            if let FanSpeed::Manual { fan1, fan2 } = &mut p.fan_speed {
                fn rpm(v: &mut u16) -> egui::Slider<'_> {
                    egui::Slider::new(v, FAN_RPM_MIN..=FAN_RPM_MAX)
                        .step_by(100.0)
                        .suffix(" rpm")
                }
                changed |= ui.add(rpm(fan1).text("Lüfter 1")).changed();
                changed |= ui.add(rpm(fan2).text("Lüfter 2")).changed();
            }
        }
        self.dirty |= changed;
    }

    fn lighting_tab(&mut self, ui: &mut egui::Ui) {
        let (has_logo, has_kbd, has_always_on) = (
            self.has("lid-logo"),
            self.has("kbd-backlight"),
            self.has("lights-always-on"),
        );
        let l = &mut self.profile().lights_mode;
        let mut changed = false;

        if has_kbd {
            ui.heading("Tastaturhelligkeit");
            changed |= ui.add(egui::Slider::new(&mut l.keyboard_brightness, 0..=255)).changed();
        }
        if has_logo {
            ui.add_space(12.0);
            ui.heading("Logo auf dem Deckel");
            ui.horizontal(|ui| {
                for (mode, label) in [
                    (LogoMode::Off, "Aus"),
                    (LogoMode::Static, "Statisch"),
                    (LogoMode::Breathing, "Atmen"),
                ] {
                    changed |= ui.selectable_value(&mut l.logo_mode, mode, label).changed();
                }
            });
        }
        if has_always_on {
            ui.add_space(12.0);
            let mut on = l.always_on == LightsAlwaysOn::Enable;
            if ui.checkbox(&mut on, "Beleuchtung auch bei zugeklapptem Display / im Leerlauf").changed() {
                l.always_on = if on { LightsAlwaysOn::Enable } else { LightsAlwaysOn::Disable };
                changed = true;
            }
        }
        self.dirty |= changed;
    }

    fn keyboard_tab(&mut self, ui: &mut egui::Ui) {
        if !self.has("kbd-rgb") {
            ui.label("Dieses Modell unterstützt keine RGB-Steuerung der Tastatur.");
            return;
        }
        let mut brush = self.brush;
        let p = self.profile();
        let mut changed = false;
        let white = [255, 255, 255];

        ui.heading("Effekt");
        let effects: [(&str, Option<KbdEffect>); 11] = [
            ("Unverändert", None),
            ("Aus", Some(KbdEffect::Off)),
            ("Statisch", Some(KbdEffect::Static(white))),
            ("Atmen", Some(KbdEffect::Breathing(white))),
            ("Atmen 2 Farben", Some(KbdEffect::BreathingDual(white, [0, 128, 255]))),
            ("Atmen zufällig", Some(KbdEffect::BreathingRandom)),
            ("Welle", Some(KbdEffect::Wave(WaveDirection::Right))),
            ("Spektrum", Some(KbdEffect::Spectrum)),
            ("Reaktiv", Some(KbdEffect::Reactive(2, white))),
            ("Sternenlicht", Some(KbdEffect::Starlight(2, white))),
            ("Pro Taste", Some(KbdEffect::Custom)),
        ];
        let same = |a: Option<KbdEffect>, b: Option<KbdEffect>| {
            std::mem::discriminant(&a) == std::mem::discriminant(&b)
                && a.map(|a| std::mem::discriminant(&a)) == b.map(|b| std::mem::discriminant(&b))
        };
        ui.horizontal_wrapped(|ui| {
            for (label, effect) in effects {
                if ui.selectable_label(same(p.kbd_effect, effect), label).clicked()
                    && !same(p.kbd_effect, effect)
                {
                    p.kbd_effect = effect;
                    changed = true;
                }
            }
        });
        ui.add_space(8.0);

        match &mut p.kbd_effect {
            Some(KbdEffect::Static(c)) | Some(KbdEffect::Breathing(c)) => {
                changed |= ui.color_edit_button_srgb(c).changed();
            }
            Some(KbdEffect::BreathingDual(a, b)) => {
                ui.horizontal(|ui| {
                    changed |= ui.color_edit_button_srgb(a).changed();
                    changed |= ui.color_edit_button_srgb(b).changed();
                });
            }
            Some(KbdEffect::Wave(dir)) => {
                ui.horizontal(|ui| {
                    changed |= ui.radio_value(dir, WaveDirection::Left, "nach links").changed();
                    changed |= ui.radio_value(dir, WaveDirection::Right, "nach rechts").changed();
                });
            }
            Some(KbdEffect::Reactive(speed, c)) | Some(KbdEffect::Starlight(speed, c)) => {
                ui.horizontal(|ui| {
                    changed |= ui.color_edit_button_srgb(c).changed();
                    changed |= ui
                        .add(egui::Slider::new(speed, 1..=3).text("Tempo (1 = schnell)"))
                        .changed();
                });
            }
            Some(KbdEffect::Custom) => {
                let frame = p.kbd_frame.get_or_insert([[white; KBD_COLS]; KBD_ROWS]);
                changed |= key_editor(ui, frame, &mut brush);
            }
            _ => (),
        }
        self.brush = brush;
        self.dirty |= changed;
    }

    fn system_tab(&mut self, ui: &mut egui::Ui) {
        let has_battery = self.has("battery-care");
        let rates = self.rates.clone();
        let p = self.profile();
        let mut changed = false;

        if has_battery {
            ui.heading("Akkuschonung");
            ui.label("Lädt den Akku nur bis zur gewählten Grenze.");
            egui::ComboBox::from_id_salt("bho")
                .selected_text(format!("{} %", p.battery_care.to_percent()))
                .show_ui(ui, |ui| {
                    for b in BatteryCare::value_variants() {
                        let label = format!("{} %", b.to_percent());
                        changed |= ui.selectable_value(&mut p.battery_care, *b, label).changed();
                    }
                });
        }

        ui.add_space(12.0);
        ui.heading("Bildwiederholrate");
        let text = |r: Option<u32>| r.map_or("Unverändert".into(), |hz| format!("{hz} Hz"));
        egui::ComboBox::from_id_salt("hz")
            .selected_text(text(p.refresh_rate))
            .show_ui(ui, |ui| {
                changed |= ui.selectable_value(&mut p.refresh_rate, None, text(None)).changed();
                for hz in rates {
                    changed |= ui
                        .selectable_value(&mut p.refresh_rate, Some(hz), text(Some(hz)))
                        .changed();
                }
            });
        self.dirty |= changed;
    }
}

/// Paintable 6x16 key grid; returns true if a key changed colour.
fn key_editor(ui: &mut egui::Ui, frame: &mut KbdFrame, brush: &mut Rgb) -> bool {
    let mut changed = false;
    ui.horizontal(|ui| {
        ui.label("Pinsel");
        ui.color_edit_button_srgb(brush);
        if ui.button("Alles füllen").clicked() {
            *frame = [[*brush; KBD_COLS]; KBD_ROWS];
            changed = true;
        }
    });
    ui.label("Klicken oder ziehen, um Tasten einzufärben. Rechtsklick übernimmt die Farbe.");
    ui.add_space(4.0);

    let size = ((ui.available_width() - 4.0) / KBD_COLS as f32).clamp(18.0, 40.0);
    let (rect, response) = ui.allocate_exact_size(
        egui::vec2(size * KBD_COLS as f32, size * KBD_ROWS as f32),
        egui::Sense::click_and_drag(),
    );
    let painter = ui.painter_at(rect);
    let pointer = response.interact_pointer_pos();
    for (row, keys) in frame.iter_mut().enumerate() {
        for (col, key) in keys.iter_mut().enumerate() {
            let cell = egui::Rect::from_min_size(
                rect.min + egui::vec2(col as f32 * size, row as f32 * size),
                egui::vec2(size, size),
            )
            .shrink(2.0);
            if let Some(pos) = pointer.filter(|p| cell.contains(*p)) {
                let _ = pos;
                if response.secondary_clicked() {
                    *brush = *key;
                } else if *key != *brush {
                    *key = *brush;
                    changed = true;
                }
            }
            painter.rect_filled(cell, 3.0, egui::Color32::from_rgb(key[0], key[1], key[2]));
        }
    }
    changed
}

impl eframe::App for App {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        egui::TopBottomPanel::top("top").show(ctx, |ui| {
            ui.add_space(4.0);
            ui.horizontal(|ui| {
                ui.strong(&self.model);
                ui.separator();
                ui.label("Profil:");
                ui.selectable_value(&mut self.target, Target::Ac, "Netzteil");
                ui.selectable_value(&mut self.target, Target::Battery, "Akku");
            });
            ui.horizontal(|ui| {
                for (tab, label) in [
                    (Tab::Performance, "Leistung"),
                    (Tab::Lighting, "Beleuchtung"),
                    (Tab::Keyboard, "Tastatur-RGB"),
                    (Tab::System, "Akku & Display"),
                ] {
                    ui.selectable_value(&mut self.tab, tab, label);
                }
            });
            ui.add_space(2.0);
        });
        egui::TopBottomPanel::bottom("status").show(ctx, |ui| ui.small(&self.status));
        egui::CentralPanel::default().show(ctx, |ui| match self.tab {
            Tab::Performance => self.performance_tab(ui),
            Tab::Lighting => self.lighting_tab(ui),
            Tab::Keyboard => self.keyboard_tab(ui),
            Tab::System => self.system_tab(ui),
        });

        // save once a drag on a slider or the key grid has ended
        if self.dirty && !ctx.input(|i| i.pointer.any_down()) {
            self.dirty = false;
            self.save();
        }
    }
}

fn main() -> eframe::Result {
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_title("Razer Blade Control")
            .with_inner_size([640.0, 460.0])
            .with_min_inner_size([480.0, 360.0]),
        ..Default::default()
    };
    eframe::run_native(
        "Razer Blade Control",
        options,
        Box::new(|cc| {
            cc.egui_ctx.set_visuals(egui::Visuals::dark());
            Ok(Box::new(App::new()))
        }),
    )
}
