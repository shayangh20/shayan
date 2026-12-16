// GarageOS Desktop Shell — پوستهٔ Tauri دور سرور محلی Next.js
// جریان کار: پنجرهٔ اسپلش (مخفی) → آمادهسازی دیتابیس → اجرای node server.js
// → انتظار برای پورت → ناوبری به http://127.0.0.1:PORT → نمایش پنجره.
// بستن پنجره بعد از آمادهباش = مینیمایز به System Tray؛ خروج فقط از منوی تری.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    fs::{self, File},
    net::{SocketAddr, TcpListener, TcpStream},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
    thread,
    time::{Duration, Instant},
};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

use tauri::{
    menu::{CheckMenuItem, Menu, MenuEvent, MenuItem, PredefinedMenuItem},
    path::BaseDirectory,
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    App, AppHandle, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder,
};
use tauri_plugin_autostart::ManagerExt;

const APP_NAME: &str = "GarageOS";
const PORT_BASE: u16 = 17811;
const PORT_TRIES: u16 = 20;
const START_TIMEOUT: Duration = Duration::from_secs(120);
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

// وضعیت پوسته: پروسهٔ node، مسیر دادهها و آمادهبودن سرور
struct ShellState {
    child: Mutex<Option<Child>>,
    data_dir: PathBuf,
    ready: AtomicBool,
}

fn main() {
    let app = tauri::Builder::default()
        // اولین پلاگین باید single-instance باشد تا اجرای دوم فقط پنجرهٔ موجود را جلو بیاورد
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.unminimize();
                let _ = win.show();
                let _ = win.set_focus();
            }
        }))
        .plugin(tauri_plugin_autostart::Builder::new().app_name(APP_NAME).build())
        .setup(|app| Ok(bootstrap(app)?))
        .build(tauri::generate_context!())
        .expect("ساخت پوستهٔ GarageOS ناموفق بود");
    app.run(|app, event| {
        if let RunEvent::Exit = event {
            shutdown_server(app);
        }
    });
}

// ---------- راهاندازی ----------

