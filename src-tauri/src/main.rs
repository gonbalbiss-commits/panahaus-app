// PanaHaus para Windows (Tauri, usa el motor de Edge que ya trae Windows).
//
// Al abrir muestra una pantalla propia que se fija si PanaHaus responde:
// - si responde, entra directo;
// - si no (sin internet o servidor reiniciando), muestra el minijuego y reintenta solo.
//
// Seguridad:
// - La ventana SOLO puede mostrar tu PanaHaus y sus pantallas propias. Cualquier otro link se abre en el navegador.
// - La página solo puede pedirle a la compu una cosa: mostrar avisos de Windows (capabilities/notificaciones.json).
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
#[cfg(windows)]
const UPDATE_PS1: &str = r#"
param([int]$AppPid, [string]$Setup, [string]$Exe)
$log = Join-Path $env:TEMP 'PanaHaus-actualizacion.log'
function L($m) { Add-Content -Path $log -Value ((Get-Date -Format s) + ' ' + $m) }
function Quedan { @(Get-CimInstance Win32_Process -Filter "Name='panahaus.exe'" -ErrorAction SilentlyContinue) }
function Cerrar {
  for ($i = 0; $i -lt 20; $i++) {
    $q = Quedan
    if (-not $q.Count) { return $true }
    if ($i -eq 0 -or $i -eq 10) { foreach ($x in $q) { L ('  sigue abierta: pid ' + $x.ProcessId + ' ' + $x.ExecutablePath) } }
    & taskkill.exe /F /T /IM panahaus.exe 2>$null | Out-Null
    Start-Sleep -Milliseconds 700
  }
  return (-not (Quedan).Count)
}
# Windows (antivirus o servicios del sistema) a veces deja tomado panahaus.exe unos segundos despues de cerrarse.
# El instalador lo ve como 'Permisos insuficientes', asi que se espera a que nadie lo tenga tomado.
$rm = @'
using System; using System.Runtime.InteropServices;
public static class PanaRM {
  [StructLayout(LayoutKind.Sequential)] struct UP { public int pid; public System.Runtime.InteropServices.ComTypes.FILETIME t; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct PI { public UP p; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] public string app; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)] public string svc; public int type; public uint st; public uint sess; [MarshalAs(UnmanagedType.Bool)] public bool rs; }
  [DllImport("rstrtmgr.dll", CharSet = CharSet.Unicode)] static extern int RmStartSession(out uint h, int f, string k);
  [DllImport("rstrtmgr.dll")] static extern int RmEndSession(uint h);
  [DllImport("rstrtmgr.dll", CharSet = CharSet.Unicode)] static extern int RmRegisterResources(uint h, uint n, string[] f, uint a, IntPtr b, uint c, string[] d);
  [DllImport("rstrtmgr.dll")] static extern int RmGetList(uint h, out uint need, ref uint n, [In, Out] PI[] i, ref uint r);
  public static string Who(string path) {
    uint h; if (RmStartSession(out h, 0, Guid.NewGuid().ToString()) != 0) return "";
    try { RmRegisterResources(h, 1, new[] { path }, 0, IntPtr.Zero, 0, null);
      uint need = 0, n = 0, r = 0; RmGetList(h, out need, ref n, null, ref r);
      if (need == 0) return "";
      var i = new PI[need]; n = need; RmGetList(h, out need, ref n, i, ref r);
      var s = ""; foreach (var x in i) s += x.app + " (pid " + x.p.pid + (x.svc != "" ? ", servicio " + x.svc : "") + ") ";
      return s == "" ? "?" : s;
    } finally { RmEndSession(h); } } }
