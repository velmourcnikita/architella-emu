//! Diagnostic run: prepare and bind the layer without starting the title.
//!
//! This is a read-only run. It reads the same files as `run`, reports the
//! environment and the time spent preparing, and never creates the game
//! process. `run --execute` keeps the full emulation path.

use std::{path::PathBuf, time::Instant};

use anyhow::{Context, Result};

use crate::{Console, Unimplemented};

pub fn run(exe: Option<PathBuf>, console: Console) -> Result<()> {
    let started = Instant::now();
    let cfg = larp_core::Config::load()?;

    println!("mode           debug-run (no title process)");
    println!(
        "cpu            avx2={} x86-64-v3 target",
        std::arch::is_x86_feature_detected!("avx2")
    );
    println!(
        "game_dir       {}",
        cfg.game_dir
            .as_ref()
            .map(|p| p.display().to_string())
            .unwrap_or_else(|| "(not set)".into())
    );
    println!("cache_dir      {}", cfg.cache_dir.display());
    println!("data_dir       {}", cfg.data_dir.display());

    let agility = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.join("D3D12").join("D3D12Core.dll")));
    let agility = match agility {
        Some(p) if p.is_file() => format!("ok ({})", p.display()),
        Some(p) => format!("missing ({})", p.display()),
        None => "unknown".into(),
    };
    println!("agility sdk    {agility}");

    let shaders = cfg.cache_subdir("shaders")?;
    let cached = std::fs::read_dir(&shaders)
        .map(|entries| entries.filter_map(Result::ok).count())
        .unwrap_or(0);
    println!("cached shaders {cached}");

    if let Some(exe) = exe {
        println!("title          {}", exe.display());
        let bind_started = Instant::now();
        crate::run::run(
            &exe,
            Unimplemented::Trap,
            false,
            false,
            console,
            None,
            None,
            &[],
        )
        .context("Preparing and binding the title without executing it")?;
        println!("bind_ms        {}", bind_started.elapsed().as_millis());
    } else {
        println!("title          (not given, environment check only)");
    }

    println!(
        "console        {}",
        match console {
            Console::SeriesX => "series-x",
            Console::SeriesS => "series-s",
        }
    );
    println!("total_ms       {}", started.elapsed().as_millis());
    Ok(())
}