fn bootstrap(app: &mut App) -> Result<(), String> {
    let handle = app.handle().clone();

    // ۱) پنجرهٔ اصلی: اول مخفی با صفحهٔ اسپلش
    let win = WebviewWindowBuilder::new(&handle, "main", WebviewUrl::App("index.html".into()))
        .title(APP_NAME)
        .inner_size(1240.0, 780.0)
        .min_inner_size(960.0, 600.0)
        .visible(false)
        .build()
        .map_err(|e| format!("ایجاد پنجرهٔ اصلی: {e}"))?;

    // ۲) مسیرهای داخل بسته (Resource)
    let node_exe = resolve(&handle, "node/node.exe")?;
    let app_dir = resolve(&handle, "app")?;
    let seed_db = resolve(&handle, "seed/custom.db")?;
    let schema_file = resolve(&handle, "prisma/schema.prisma")?;
    let prisma_cli = resolve(&handle, "tools/node_modules/prisma/build/index.js")?;

    // ۳) مسیر دادههای قابل نوشتن
    let data_dir = std::env::var("GARAGEOS_DATA_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| pick_data_dir(&app_dir, &handle));
    fs::create_dir_all(data_dir.join("db")).map_err(|e| format!("ایجاد پوشهٔ داده: {e}"))?;
    fs::create_dir_all(data_dir.join("logs")).map_err(|e| format!("ایجاد پوشهٔ گزارش: {e}"))?;
    let log_path = data_dir.join("logs").join("shell.log");
    log(&log_path, "GarageOS shell starting");

    // ۴) محیط: DATABASE_URL + تنظیمات اختیاری از garageos.env (مثل SYNC_MODE)
    let env_overrides = read_env_file(&data_dir.join("garageos.env"));
    let default_db_url = format!(
        "file:{}",
        data_dir.join("db").join("custom.db").to_string_lossy().replace('\\', "/")
    );
    let db_url = match env_overrides.iter().find(|(k, _)| k == "DATABASE_URL") {
        Some((_, v)) => absolutize_db_url(v, &data_dir),
        None => default_db_url,
    };
    log(&log_path, &format!("data dir: {}", data_dir.display()));
    log(&log_path, &format!("database: {db_url}"));

    // ۵) دیتابیس: کپی نسخهٔ اولیه در اجرای اول + db push فقط وقتی schema عوض شده
    prepare_database(&db_path_of(&db_url), &seed_db, &schema_file, &prisma_cli, &node_exe, &db_url, &log_path)?;

    // ۶) پورت آزاد + اجرای سرور
    let port = find_free_port();
    let child = spawn_server(&node_exe, &app_dir, port, &db_url, &env_overrides, &log_path)
        .map_err(|e| format!("اجرای سرور محلی: {e}"))?;

    // ۷) وضعیت مشترک
    app.manage(ShellState {
        child: Mutex::new(Some(child)),
        data_dir: data_dir.clone(),
        ready: AtomicBool::new(false),
    });

    // ۸) منوی System Tray
    build_tray(app, &data_dir).map_err(|e| format!("ساخت تری: {e}"))?;

    // ۹) بعد از آماده شدن: بستن پنجره = مخفی به تری
    let win_close = win.clone();
    let handle_close = handle.clone();
    win.on_window_event(move |event| {
        if let tauri::WindowEvent::CloseRequested { api, .. } = event {
            let ready = handle_close
                .state::<ShellState>()
                .ready
                .load(Ordering::SeqCst);
            if ready {
                api.prevent_close();
                let _ = win_close.hide();
            }
        }
    });

    // ۱۰) انتظار برای سرور در پسزمینه، بعد ناوبری و نمایش پنجره
    let win_wait = win.clone();
    let handle_wait = handle.clone();
    let log_wait = log_path.clone();
    thread::spawn(move || {
        let state = handle_wait.state::<ShellState>();
        let ok = wait_for_port(port, START_TIMEOUT, || server_running(&handle_wait));
        if ok {
            let url = format!("http://127.0.0.1:{port}/");
            let _ = win_wait.eval(&format!("location.replace('{url}')"));
            let _ = win_wait.show();
            let _ = win_wait.set_focus();
            state.ready.store(true, Ordering::SeqCst);
            log(&log_wait, &format!("ready on {url}"));
        } else {
            log(&log_wait, "server did not become ready — showing error page");
            let enc = encode_uri(&log_wait.to_string_lossy());
            let _ = win_wait.eval(&format!("location.replace('error.html?log={enc}')"));
            let _ = win_wait.show();
            let _ = win_wait.set_focus();
        }
    });

    Ok(())
}

fn db_path_of(db_url: &str) -> PathBuf {
    let raw = db_url.strip_prefix("file:").unwrap_or(db_url);
    PathBuf::from(raw)
}

fn pick_data_dir(app_dir: &Path, handle: &AppHandle) -> PathBuf {
    // اولویت: کنار خود برنامه اگر قابل نوشتن است (پارتیت پرکاربر) وگرنه LocalAppData
    if is_writable(app_dir) {
        app_dir.to_path_buf()
    } else {
        handle
            .path()
            .app_local_data_dir()
            .unwrap_or_else(|_| std::env::temp_dir().join(APP_NAME))
    }
}

fn prepare_database(
    db_path: &Path,
    seed_db: &Path,
    schema_file: &Path,
    prisma_cli: &Path,
    node_exe: &Path,
    db_url: &str,
    log_path: &Path,
) -> Result<(), String> {
    if !db_path.exists() {
        if seed_db.exists() {
            fs::copy(seed_db, db_path)
                .map_err(|e| format!("کپی دیتابیس اولیه: {e}"))?;
            log(log_path, "seeded fresh database from bundle");
        } else {
            log(log_path, "no seed db bundled — db push will create it");
        }
    }
    let schema_bytes = fs::read(schema_file).map_err(|e| format!("خواندن schema: {e}"))?;
    let marker = db_path.parent().unwrap_or(db_path).join("schema.prisma.used");
    let needs_push = match fs::read(&marker) {
        Ok(bytes) => bytes != schema_bytes,
        Err(_) => true,
    };
    if needs_push {
        log(log_path, "schema changed — running prisma db push");
        run_db_push(node_exe, prisma_cli, db_url, log_path)?;
        fs::write(&marker, &schema_bytes).map_err(|e| format!("نوشتن مارکر schema: {e}"))?;
        log(log_path, "db push finished");
    }
    Ok(())
}

fn run_db_push(
    node_exe: &Path,
    prisma_cli: &Path,
    db_url: &str,
    log_path: &Path,
) -> Result<(), String> {
    let mut cmd = Command::new(node_exe);
    cmd.arg(prisma_cli)
        .args(["db", "push", "--skip-generate"])
        .env("DATABASE_URL", db_url)
        .env("PRISMA_HIDE_UPDATE_MESSAGE", "1")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    hide_console(&mut cmd);
    let out = cmd.output().map_err(|e| format!("اجرای prisma db push: {e}"))?;
    let stdout = String::from_utf8_lossy(&out.stdout);
    let stderr = String::from_utf8_lossy(&out.stderr);
    log(log_path, &format!("db push stdout: {}", tail(&stdout, 1500)));
    log(log_path, &format!("db push stderr: {}", tail(&stderr, 1500)));
    if !out.status.success() {
        return Err("ارتقای دیتابیس (db push) ناموفق بود — جزئیات در shell.log".into());
    }
    Ok(())
}

fn spawn_server(
    node_exe: &Path,
    app_dir: &Path,
    port: u16,
    db_url: &str,
    env_overrides: &[(String, String)],
    log_path: &Path,
) -> Result<Child, String> {
    let out_log = File::options()
        .create(true)
        .append(true)
        .open(log_path)
        .map_err(|e| format!("بازکردن فایل گزارش: {e}"))?;
    let err_log = File::options()
        .create(true)
        .append(true)
        .open(log_path)
        .map_err(|e| format!("بازکردن فایل گزارش: {e}"))?;

    let mut cmd = Command::new(node_exe);
    cmd.arg("server.js")
        .current_dir(app_dir)
        .env("PORT", port.to_string())
        .env("HOSTNAME", "127.0.0.1")
        .env("NODE_ENV", "production")
        .env("NEXT_TELEMETRY_DISABLED", "1")
        .env("DATABASE_URL", db_url)
        .stdin(Stdio::null())
        .stdout(out_log)
        .stderr(err_log);
    for (k, v) in env_overrides {
        if k != "DATABASE_URL" {
            cmd.env(k, v);
        }
    }
    hide_console(&mut cmd);
    log(log_path, &format!("spawning node server.js on port {port}"));
    cmd.spawn().map_err(|e| format!("spawn: {e}"))
}

fn shutdown_server(app: &AppHandle) {
    if let Some(state) = app.try_state::<ShellState>() {
        if let Ok(mut guard) = state.child.lock() {
            if let Some(mut child) = guard.take() {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    }
}

// ---------- System Tray ----------

fn build_tray(app: &mut App, data_dir: &Path) -> Result<(), String> {
    let autostart_on = app.autolaunch().is_enabled().unwrap_or(false);
    let show_item =
        MenuItem::with_id(app, "show", "نمایش GarageOS", true, None::<&str>).map_err(es)?;
    let data_item =
        MenuItem::with_id(app, "data", "بازکردن پوشهٔ دادهها", true, None::<&str>).map_err(es)?;
    let auto_item = CheckMenuItem::with_id(
        app,
        "autostart",
        "شروع خودکار با ویندوز",
        true,
        autostart_on,
        None::<&str>,
    )
    .map_err(es)?;
    let quit_item = MenuItem::with_id(app, "quit", "خروج کامل", true, None::<&str>).map_err(es)?;
    let sep1 = PredefinedMenuItem::separator(app).map_err(es)?;
    let sep2 = PredefinedMenuItem::separator(app).map_err(es)?;
    let menu = Menu::with_items(
        app,
        &[&show_item, &sep1, &data_item, &auto_item, &sep2, &quit_item],
    )
    .map_err(es)?;

    let data_dir_owned = data_dir.to_path_buf();
    TrayIconBuilder::with_id("main")
        .icon(
            app.default_window_icon()
                .cloned()
                .ok_or_else(|| "آیکون برنامه در بسته یافت نشد".to_string())?,
        )
        .tooltip(APP_NAME)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, event: MenuEvent| {
            on_menu_event(app, &event, &data_dir_owned);
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                if let Some(w) = tray.app_handle().get_webview_window("main") {
                    let _ = w.unminimize();
                    let _ = w.show();
                    let _ = w.set_focus();
                }
            }
        })
        .build(app)
        .map_err(es)?;
    Ok(())
}

fn on_menu_event(app: &AppHandle, event: &MenuEvent, data_dir: &Path) {
    match event.id().as_ref() {
        "show" => {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.show();
                let _ = w.set_focus();
            }
        }
        "data" => open_in_explorer(data_dir),
        "autostart" => {
            let manager = app.autolaunch();
            let result = if manager.is_enabled().unwrap_or(false) {
                manager.disable()
            } else {
                manager.enable()
            };
            if let Err(e) = result {
                if let Some(state) = app.try_state::<ShellState>() {
                    log(&state.data_dir.join("logs").join("shell.log"), &format!("autostart toggle: {e}"));
                }
            }
        }
        "quit" => app.exit(0),
        _ => {}
    }
}

