#![windows_subsystem = "windows"]

use clap::ValueEnum;
use librazer::descriptor::SUPPORTED;
use librazer::device::Device;
use librazer::peripheral::{self, PeripheralConfig, PeripheralState};
use librazer::profile::{ConfigState, DeviceState};
use librazer::types::{BatteryCare, CpuBoost, FanZone, GpuBoost, KbdEffect, KbdFrame};
use serde::Serialize;
use std::collections::HashMap;
use std::sync::Mutex;

/// razer-tray owns the profiles; both programs share its config file.
const CONFIG_APP: &str = "razer-tray";
/// Second config file of razer-tray holding the external keyboards.
const PERIPHERAL_CONFIG: &str = "peripherals";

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

/// Open handles of external keyboards by product id.
struct Peripherals(Mutex<HashMap<u16, Device>>);

impl Peripherals {
    fn with<T>(&self, pid: u16, f: impl FnOnce(&Device) -> anyhow::Result<T>) -> Result<T, String> {
        let p = peripheral::find(pid).ok_or("Unbekanntes Gerät")?;
        let mut map = self.0.lock().unwrap();
        if let std::collections::hash_map::Entry::Vacant(slot) = map.entry(pid) {
            slot.insert(
                peripheral::open(p)
                    .map_err(|_| format!("{} ist nicht angeschlossen", p.descriptor.name))?,
            );
        }
        let res = f(&map[&pid]);
        if res.is_err() {
            // unplugged or asleep: reopen on the next call
            map.remove(&pid);
        }
        res.map_err(|e| e.to_string())
    }
}

#[derive(Serialize)]
struct PeripheralInfo {
    pid: u16,
    name: &'static str,
    rows: usize,
    cols: usize,
    poll_rates: &'static [u16],
    connected: bool,
    state: Option<PeripheralState>,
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
    peripherals: Vec<PeripheralInfo>,
}

#[derive(Serialize)]
struct Live {
    ac_power: bool,
    battery_percent: Option<u8>,
    fan1: Option<u16>,
    fan2: Option<u16>,
    tray_running: bool,
    peripherals_connected: Vec<u16>,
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
            Err(e) => (
                ConfigState::default(),
                Some(format!("Konfiguration unlesbar: {e}")),
            ),
        };
    }
    match hid.with(|d| DeviceState::read(d, &DeviceState::default())) {
        Ok(state) => (
            ConfigState {
                ac_state: state,
                battery_state: state,
            },
            Some("Noch keine Konfiguration, aktueller Gerätezustand übernommen".into()),
        ),
        Err(e) => (
            ConfigState::default(),
            Some(format!("Gerät nicht lesbar: {e}")),
        ),
    }
}

/// Moves an existing but unreadable config file aside before it is overwritten.
/// Loads fall back to defaults, so without this a single save silently replaced
/// the user's stored profiles, keyboard settings or presets.
fn backup_if_unreadable<T>(name: Option<&str>)
where
    T: Serialize + serde::de::DeserializeOwned + Default,
{
    let Ok(path) = confy::get_configuration_file_path(CONFIG_APP, name) else {
        return;
    };
    if path.exists() && confy::load::<T>(CONFIG_APP, name).is_err() {
        let _ = std::fs::rename(&path, path.with_extension("bak"));
    }
}

fn load_peripheral_config() -> PeripheralConfig {
    confy::load(CONFIG_APP, Some(PERIPHERAL_CONFIG)).unwrap_or_default()
}

/// Every supported keyboard with its stored settings; a connected keyboard
/// without stored settings starts from what the device reports.
fn peripheral_infos(peripherals: &Peripherals) -> Vec<PeripheralInfo> {
    let stored = load_peripheral_config();
    let connected = peripheral::connected();
    peripheral::PERIPHERALS
        .iter()
        .map(|p| {
            let pid = p.descriptor.pid;
            let is_connected = connected.iter().any(|c| c.descriptor.pid == pid);
            let state = stored
                .get(&peripheral::config_key(pid))
                .cloned()
                .or_else(|| {
                    is_connected
                        .then(|| {
                            peripherals
                                .with(pid, |d| Ok(peripheral::read_state(d)))
                                .ok()
                        })
                        .flatten()
                });
            PeripheralInfo {
                pid,
                name: p.descriptor.name,
                rows: p.rows,
                cols: p.cols,
                poll_rates: p.poll_rates,
                connected: is_connected,
                state,
            }
        })
        .collect()
}

