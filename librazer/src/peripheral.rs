//! External Razer keyboards. They use the extended matrix protocol (class 0x0f)
//! instead of the laptop keyboard commands; byte layouts follow OpenRazer.

use crate::descriptor::Descriptor;
use crate::device::Device;
use crate::packet::Packet;
use crate::types::{KbdEffect, Rgb};

use anyhow::{bail, Result};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

const VARSTORE: u8 = 0x01;
const BACKLIGHT_LED: u8 = 0x05;

pub struct Peripheral {
    pub descriptor: Descriptor,
    pub rows: usize,
    pub cols: usize,
    pub poll_rates: &'static [u16],
}

pub const PERIPHERALS: &[Peripheral] = &[Peripheral {
    descriptor: Descriptor {
        model_number_prefix: "",
        name: "Razer BlackWidow V4",
        pid: 0x0287,
        features: &["kbd-backlight", "kbd-rgb", "poll-rate"],
        init_cmds: &[],
        transaction_id: Some(0x1f),
    },
    // rows 6 and 7 are the underglow strip
    rows: 8,
    cols: 23,
    poll_rates: &[125, 250, 500, 1000, 2000, 4000, 8000],
}];

/// One colour per matrix position, `rows` x `cols`.
pub type Frame = Vec<Vec<Rgb>>;

/// Settings of one peripheral as stored in the shared config.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct PeripheralState {
    pub brightness: u8,
    pub effect: KbdEffect,
    #[serde(default)]
    pub frame: Option<Frame>,
    #[serde(default)]
    pub poll_rate: Option<u16>,
}

/// Stored peripheral settings keyed by the product id as hex string ("0287").
pub type PeripheralConfig = BTreeMap<String, PeripheralState>;

pub fn config_key(pid: u16) -> String {
    format!("{pid:04x}")
}

pub fn find(pid: u16) -> Option<&'static Peripheral> {
    PERIPHERALS.iter().find(|p| p.descriptor.pid == pid)
}

/// Supported peripherals that are plugged in right now.
pub fn connected() -> Vec<&'static Peripheral> {
    let Ok(pids) = Device::connected_pids() else {
        return vec![];
    };
    PERIPHERALS
        .iter()
        .filter(|p| pids.contains(&p.descriptor.pid))
        .collect()
}

pub fn open(peripheral: &Peripheral) -> Result<Device> {
    Device::open_probed(peripheral.descriptor.clone(), |d| get_brightness(d).is_ok())
}

