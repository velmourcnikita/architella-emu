//! Discord Rich Presence over the local Discord IPC pipe.
//!
//! Hand-rolled against the Discord IPC protocol so the launcher needs no new
//! crates (the release build runs with `--locked`, and adding a dependency
//! would require regenerating `Cargo.lock`). A session opens one connection
//! that keeps the activity alive by answering PING frames; clearing it opens
//! a second short-lived connection whose empty activity supersedes the old
//! one. The first session's reader exits on EOF or at the next PING after the
//! stop flag is set.

use std::{
    fs::{File, OpenOptions},
    io::Read,
    sync::atomic::{AtomicBool, Ordering},
    thread,
    time::{SystemTime, UNIX_EPOCH},
    path::Path,
};

use serde_json::json;

/// Discord application client id attributed to the presence. The launcher
/// shows details, state and elapsed time without any uploaded art; replace
/// with the project's own application id once one is registered on
/// discord.com to attach a large image.
const CLIENT_ID: &str = "1428271598083211345";

static STOP: AtomicBool = AtomicBool::new(false);

const OP_HANDSHAKE: u32 = 0;
const OP_FRAME: u32 = 1;
const OP_PING: u32 = 3;
const OP_PONG: u32 = 4;

pub enum Presence {
    /// A session thread is keeping the activity alive.
    Started,
    /// Discord's pipe was absent — Discord is not running.
    Unavailable,
}

fn nonce() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.subsec_nanos() as u64)
        ^ (std::process::id() as u64) << 32;
    format!("{nanos:016x}")
}

#[cfg(windows)]
fn connect() -> Option<File> {
    (0..10).find_map(|i| {
        OpenOptions::new()
            .read(true)
            .write(true)
            .open(format!(r"\\.\pipe\discord-ipc-{i}"))
            .ok()
    })
}

#[cfg(not(windows))]
fn connect() -> Option<File> {
    None
}

fn write_frame(pipe: &mut File, op: u32, payload: &str) -> std::io::Result<()> {
    use std::io::Write;
    pipe.write_all(&op.to_le_bytes())?;
    pipe.write_all(&(payload.len() as u32).to_le_bytes())?;
    pipe.write_all(payload.as_bytes())
}

fn read_frame(pipe: &mut File) -> std::io::Result<(u32, String)> {
    let mut header = [0u8; 8];
    pipe.read_exact(&mut header)?;
    let op = u32::from_le_bytes(header[..4].try_into().expect("header op is 4 bytes"));
    let len = u32::from_le_bytes(header[4..].try_into().expect("header len is 4 bytes"));
    let mut payload = vec![0u8; len as usize];
    pipe.read_exact(&mut payload)?;
    Ok((op, String::from_utf8_lossy(&payload).into_owned()))
}

fn handshake(pipe: &mut File) -> std::io::Result<()> {
    write_frame(
        pipe,
        OP_HANDSHAKE,
        &json!({"v": 1, "client_id": CLIENT_ID}).to_string(),
    )?;
    let _ = read_frame(pipe)?; // Ready frame
    Ok(())
}

fn set_activity(pipe: &mut File, activity: serde_json::Value) -> std::io::Result<()> {
    let payload = json!({
        "cmd": "SET_ACTIVITY",
        "args": {"pid": std::process::id(), "activity": activity},
        "nonce": nonce(),
    });
    write_frame(pipe, OP_FRAME, &payload.to_string())
}

fn activity(title: &str, start: u64) -> serde_json::Value {
    json!({
        "details": format!("Playing {title}"),
        "state": "via Architella Emu",
        "timestamps": {"start": start},
    })
}

fn title_of(game_dir: &Path) -> String {
    game_dir
        .file_name()
        .map_or_else(|| "the game".into(), |n| n.to_string_lossy().into_owned())
}

/// Shows "Playing <game>" for the session and keeps it alive until
/// [`clear_session`] or Discord disconnects. Returns [`Presence::Unavailable`]
/// without spawning anything when no Discord pipe can be opened.
pub fn start_session(game_dir: &Path) -> Presence {
    STOP.store(false, Ordering::SeqCst);
    let Some(mut pipe) = connect() else {
        return Presence::Unavailable;
    };
    let title = title_of(game_dir);
    thread::spawn(move || {
        if handshake(&mut pipe).is_err() {
            return;
        }
        let start = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |d| d.as_secs());
        if set_activity(&mut pipe, activity(&title, start)).is_err() {
            return;
        }
        loop {
            if STOP.load(Ordering::SeqCst) {
                break;
            }
            match read_frame(&mut pipe) {
                // Discord expects a PONG echo for every PING it sends.
                Ok((OP_PING, payload)) => {
                    let _ = write_frame(&mut pipe, OP_PONG, &payload);
                }
                Ok(_) => {}
                Err(_) => break,
            }
        }
    });
    Presence::Started
}

/// Clears the presence with a superseding empty activity on a fresh
/// connection, so it works even when the session reader is parked in a
/// blocking read.
pub fn clear_session() {
    STOP.store(true, Ordering::SeqCst);
    thread::spawn(|| {
        let Some(mut pipe) = connect() else {
            return;
        };
        if handshake(&mut pipe).is_ok() {
            let _ = set_activity(&mut pipe, serde_json::Value::Null);
        }
    });
}