// ---------- ابزارهای کمکی ----------

fn resolve(handle: &AppHandle, rel: &str) -> Result<PathBuf, String> {
    handle
        .path()
        .resolve(rel, BaseDirectory::Resource)
        .map_err(|e| format!("resolve {rel}: {e}"))
}

fn es(e: tauri::Error) -> String {
    e.to_string()
}

#[cfg(windows)]
fn hide_console(cmd: &mut Command) {
    cmd.creation_flags(CREATE_NO_WINDOW);
}

#[cfg(not(windows))]
fn hide_console(_cmd: &mut Command) {}

#[cfg(windows)]
fn open_in_explorer(path: &Path) {
    let _ = Command::new("explorer").arg(path).spawn();
}

#[cfg(not(windows))]
fn open_in_explorer(path: &Path) {
    let _ = Command::new("xdg-open").arg(path).spawn();
}

fn is_writable(dir: &Path) -> bool {
    let probe = dir.join(".garageos-write-probe");
    match File::create(&probe) {
        Ok(_) => {
            let _ = fs::remove_file(&probe);
            true
        }
        Err(_) => false,
    }
}

fn find_free_port() -> u16 {
    for i in 0..PORT_TRIES {
        let port = PORT_BASE + i;
        if TcpListener::bind(("127.0.0.1", port)).is_ok() {
            return port;
        }
    }
    PORT_BASE
}

