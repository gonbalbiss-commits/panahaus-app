// PanaHaus para PC (Windows y Linux).
// Es una ventana propia que abre PanaHaus de Railway. No depende de Chrome ni de otro navegador:
// en Windows usa WebView2 (viene con Windows) y en Linux WebKitGTK.
//
// Seguridad:
// - La ventana SOLO puede mostrar tu PanaHaus. Cualquier otro link se abre afuera, en el navegador.
// - La página no tiene ningún acceso a la compu (archivos, comandos): no se le da ningún permiso de Tauri.
// - El programa se actualiza solo, y cada actualización tiene que venir firmada con tu clave.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

// Dirección de tu PanaHaus. Si algún día cambia, se cambia acá y se saca una versión nueva.
const HOME: &str = "https://panahaus-production.up.railway.app/";
const HOST: &str = "panahaus-production.up.railway.app";

// Se corre en cada página antes que nada:
// - avisa a PanaHaus que está en la app de PC (para no ofrecer instalar la app web, etc.);
// - los links a otros sitios (YouTube, Tenor…) se mandan al navegador en vez de abrirse adentro.
const INIT_SCRIPT: &str = r#"
(() => {
  window.__PANAHAUS_DESKTOP = true;
  const ext = href => { try { const u = new URL(href, location.href); return u.host !== location.host ? u.href : null; } catch { return null; } };
  document.addEventListener('click', e => {
    const a = e.target && e.target.closest && e.target.closest('a[href]');
    const u = a && ext(a.getAttribute('href'));
    if (u) { e.preventDefault(); e.stopPropagation(); location.href = u; }
  }, true);
  const open = window.open.bind(window);
  window.open = (href, ...rest) => { const u = ext(href); if (u) { location.href = u; return null; } return open(href, ...rest); };
})();
"#;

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
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::External(HOME.parse().unwrap()))
                .title("PanaHaus")
                .inner_size(1280.0, 800.0)
                .min_inner_size(900.0, 600.0)
                .initialization_script(INIT_SCRIPT)
                .on_navigation(|url| {
                    // Tu PanaHaus se abre adentro; todo lo demás, afuera en el navegador.
                    let inside = url.scheme() == "https" && url.host_str() == Some(HOST);
                    if !inside && (url.scheme() == "https" || url.scheme() == "http") {
                        let _ = tauri_plugin_opener::open_url(url.as_str(), None::<&str>);
                    }
                    inside || url.scheme() == "about"
                })
                .build()?;

            // Linux: prender micrófono, cámara y llamadas en el motor web (vienen apagados).
            #[cfg(target_os = "linux")]
            {
                let _ = window.with_webview(|webview| {
                    use webkit2gtk::{PermissionRequestExt, SettingsExt, WebViewExt};
                    let wv = webview.inner();
                    if let Some(s) = wv.settings() {
                        s.set_enable_webrtc(true);
                        s.set_enable_media_stream(true);
                        s.set_enable_mediasource(true);
                    }
                    // Solo puede cargar tu PanaHaus, así que se aceptan sus pedidos de micrófono y cámara.
                    wv.connect_permission_request(|_, req| {
                        req.allow();
                        true
                    });
                });
            }
            #[cfg(not(target_os = "linux"))]
            let _ = &window;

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

// Si hay una versión nueva (firmada con tu clave), la baja, la instala y reinicia la app.
async fn check_update(app: tauri::AppHandle) -> tauri_plugin_updater::Result<()> {
    use tauri_plugin_updater::UpdaterExt;
    if let Some(update) = app.updater()?.check().await? {
        update.download_and_install(|_, _| {}, || {}).await?;
        app.restart();
    }
    Ok(())
}