'@
try { Add-Type -TypeDefinition $rm -ErrorAction Stop } catch { L ('sin Restart Manager: ' + $_) }
$exe = if ($Exe) { $Exe } else { Join-Path $env:LOCALAPPDATA 'PanaHaus\panahaus.exe' }
function Libre {
  for ($i = 0; $i -lt 8; $i++) {
    $w = ''
    try { $w = [PanaRM]::Who($exe) } catch { return }
    if (-not $w) { if ($i) { L ('  liberado despues de ' + $i + ' s') }; return }
    if ($i -eq 0) { L ('  panahaus.exe tomado por: ' + $w) }
    Start-Sleep 1
  }
  # Algunos antivirus (por ejemplo McAfee) lo tienen tomado todo el tiempo. Windows igual deja
  # cambiarle el nombre: asi el instalador ya no lo ve tomado y pone el nuevo en su lugar.
  try {
    $viejo = $exe + '.viejo-' + (Get-Date -Format 'yyyyMMddHHmmss')
    Rename-Item -LiteralPath $exe -NewName (Split-Path $viejo -Leaf) -ErrorAction Stop
    $script:renombrado = $viejo
    L ('  sigue tomado: se renombro a ' + (Split-Path $viejo -Leaf))
  } catch { L ('  no se pudo renombrar: ' + $_.Exception.Message) }
}
function Volver {
  # Si no se pudo instalar, se deja el programa viejo como estaba.
  if ($script:renombrado -and -not (Test-Path -LiteralPath $exe) -and (Test-Path -LiteralPath $script:renombrado)) {
    try { Rename-Item -LiteralPath $script:renombrado -NewName (Split-Path $exe -Leaf) -ErrorAction Stop; L '  se volvio a poner el programa viejo' } catch {}
  }
  $script:renombrado = $null
}
# Limpieza de versiones viejas que quedaron renombradas en actualizaciones anteriores.
Get-ChildItem -Path (Split-Path $exe) -Filter 'panahaus.exe.viejo*' -ErrorAction SilentlyContinue | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Force -ErrorAction SilentlyContinue }
$script:renombrado = $null
L ('--- actualizando (pid ' + $AppPid + ')')
try { Wait-Process -Id $AppPid -Timeout 10 -ErrorAction Stop } catch {}
for ($n = 1; $n -le 3; $n++) {
  $ok = Cerrar
  L ('intento ' + $n + ': PanaHaus cerrada = ' + $ok)
  Libre
  $p = Start-Process -FilePath $Setup -ArgumentList '/P','/R' -Wait -PassThru
  L ('resultado ' + $p.ExitCode)
  if ($p.ExitCode -eq 0) { L 'listo'; exit 0 }
  foreach ($x in Quedan) { L ('  abierta al fallar: pid ' + $x.ProcessId + ' ' + $x.ExecutablePath) }
  Volver
  Start-Sleep 2
}
L 'no se pudo: se muestra el instalador'
Cerrar | Out-Null
Start-Process -FilePath $Setup -ArgumentList '/R'
"#;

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
  // Avisos: el motor de Edge dentro de la app no muestra los avisos de la página, así que se mandan
  // como avisos de Windows (lo único que la página puede pedirle a la compu).
  if (location.host === 'panahaus-production.up.railway.app' && window.__TAURI_INTERNALS__) {
    const invoke = (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args);
    class PanaNotification {
      constructor(title, opts = {}) {
        this.title = String(title || ''); this.body = String(opts.body || ''); this.onclick = null;
        invoke('plugin:notification|notify', { options: { title: this.title, body: this.body } }).catch(() => {});
      }
      close() {}
      static get permission() { return 'granted'; }
      static requestPermission(cb) { if (typeof cb === 'function') cb('granted'); return Promise.resolve('granted'); }
    }
    try { Object.defineProperty(window, 'Notification', { value: PanaNotification, configurable: true, writable: true }); } catch {}
  }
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
        .plugin(tauri_plugin_notification::init())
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
        // En vez de esperar 2 segundos fijos, un ayudante espera a que PanaHaus esté cerrada DEL TODO
        // (este proceso y cualquier PanaHaus.exe), recién ahí instala y la reabre. Si falla, reintenta una vez
        // mostrando el instalador. Todo queda anotado en %TEMP%\PanaHaus-actualizacion.log.
        let script = std::env::temp_dir().join("PanaHaus-actualizacion.ps1");
        std::fs::write(&script, UPDATE_PS1)?;
        std::process::Command::new("powershell")
            .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File"])
            .arg(&script)
            .arg(std::process::id().to_string())
            .arg(&path)
            .arg(std::env::current_exe().map(|p| p.to_string_lossy().into_owned()).unwrap_or_default())
            .creation_flags(0x0800_0000) // sin ventana negra
            .spawn()?;
        // Se cierra de golpe (app.exit a veces dejaba la ventana abierta y el instalador no podía seguir).
        let _ = &app;
        std::process::exit(0);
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
