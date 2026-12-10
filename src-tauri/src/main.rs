// PanaHaus para Windows (Tauri, usa el motor de Edge que ya trae Windows).
//
// Al abrir muestra una pantalla propia que se fija si PanaHaus responde:
// - si responde, entra directo;
// - si no (sin internet o servidor reiniciando), muestra el minijuego y reintenta solo.
//
// Seguridad:
// - La ventana SOLO puede mostrar tu PanaHaus y sus pantallas propias. Cualquier otro link se abre en el navegador.
// - La página no tiene ningún acceso a la compu (no se le da ningún permiso de Tauri).
// - Cada actualización tiene que venir firmada con tu clave: si no, se descarta.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::time::Duration;
use tauri::{Manager, Url, WebviewUrl, WebviewWindowBuilder};

const HOST: &str = "panahaus-production.up.railway.app";
// Dirección de las pantallas propias de la app (las que vienen adentro del programa).
const LOCAL: &str = "http://tauri.localhost/";

// Se corre en cada página antes que nada:
// - avisa a PanaHaus que está en la app de PC;
// - los links a otros sitios (YouTube, Tenor…) se mandan al navegador en vez de abrirse adentro.
const INIT_SCRIPT: &str = r#"
(() => {
  window.__PANAHAUS_DESKTOP = true;
  const ext = href => { try { const u = new URL(href, location.href); return u.host !== location.host && u.host !== 'panahaus-production.up.railway.app' ? u.href : null; } catch { return null; } };
  document.addEventListener('click', e => {
    const a = e.target && e.target.closest && e.target.closest('a[href]');
    const u = a && ext(a.getAttribute('href'));
    if (u) { e.preventDefault(); e.stopPropagation(); location.href = u; }
  }, true);
  const open = window.open.bind(window);
  window.open = (href, ...rest) => { const u = ext(href); if (u) { location.href = u; return null; } return open(href, ...rest); };
})();
"#;

fn is_local(url: &Url) -> bool {
    (url.scheme() == "http" || url.scheme() == "https") && url.host_str() == Some("tauri.localhost")
        || url.scheme() == "tauri"
}

fn main() {
    tauri::Builder::default()
        // Si ya está abierta, no abre otra: trae la ventana al frente.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.show();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            // Versión de la app (se muestra en el menú de tu perfil).
            let init = format!("window.__PANAHAUS_VERSION = {:?};{}", app.package_info().version.to_string(), INIT_SCRIPT);
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("PanaHaus")
                .inner_size(1280.0, 800.0)
                .min_inner_size(900.0, 600.0)
                // Sin esto, Windows se queda con el "arrastrar y soltar" para archivos y en PanaHaus no se pueden mover canales ni secciones.
                .disable_drag_drop_handler()
                .initialization_script(&init)
                .on_navigation(|url| {
                    // Tu PanaHaus y las pantallas propias se abren adentro; todo lo demás, afuera.
                    let inside = (url.scheme() == "https" && url.host_str() == Some(HOST)) || is_local(url) || url.scheme() == "about";
                    if !inside && (url.scheme() == "https" || url.scheme() == "http") {
                        let _ = tauri_plugin_opener::open_url(url.as_str(), None::<&str>);
                    }
                    inside
                })
                .build()?;

            // Busca una versión nueva del programa al abrir (en segundo plano).
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                let _ = check_update(handle).await;
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("No se pudo abrir PanaHaus");
}

fn js(win: &tauri::WebviewWindow, code: &str) {
    let _ = win.eval(&format!("try{{{}}}catch(e){{}}", code));
}

// Si hay una versión nueva (firmada con tu clave): muestra la pantalla de "Actualizando",
// la baja mostrando el avance, cierra la app y recién ahí corre el instalador (así no choca con la app abierta).
async fn check_update(app: tauri::AppHandle) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    use tauri_plugin_updater::UpdaterExt;
    let Some(update) = app.updater()?.check().await? else { return Ok(()) };
    let Some(win) = app.get_webview_window("main") else { return Ok(()) };

    win.navigate(Url::parse(&format!("{LOCAL}update.html"))?)?;
    tokio_sleep(900).await;
    js(&win, &format!("setVersion({:?})", update.version));

    let mut got: u64 = 0;
    let w2 = win.clone();
    // download() comprueba la firma: si no es tuya, da error y no se instala nada.
    let bytes = update
        .download(
            move |chunk, total| {
                got += chunk as u64;
                if let Some(t) = total.filter(|t| *t > 0) {
                    js(&w2, &format!("setProgress({})", (got * 95 / t).min(95)));
                }
            },
            || {},
        )
        .await?;

    js(&win, "setProgress(100); restarting()");
    tokio_sleep(5200).await;

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let path = std::env::temp_dir().join("PanaHaus-actualizacion.exe");
        std::fs::write(&path, &bytes)?;
        // Espera 2 segundos a que la app termine de cerrarse y corre el instalador (sin preguntas, y la vuelve a abrir).
        std::process::Command::new("cmd")
            .raw_arg(format!("/C ping 127.0.0.1 -n 3 >nul & \"{}\" /P /R", path.display()))
            .creation_flags(0x0800_0000) // sin ventana negra
            .spawn()?;
        app.exit(0);
    }
    #[cfg(not(windows))]
    {
        update.install(bytes)?;
        app.restart();
    }
    Ok(())
}

async fn tokio_sleep(ms: u64) {
    tauri::async_runtime::spawn_blocking(move || std::thread::sleep(Duration::from_millis(ms))).await.ok();
}
