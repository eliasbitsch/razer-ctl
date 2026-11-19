#![windows_subsystem = "windows"]

use clap::ValueEnum;
use librazer::descriptor::SUPPORTED;
use librazer::device::Device;
use librazer::profile::{ConfigState, DeviceState};
use librazer::types::{BatteryCare, CpuBoost, FanZone, GpuBoost, KbdEffect, KbdFrame};
use serde::Serialize;
use std::sync::Mutex;

/// razer-tray owns the profiles; both programs share its config file.
const CONFIG_APP: &str = "razer-tray";

/// HID handle kept open for live readings and keyboard previews.
struct Hid(Mutex<Option<Device>>);

impl Hid {
    fn with<T>(&self, f: impl FnOnce(&Device) -> anyhow::Result<T>) -> Result<T, String> {
        let mut guard = self.0.lock().unwrap();
        if guard.is_none() {
            *guard = Some(Device::detect().map_err(|e| e.to_string())?);
        }
        let res = f(guard.as_ref().unwrap());
        if res.is_err() {
            // reopen on the next call, e.g. after resume from sleep
            *guard = None;
        }
        res.map_err(|e| e.to_string())
    }
}

#[derive(Serialize)]
struct Option_ {
    id: String,
    label: String,
}

#[derive(Serialize)]
struct Info {
    model: String,
    name: String,
    features: Vec<&'static str>,
    refresh_rates: Vec<u32>,
    current_refresh_rate: Option<u32>,
    battery_care: Vec<Option_>,
    cpu_boost: Vec<String>,
    gpu_boost: Vec<String>,
    config: ConfigState,
    notice: Option<String>,
}

#[derive(Serialize)]
struct Live {
    ac_power: bool,
    battery_percent: Option<u8>,
    fan1: Option<u16>,
    fan2: Option<u16>,
    tray_running: bool,
}

#[cfg(windows)]
fn power_status() -> (bool, Option<u8>) {
    use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    let mut s = SYSTEM_POWER_STATUS::default();
    if unsafe { GetSystemPowerStatus(&mut s) }.is_err() {
        return (true, None);
    }
    let percent = (s.BatteryLifePercent <= 100).then_some(s.BatteryLifePercent);
    (s.ACLineStatus != 0, percent)
}

#[cfg(not(windows))]
fn power_status() -> (bool, Option<u8>) {
    (true, None)
}

fn tray_running() -> bool {
    // the probe instance is dropped right away so it never blocks the tray
    single_instance::SingleInstance::new("razer-tray")
        .map(|i| !i.is_single())
        .unwrap_or(false)
}

/// Loads the shared profiles without creating the file: confy::load would write
/// defaults for a missing file, so the current device state is adopted instead.
fn load_config(hid: &Hid) -> (ConfigState, Option<String>) {
    let exists = confy::get_configuration_file_path(CONFIG_APP, None).is_ok_and(|p| p.exists());
    if exists {
        return match confy::load::<ConfigState>(CONFIG_APP, None) {
            Ok(c) => (c, None),
            Err(e) => (ConfigState::default(), Some(format!("Konfiguration unlesbar: {e}"))),
        };
    }
    match hid.with(|d| DeviceState::read(d, &DeviceState::default())) {
        Ok(state) => (
            ConfigState { ac_state: state, battery_state: state },
            Some("Noch keine Konfiguration, aktueller Gerätezustand übernommen".into()),
        ),
        Err(e) => (ConfigState::default(), Some(format!("Gerät nicht lesbar: {e}"))),
    }
}