fn effect_args(effect: &KbdEffect) -> Vec<u8> {
    let base = |id: u8, rest: &[u8]| {
        let mut v = vec![VARSTORE, BACKLIGHT_LED, id];
        v.extend_from_slice(rest);
        v
    };
    match *effect {
        KbdEffect::Off => base(0x00, &[0, 0, 0]),
        KbdEffect::Static(c) => base(0x01, &[0, 0, 1, c[0], c[1], c[2]]),
        KbdEffect::BreathingRandom => base(0x02, &[0, 0, 0]),
        KbdEffect::Breathing(c) => base(0x02, &[1, 0, 1, c[0], c[1], c[2]]),
        KbdEffect::BreathingDual(a, b) => {
            base(0x02, &[2, 0, 2, a[0], a[1], a[2], b[0], b[1], b[2]])
        }
        KbdEffect::Spectrum => base(0x03, &[0, 0, 0]),
        KbdEffect::Wave(dir) => base(0x04, &[dir as u8, 0x28, 0]),
        KbdEffect::Reactive(speed, c) => base(0x05, &[0, speed.clamp(1, 4), 1, c[0], c[1], c[2]]),
        KbdEffect::Starlight(speed, c) => base(0x07, &[0, speed.clamp(1, 3), 1, c[0], c[1], c[2]]),
        // the custom effect draws the frame buffer and is not stored on the device
        KbdEffect::Custom => vec![0, 0, 0x08, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    }
}

pub fn set_effect(device: &Device, effect: &KbdEffect) -> Result<()> {
    let packet = Packet::new(0x0f02, &effect_args(effect));
    if *effect == KbdEffect::Custom {
        device.send_unchecked(packet)
    } else {
        device.send(packet).map(|_| ())
    }
}

/// Uploads all rows of `frame` and switches to the custom effect.
pub fn set_frame(device: &Device, peripheral: &Peripheral, frame: &Frame) -> Result<()> {
    if frame.len() != peripheral.rows || frame.iter().any(|r| r.len() != peripheral.cols) {
        bail!("frame must be {}x{}", peripheral.rows, peripheral.cols);
    }
    for (row, keys) in frame.iter().enumerate() {
        let mut args = vec![0, 0, row as u8, 0, (peripheral.cols - 1) as u8];
        args.extend(keys.iter().flatten());
        let mut packet = Packet::new(0x0f03, &args);
        packet.set_data_size(0x47);
        device.send_unchecked(packet)?;
    }
    set_effect(device, &KbdEffect::Custom)
}

pub fn get_brightness(device: &Device) -> Result<u8> {
    let response = device.send(Packet::new(0x0f84, &[VARSTORE, BACKLIGHT_LED, 0]))?;
    Ok(response.get_args()[2])
}

pub fn set_brightness(device: &Device, brightness: u8) -> Result<()> {
    device.send(Packet::new(0x0f04, &[VARSTORE, BACKLIGHT_LED, brightness]))?;
    Ok(())
}

const POLL_CODES: &[(u16, u8)] = &[
    (8000, 0x01),
    (4000, 0x02),
    (2000, 0x04),
    (1000, 0x08),
    (500, 0x10),
    (250, 0x20),
    (125, 0x40),
];

pub fn get_poll_rate(device: &Device) -> Result<u16> {
    let response = device.send(Packet::new(0x00c0, &[0]))?;
    let code = response.get_args()[1];
    match POLL_CODES.iter().find(|(_, c)| *c == code) {
        Some((hz, _)) => Ok(*hz),
        None => bail!("unknown polling rate code {code:#04x}"),
    }
}

pub fn set_poll_rate(device: &Device, hz: u16) -> Result<()> {
    let Some((_, code)) = POLL_CODES.iter().find(|(r, _)| *r == hz) else {
        bail!("unsupported polling rate {hz} Hz");
    };
    device.send(Packet::new(0x0040, &[0x00, *code]))?;
    Ok(())
}

/// Lighting only: the effect, or the frame when the effect is custom.
pub fn apply_lighting(
    device: &Device,
    peripheral: &Peripheral,
    state: &PeripheralState,
) -> Result<()> {
    match (&state.effect, &state.frame) {
        (KbdEffect::Custom, Some(frame)) => set_frame(device, peripheral, frame),
        (effect, _) => set_effect(device, effect),
    }
}

pub fn apply(device: &Device, peripheral: &Peripheral, state: &PeripheralState) -> Result<()> {
    set_brightness(device, state.brightness)?;
    apply_lighting(device, peripheral, state)?;
    if let Some(hz) = state.poll_rate {
        set_poll_rate(device, hz)?;
    }
    Ok(())
}

/// Sends only what differs from `prev`; re-sending unchanged lighting makes the
/// keyboard briefly show its previous effect.
pub fn apply_changes(
    device: &Device,
    peripheral: &Peripheral,
    prev: &PeripheralState,
    state: &PeripheralState,
) -> Result<()> {
    if state.brightness != prev.brightness {
        set_brightness(device, state.brightness)?;
    }
    let lighting_changed = state.effect != prev.effect
        || (state.effect == KbdEffect::Custom && state.frame != prev.frame);
    if lighting_changed {
        apply_lighting(device, peripheral, state)?;
    }
    if let Some(hz) = state.poll_rate.filter(|hz| Some(*hz) != prev.poll_rate) {
        set_poll_rate(device, hz)?;
    }
    Ok(())
}

/// Settings to start from when nothing is stored for a device yet.
pub fn read_state(device: &Device) -> PeripheralState {
    PeripheralState {
        brightness: get_brightness(device).unwrap_or(255),
        effect: KbdEffect::Spectrum,
        frame: None,
        poll_rate: get_poll_rate(device).ok(),
    }
}