#[tauri::command]
fn get_info(hid: tauri::State<Hid>, peripherals: tauri::State<Peripherals>) -> Info {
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
            .map(|b| Option_ {
                id: format!("{b:?}"),
                label: format!("{} %", b.to_percent()),
            })
            .collect(),
        cpu_boost: CpuBoost::value_variants()
            .iter()
            .map(|b| format!("{b:?}"))
            .collect(),
        gpu_boost: GpuBoost::value_variants()
            .iter()
            .map(|b| format!("{b:?}"))
            .collect(),
        config,
        notice,
        peripherals: peripheral_infos(&peripherals),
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
        peripherals_connected: peripheral::connected()
            .iter()
            .map(|p| p.descriptor.pid)
            .collect(),
    }
}

/// Persists the profiles. The tray picks the change up within a second;
/// without a running tray the active profile is applied directly.
#[tauri::command]
fn save_config(hid: tauri::State<Hid>, config: ConfigState) -> Result<String, String> {
    backup_if_unreadable::<ConfigState>(None);
    confy::store(CONFIG_APP, None, config).map_err(|e| format!("Speichern fehlgeschlagen: {e}"))?;
    if tray_running() {
        return Ok("Gespeichert".into());
    }
    let active = if power_status().0 {
        config.ac_state
    } else {
        config.battery_state
    };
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

/// Stores the settings of an external keyboard and applies them. Quick effects,
/// brightness and polling rate are kept by the keyboard itself; the tray
/// restores custom frames when the keyboard is plugged in again.
#[tauri::command]
fn peripheral_save(
    peripherals: tauri::State<Peripherals>,
    pid: u16,
    state: PeripheralState,
) -> Result<String, String> {
    let mut config = load_peripheral_config();
    let previous = config.insert(peripheral::config_key(pid), state.clone());
    backup_if_unreadable::<PeripheralConfig>(Some(PERIPHERAL_CONFIG));
    confy::store(CONFIG_APP, Some(PERIPHERAL_CONFIG), config)
        .map_err(|e| format!("Speichern fehlgeschlagen: {e}"))?;
    let p = peripheral::find(pid).ok_or("Unbekanntes Gerät")?;
    match peripherals.with(pid, |d| match &previous {
        Some(prev) => peripheral::apply_changes(d, p, prev, &state),
        None => peripheral::apply(d, p, &state),
    }) {
        Ok(()) => Ok("Gespeichert und angewendet".into()),
        Err(e) => Ok(format!("Gespeichert ({e})")),
    }
}

/// Named lighting presets for the external keyboards, kept in their own config file.
const PRESET_CONFIG: &str = "presets";

#[derive(Serialize, serde::Deserialize, Clone)]
struct Preset {
    name: String,
    effect: KbdEffect,
    #[serde(default)]
    frame: Option<peripheral::Frame>,
}

#[derive(Serialize, serde::Deserialize)]
struct PresetStore {
    presets: Vec<Preset>,
}

impl Default for PresetStore {
    fn default() -> Self {
        Self {
            presets: vec![Preset {
                name: "Terrakotta".into(),
                effect: KbdEffect::Static([0xc2, 0x41, 0x0c]),
                frame: None,
            }],
        }
    }
}

#[tauri::command]
fn get_presets() -> Vec<Preset> {
    confy::load::<PresetStore>(CONFIG_APP, Some(PRESET_CONFIG))
        .unwrap_or_default()
        .presets
}

#[tauri::command]
fn save_presets(presets: Vec<Preset>) -> Result<(), String> {
    backup_if_unreadable::<PresetStore>(Some(PRESET_CONFIG));
    confy::store(CONFIG_APP, Some(PRESET_CONFIG), PresetStore { presets })
        .map_err(|e| format!("Speichern fehlgeschlagen: {e}"))
}

/// Shows the lighting of an external keyboard immediately without saving it.
#[tauri::command]
fn peripheral_preview(
    peripherals: tauri::State<Peripherals>,
    pid: u16,
    state: PeripheralState,
) -> Result<(), String> {
    let p = peripheral::find(pid).ok_or("Unbekanntes Gerät")?;
    peripherals.with(pid, |d| peripheral::apply_lighting(d, p, &state))
}

/// Brings an already open window to the front; returns true if one was found.
#[cfg(windows)]
fn focus_existing_window() -> bool {
    use windows::core::w;
    use windows::Win32::UI::WindowsAndMessaging::{
        FindWindowW, IsIconic, SetForegroundWindow, ShowWindow, SW_RESTORE,
    };
    unsafe {
        let Ok(hwnd) = FindWindowW(None, w!("Blade Control")) else {
            return false;
        };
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
        .manage(Peripherals(Mutex::new(HashMap::new())))
        .invoke_handler(tauri::generate_handler![
            get_info,
            live,
            save_config,
            preview_keyboard,
            peripheral_save,
            peripheral_preview,
            get_presets,
            save_presets
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