#[tauri::command]
fn get_info(hid: tauri::State<Hid>) -> Info {
    let (model, name, features) = match Device::enumerate() {
        Ok((_, model)) => match SUPPORTED.iter().find(|d| d.model_number_prefix == model) {
            Some(d) => (model, d.name.to_string(), d.features.to_vec()),
            None => (model, "Nicht unterstütztes Modell".into(), vec![]),
        },
        Err(e) => (String::new(), e.to_string(), vec![]),
    };
    let (config, notice) = load_config(&hid);
    #[cfg(windows)]
    let (refresh_rates, current_refresh_rate) = (
        librazer::display::available_refresh_rates().unwrap_or_default(),
        librazer::display::current_refresh_rate().ok(),
    );
    #[cfg(not(windows))]
    let (refresh_rates, current_refresh_rate) = (vec![], None);

    Info {
        model,
        name,
        features,
        refresh_rates,
        current_refresh_rate,
        battery_care: BatteryCare::value_variants()
            .iter()
            .map(|b| Option_ { id: format!("{b:?}"), label: format!("{} %", b.to_percent()) })
            .collect(),
        cpu_boost: CpuBoost::value_variants().iter().map(|b| format!("{b:?}")).collect(),
        gpu_boost: GpuBoost::value_variants().iter().map(|b| format!("{b:?}")).collect(),
        config,
        notice,
    }
}

#[tauri::command]
fn live(hid: tauri::State<Hid>) -> Live {
    let (ac_power, battery_percent) = power_status();
    let fans = hid.with(|d| {
        Ok((
            librazer::command::get_fan_actual_rpm(d, FanZone::Zone1)?,
            librazer::command::get_fan_actual_rpm(d, FanZone::Zone2)?,
        ))
    });
    Live {
        ac_power,
        battery_percent,
        fan1: fans.as_ref().ok().map(|f| f.0),
        fan2: fans.as_ref().ok().map(|f| f.1),
        tray_running: tray_running(),
    }
}

/// Persists the profiles. The tray picks the change up within a second;
/// without a running tray the active profile is applied directly.
#[tauri::command]
fn save_config(hid: tauri::State<Hid>, config: ConfigState) -> Result<String, String> {
    confy::store(CONFIG_APP, None, config).map_err(|e| format!("Speichern fehlgeschlagen: {e}"))?;
    if tray_running() {
        return Ok("Gespeichert".into());
    }
    let active = if power_status().0 { config.ac_state } else { config.battery_state };
    hid.with(|d| active.apply(d))
        .map(|_| "Gespeichert und angewendet".into())
        .map_err(|e| format!("Gespeichert, Anwenden fehlgeschlagen: {e}"))
}

/// Shows a keyboard effect or frame immediately without saving it.
#[tauri::command]
fn preview_keyboard(
    hid: tauri::State<Hid>,
    effect: KbdEffect,
    frame: Option<KbdFrame>,
) -> Result<(), String> {
    hid.with(|d| match (effect, frame) {
        (KbdEffect::Custom, Some(frame)) => librazer::command::set_kbd_frame(d, &frame),
        (effect, _) => librazer::command::set_kbd_effect(d, effect),
    })
}

/// Brings an already open window to the front; returns true if one was found.
#[cfg(windows)]
fn focus_existing_window() -> bool {
    use windows::core::w;
    use windows::Win32::UI::WindowsAndMessaging::{
        FindWindowW, IsIconic, SetForegroundWindow, ShowWindow, SW_RESTORE,
    };
    unsafe {
        let hwnd = FindWindowW(None, w!("Blade Control"));
        if hwnd.0 == 0 {
            return false;
        }
        if IsIconic(hwnd).as_bool() {
            let _ = ShowWindow(hwnd, SW_RESTORE);
        }
        let _ = SetForegroundWindow(hwnd);
        true
    }
}

fn main() {
    // one window only: a second start (e.g. a tray click) focuses the open one
    let instance = single_instance::SingleInstance::new("razer-gui").ok();
    if instance.as_ref().is_some_and(|i| !i.is_single()) {
        #[cfg(windows)]
        focus_existing_window();
        return;
    }

    tauri::Builder::default()
        .manage(Hid(Mutex::new(None)))
        .invoke_handler(tauri::generate_handler![get_info, live, save_config, preview_keyboard])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
