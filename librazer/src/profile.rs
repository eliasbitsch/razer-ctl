//! Persisted AC/battery profiles shared by razer-tray and razer-gui.

use crate::types::{
    BatteryCare, CpuBoost, FanMode, GpuBoost, KbdEffect, KbdFrame, LightsAlwaysOn, LogoMode,
};
use crate::{command, device};
use anyhow::Result;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(from = "FanSpeedRepr")]
pub enum FanSpeed {
    Auto,
    Manual { fan1: u16, fan2: u16 },
}

/// Wire format for [`FanSpeed`]. `untagged` keeps configs written by older builds
/// readable: they serialized the newtype variant as `Manual = <rpm>`, which meant
/// that rpm for both fans. Current builds write `Manual = { fan1 = ..., fan2 = ... }`.
#[derive(Deserialize)]
#[serde(untagged)]
enum FanSpeedRepr {
    // field name intentionally matches the old TOML key `Manual`
    #[allow(non_snake_case)]
    Legacy {
        Manual: u16,
    },
    Current(FanSpeedWire),
}

#[derive(Deserialize)]
enum FanSpeedWire {
    Auto,
    Manual { fan1: u16, fan2: u16 },
}

impl From<FanSpeedRepr> for FanSpeed {
    fn from(repr: FanSpeedRepr) -> Self {
        match repr {
            FanSpeedRepr::Legacy { Manual } => FanSpeed::Manual {
                fan1: Manual,
                fan2: Manual,
            },
            FanSpeedRepr::Current(FanSpeedWire::Auto) => FanSpeed::Auto,
            FanSpeedRepr::Current(FanSpeedWire::Manual { fan1, fan2 }) => {
                FanSpeed::Manual { fan1, fan2 }
            }
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub enum PerfMode {
    Battery,
    Silent,
    Balanced,
    Performance,
    Hyperboost,
    Custom(CpuBoost, GpuBoost),
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct LightsMode {
    pub logo_mode: LogoMode,
    pub keyboard_brightness: u8,
    pub always_on: LightsAlwaysOn,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct FanRpm {
    pub fan1: u16,
    pub fan2: u16,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct DeviceState {
    pub perf_mode: PerfMode,
    pub lights_mode: LightsMode,
    pub battery_care: BatteryCare,
    pub fan_speed: FanSpeed,
    /// Keyboard RGB effect; None leaves the keyboard untouched.
    #[serde(default)]
    pub kbd_effect: Option<KbdEffect>,
    /// Per-key colours used when `kbd_effect` is `Custom`.
    #[serde(default)]
    pub kbd_frame: Option<KbdFrame>,
    /// Display refresh rate in Hz; None leaves the display untouched.
    #[serde(default)]
    pub refresh_rate: Option<u32>,
}

impl DeviceState {
    /// Reads the hardware state. Keyboard RGB and refresh rate cannot be queried
    /// from the device, so they are taken over from `prev`.
    pub fn read(device: &device::Device, prev: &DeviceState) -> Result<Self> {
        // one round of perf/fan queries serves both the perf mode and the fan speed read-back
        let (raw_perf_mode, fan_mode) = command::get_perf_mode(device)?;
        let perf_mode = match raw_perf_mode {
            crate::types::PerfMode::Battery => PerfMode::Battery,
            crate::types::PerfMode::Silent => PerfMode::Silent,
            crate::types::PerfMode::Balanced => PerfMode::Balanced,
            crate::types::PerfMode::Performance => PerfMode::Performance,
            crate::types::PerfMode::Hyperboost => PerfMode::Hyperboost,
            crate::types::PerfMode::Custom => {
                let cpu_boost = command::get_cpu_boost(device)?;
                let gpu_boost = command::get_gpu_boost(device)?;
                PerfMode::Custom(cpu_boost, gpu_boost)
            }
        };

        let fan_speed = match fan_mode {
            FanMode::Auto => FanSpeed::Auto,
            FanMode::Manual => {
                let fan1 = command::get_fan_rpm(device, crate::types::FanZone::Zone1)?;
                let fan2 = command::get_fan_rpm(device, crate::types::FanZone::Zone2)?;
                FanSpeed::Manual { fan1, fan2 }
            }
        };
        let lights_mode = LightsMode {
            logo_mode: command::get_logo_mode(device)?,
            keyboard_brightness: command::get_keyboard_brightness(device)?,
            always_on: command::get_lights_always_on(device)?,
        };

        let battery_care = command::get_battery_care(device)?;

        Ok(Self {
            perf_mode,
            lights_mode,
            battery_care,
            fan_speed,
            kbd_effect: prev.kbd_effect,
            kbd_frame: prev.kbd_frame,
            refresh_rate: prev.refresh_rate,
        })
    }

    pub fn apply(&self, device: &device::Device) -> Result<()> {
        match self.perf_mode {
            PerfMode::Battery => command::set_perf_mode(device, crate::types::PerfMode::Battery),
            PerfMode::Silent => command::set_perf_mode(device, crate::types::PerfMode::Silent),
            PerfMode::Balanced => {
                command::set_perf_mode(device, crate::types::PerfMode::Balanced)
            }
            PerfMode::Performance => {
                command::set_perf_mode(device, crate::types::PerfMode::Performance)
            }
            PerfMode::Hyperboost => {
                command::set_perf_mode(device, crate::types::PerfMode::Hyperboost)
            }
            PerfMode::Custom(cpu_boost, gpu_boost) => {
                command::set_perf_mode(device, crate::types::PerfMode::Custom)?;
                command::set_cpu_boost(device, cpu_boost)?;
                command::set_gpu_boost(device, gpu_boost)
            }
        }?;

        match self.fan_speed {
            FanSpeed::Auto => command::set_fan_mode(device, crate::types::FanMode::Auto),
            FanSpeed::Manual { fan1, fan2 } => {
                command::set_fan_mode(device, crate::types::FanMode::Manual)?;
                command::set_fan_rpm_zone(device, crate::types::FanZone::Zone1, fan1, false)?;
                command::set_fan_rpm_zone(device, crate::types::FanZone::Zone2, fan2, false)
            }
        }?;

        match self.lights_mode.logo_mode {
            LogoMode::Static => command::set_logo_mode(device, LogoMode::Static),
            LogoMode::Breathing => command::set_logo_mode(device, LogoMode::Breathing),
            LogoMode::Off => command::set_logo_mode(device, LogoMode::Off),
        }?;

        command::set_keyboard_brightness(device, self.lights_mode.keyboard_brightness)?;
        command::set_lights_always_on(device, self.lights_mode.always_on)?;
        command::set_battery_care(device, self.battery_care)?;
        self.apply_extras(device)
    }

    /// Applies only keyboard RGB and refresh rate.
    pub fn apply_extras(&self, device: &device::Device) -> Result<()> {
        match (self.kbd_effect, self.kbd_frame) {
            (Some(KbdEffect::Custom), Some(frame)) => command::set_kbd_frame(device, &frame)?,
            (Some(effect), _) => command::set_kbd_effect(device, effect)?,
            (None, _) => (),
        }

        #[cfg(windows)]
        if let Some(hz) = self.refresh_rate {
            // a display that refuses the mode must not break the device profile
            if let Err(e) = crate::display::set_refresh_rate(hz) {
                log::warn!("could not set refresh rate {hz} Hz: {e:?}");
            }
        }
        Ok(())
    }

    pub fn perf_delta(&self, cpu_boost: Option<CpuBoost>, gpu_boost: Option<GpuBoost>) -> Self {
        DeviceState {
            perf_mode: if let PerfMode::Custom(cb, gb) = self.perf_mode {
                PerfMode::Custom(cpu_boost.unwrap_or(cb), gpu_boost.unwrap_or(gb))
            } else {
                PerfMode::Custom(
                    cpu_boost.unwrap_or(CpuBoost::Boost),
                    gpu_boost.unwrap_or(GpuBoost::High),
                )
            },
            ..*self
        }
    }
}

impl Default for DeviceState {
    fn default() -> Self {
        Self {
            perf_mode: PerfMode::Performance,
            lights_mode: LightsMode {
                logo_mode: LogoMode::Off,
                keyboard_brightness: 0,
                always_on: LightsAlwaysOn::Disable,
            },
            battery_care: BatteryCare::Percent80,
            fan_speed: FanSpeed::Auto,
            kbd_effect: None,
            kbd_frame: None,
            refresh_rate: None,
        }
    }
}

pub trait DeviceStateDelta<T> {
    fn delta(&self, property: T) -> Self;
}

impl DeviceStateDelta<CpuBoost> for DeviceState {
    fn delta(&self, cpu_boost: CpuBoost) -> Self {
        self.perf_delta(Some(cpu_boost), None)
    }
}

impl DeviceStateDelta<GpuBoost> for DeviceState {
    fn delta(&self, gpu_boost: GpuBoost) -> Self {
        self.perf_delta(None, Some(gpu_boost))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct ConfigState {
    pub ac_state: DeviceState,
    pub battery_state: DeviceState,
}

impl Default for ConfigState {
    fn default() -> Self {
        Self {
            ac_state: DeviceState {
                ..Default::default()
            },
            battery_state: DeviceState {
                perf_mode: PerfMode::Battery,
                ..Default::default()
            },
        }
    }
}

