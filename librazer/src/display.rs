//! Refresh rate control of the primary display via the Win32 display settings API.

use anyhow::{bail, Result};
use windows::core::PCWSTR;
use windows::Win32::Graphics::Gdi::{
    ChangeDisplaySettingsW, EnumDisplaySettingsW, CDS_UPDATEREGISTRY, DEVMODEW,
    DISP_CHANGE_SUCCESSFUL, DM_DISPLAYFREQUENCY, ENUM_CURRENT_SETTINGS, ENUM_DISPLAY_SETTINGS_MODE,
};

fn mode(index: ENUM_DISPLAY_SETTINGS_MODE) -> Option<DEVMODEW> {
    let mut dm = DEVMODEW {
        dmSize: std::mem::size_of::<DEVMODEW>() as u16,
        ..Default::default()
    };
    unsafe { EnumDisplaySettingsW(PCWSTR::null(), index, &mut dm) }
        .as_bool()
        .then_some(dm)
}

pub fn current_refresh_rate() -> Result<u32> {
    match mode(ENUM_CURRENT_SETTINGS) {
        Some(dm) => Ok(dm.dmDisplayFrequency),
        None => bail!("EnumDisplaySettingsW failed"),
    }
}

/// Refresh rates offered for the current resolution and colour depth, ascending.
pub fn available_refresh_rates() -> Result<Vec<u32>> {
    let Some(cur) = mode(ENUM_CURRENT_SETTINGS) else {
        bail!("EnumDisplaySettingsW failed")
    };
    let mut rates: Vec<u32> = (0..)
        .map_while(|i| mode(ENUM_DISPLAY_SETTINGS_MODE(i)))
        .filter(|m| {
            (m.dmPelsWidth, m.dmPelsHeight, m.dmBitsPerPel)
                == (cur.dmPelsWidth, cur.dmPelsHeight, cur.dmBitsPerPel)
        })
        .map(|m| m.dmDisplayFrequency)
        .collect();
    rates.sort_unstable();
    rates.dedup();
    Ok(rates)
}

pub fn set_refresh_rate(hz: u32) -> Result<()> {
    let Some(mut dm) = mode(ENUM_CURRENT_SETTINGS) else {
        bail!("EnumDisplaySettingsW failed")
    };
    if dm.dmDisplayFrequency == hz {
        return Ok(());
    }
    dm.dmDisplayFrequency = hz;
    dm.dmFields = DM_DISPLAYFREQUENCY;
    let res = unsafe { ChangeDisplaySettingsW(Some(&dm), CDS_UPDATEREGISTRY) };
    if res != DISP_CHANGE_SUCCESSFUL {
        bail!("ChangeDisplaySettingsW returned {:?}", res);
    }
    Ok(())
}