fn wait_for_port(port: u16, timeout: Duration, is_running: impl Fn() -> bool) -> bool {
    let deadline = Instant::now() + timeout;
    let addr: SocketAddr = format!("127.0.0.1:{port}")
        .parse()
        .expect("loopback address");
    loop {
        if !is_running() {
            return false;
        }
        if TcpStream::connect_timeout(&addr, Duration::from_millis(750)).is_ok() {
            return true;
        }
        if Instant::now() >= deadline {
            return false;
        }
        thread::sleep(Duration::from_millis(300));
    }
}

fn server_running(handle: &AppHandle) -> bool {
    match handle.try_state::<ShellState>() {
        Some(state) => match state.child.lock() {
            Ok(mut guard) => match guard.as_mut() {
                Some(child) => child.try_wait().map(|s| s.is_none()).unwrap_or(false),
                None => false,
            },
            Err(_) => false,
        },
        None => false,
    }
}

fn read_env_file(path: &Path) -> Vec<(String, String)> {
    let Ok(content) = fs::read_to_string(path) else {
        return Vec::new();
    };
    content
        .lines()
        .filter_map(|line| {
            let line = line.trim();
            if line.is_empty() || line.starts_with('#') {
                return None;
            }
            let (key, value) = line.split_once('=')?;
            let key = key.trim().to_string();
            let mut value = value.trim().to_string();
            if value.len() >= 2
                && ((value.starts_with('"') && value.ends_with('"'))
                    || (value.starts_with('\'') && value.ends_with('\'')))
            {
                value = value[1..value.len() - 1].to_string();
            }
            Some((key, value))
        })
        .collect()
}

// اگر کاربر در garageos.env مسیر نسبی داده باشد، نسبت به پوشهٔ داده مطلق میشود
fn absolutize_db_url(raw: &str, data_dir: &Path) -> String {
    let Some(rest) = raw.strip_prefix("file:") else {
        return raw.to_string();
    };
    let rest = rest.trim();
    let is_absolute = rest.starts_with('/')
        || (rest.len() >= 2 && rest.as_bytes()[1] == b':');
    if is_absolute {
        raw.to_string()
    } else {
        let joined = data_dir.join(rest.replace('\\', "/"));
        format!("file:{}", joined.to_string_lossy().replace('\\', "/"))
    }
}

fn encode_uri(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 8);
    for b in s.as_bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' | b'/' => {
                out.push(*b as char)
            }
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}

fn tail(s: &str, max: usize) -> String {
    let len = s.chars().count();
    if len <= max {
        s.to_string()
    } else {
        s.chars().skip(len - max).collect()
    }
}

fn log(path: &Path, message: &str) {
    if let Ok(mut file) = File::options().create(true).append(true).open(path) {
        use std::io::Write;
        let _ = writeln!(
            file,
            "[{}] {}",
            chrono::Local::now().format("%Y-%m-%d %H:%M:%S"),
            message
        );
    }
}
