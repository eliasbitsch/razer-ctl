use anyhow::{ensure, Result};

/// Packet is the structure of the packet that is sent to the Razer HID device and received back.
/// Source https://github.com/Razer-Linux/razer-laptop-control-no-dkms/blob/main/razer_control_gui/src/device.rs.
#[derive(Debug)]
pub struct Packet {
    status: u8,
    id: u8,
    remaining_packets: u16,
    protocol_type: u8,
    data_size: u8,
    command_class: u8,
    command_id: u8,
    args: [u8; 80],
    crc: u8,
    reserved: u8,
}

enum CommandStatus {
    New = 0x00,
    Successful = 0x02,
    NotSupported = 0x05,
}

impl Packet {
    pub fn new(command: u16, args: &[u8]) -> Packet {
        let mut args_buffer = [0x00; 80];
        args_buffer[..args.len()].copy_from_slice(args);

        Packet {
            status: CommandStatus::New as u8,
            id: rand::random(),
            remaining_packets: 0x0000,
            protocol_type: 0x00,
            data_size: args.len() as u8,
            command_class: (command >> 8) as u8,
            command_id: (command & 0xff) as u8,
            args: args_buffer,
            crc: 0x00,
            reserved: 0x00,
        }
    }

    /// Some models (e.g. Blade 14 2022) only answer to a fixed transaction id.
    pub(crate) fn set_id(&mut self, id: u8) {
        self.id = id;
    }

    /// Some commands expect a fixed data size instead of the argument length.
    pub(crate) fn set_data_size(&mut self, size: u8) {
        self.data_size = size;
    }

    pub fn set_args(&mut self, args: &[u8]) {
        self.args[..args.len()].copy_from_slice(args)
    }

    pub fn get_args(&self) -> &[u8] {
        &self.args
    }

    pub fn ensure_matches_report(&self, report: &Packet) -> Result<()> {
        ensure!(
            (report.command_class, report.command_id, report.id)
                == (self.command_class, self.command_id, self.id),
            "Response does not match the report"
        );

        ensure!(
            self.remaining_packets == report.remaining_packets
            || (self.command_class, self.command_id) == (0x07, 0x92) /* 0x0792 (bho) has special handling */
            || (self.command_class, self.command_id) == (0x07, 0x8f), /* 0x078f max fan speed mode has special handling */
            "Response command does not match the report"
        );

        ensure!(
            self.status != CommandStatus::NotSupported as u8,
            "Command not supported"
        );

        ensure!(
            self.status == CommandStatus::Successful as u8,
            "Command failed with unknown status: {:02X?}",
            self.status
        );

        Ok(())
    }
}

pub(crate) const PACKET_LEN: usize = 90;

// Byte layout matches the former bincode 1 encoding (remaining_packets little-endian).
impl From<&Packet> for Vec<u8> {
    fn from(packet: &Packet) -> Vec<u8> {
        let mut buf = Vec::with_capacity(PACKET_LEN);
        buf.extend_from_slice(&[packet.status, packet.id]);
        buf.extend_from_slice(&packet.remaining_packets.to_le_bytes());
        buf.extend_from_slice(&[
            packet.protocol_type,
            packet.data_size,
            packet.command_class,
            packet.command_id,
        ]);
        buf.extend_from_slice(&packet.args);
        buf.extend_from_slice(&[packet.crc, packet.reserved]);
        // XOR checksum over everything between the transaction id and the crc byte
        buf[88] = buf[2..88].iter().fold(0, |crc, b| crc ^ b);
        buf
    }
}

impl TryFrom<&[u8]> for Packet {
    type Error = anyhow::Error;

    fn try_from(data: &[u8]) -> Result<Self, Self::Error> {
        ensure!(data.len() == PACKET_LEN, "Invalid raw data size");
        let mut args = [0u8; 80];
        args.copy_from_slice(&data[8..88]);
        Ok(Packet {
            status: data[0],
            id: data[1],
            remaining_packets: u16::from_le_bytes([data[2], data[3]]),
            protocol_type: data[4],
            data_size: data[5],
            command_class: data[6],
            command_id: data[7],
            args,
            crc: data[88],
            reserved: data[89],
        })
    }
}
