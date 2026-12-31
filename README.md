# 🏍️ SpeedTrack — velocímetro flotante para moto

Hija del esqueleto **TrackStack** 🧱 (la madre de la familia Track), con el corazón nativo: un **servicio en primer plano con GPS** que dibuja una **burbuja flotante sobre cualquier otra app** — misma mecánica de las burbujitas de WinTrack y PowerTrack, pero con el velocímetro completo de Rider Track v2.

```
┌─────────────────────────┐
│        87               │  ← velocidad GRANDE (km/h)
│       km/h              │
│  12.4 km    1,254 km    │  ← km del día | km totales
│  ─────────────────────  │
│  OIL 1250 · faltan 750  │  ← aceite: verde/amarillo/rojo
│  ███████████░░░░        │
│        14:32            │  ← hora y fecha, chiquitas
│      mié 4 mar          │
└─────────────────────────┘
```

## Qué hace

- **Velocidad en vivo** con **display LCD de 7 segmentos** (dibujado a mano en SVG/Canvas, sin fuentes externas — como el LCD de un tablero de verdad).
- **Tablero de moto de verdad**: aro con **zonas pintadas** (acento → tramo amarillo → tramo rojo, estilo redline), **marcas cada 10 km/h** (mayores cada 20) y **números (0, 20, … 120)** alrededor del aro.
- **Aguja cónica con física**: al acelerar fuerte se pasa un toque y vuelve (resorte amortiguado), como aguja mecánica. **Marcador de punta** del día: rayita punteada clavada en tu máxima.
- **Modo pantalla completa**: tocá el tablero → la velocidad pasa a ocupar toda la pantalla (ideal con sol fuerte).
- **🎨 Zonas de color**: mientras acelerás, el velocímetro y la burbuja van cambiando de color — acento tranqui → **amarillo** → **rojo** (umbrales configurables en Ajustes).
- **⚠️ Aviso de exceso**: al pasar el límite (ej. 80 km/h) la burbuja **parpadea en rojo** y el teléfono **vibra una vez** — te avisa sin mirar la pantalla.
- **🎉 Celebración de récord**: al batir tu récord histórico, la aguja da una vuelta completa + doble vibración de festejo.
- **🫧 Burbuja con vidrio oscuro**: degradado sutil + **borde iluminado del color de la zona** (parpadea en exceso), se **atenúa sola de noche**. Al achicarla queda una **cápsula** con número + barrita que se llena. Expandir/achicar tiene **animación de escala**.
- **📊 Estadísticas del día**: velocidad máxima (punta), promedio en movimiento, tiempo en marcha y récord histórico — todo automático.
- **Km del día**: suben al mismo tiempo que el total, en vivo, sin tocar nada. Se **reinician solos a medianoche** (y quedan en el gráfico semanal).
- **Kilometraje total** acumulado — sobrevive cierres, reinicios y años.
- **Recordatorio de aceite**: configurás cada cuántos km toca (default 2000) y la burbuja muestra cuántos llevás y cuántos faltan, con **semáforo verde → amarillo → rojo**. Un botón reinicia el contador cuando hacés el cambio — y cada cambio queda **anotado en el historial** (fecha + km).
- **📈 Gráfico semanal**: barras de km de los últimos 7 días (pestaña Aceite).
- **🎨 Color de la app a elegir**: cian de la familia, verde, naranja, violeta o rosa — cambia al toque panel, burbuja y toda la app.
- **Todo se guarda en el teléfono** (SharedPreferences) — nada va a la nube.

## La burbujita en moto

- Se **arrastra** a cualquier lado de la pantalla con el dedo.
- **Tocarla = expande/achica** (tamaño completo ↔ solo velocidad). Cero botones de más: vas en moto.
- Fondo **oscuro semitransparente**: se lee de día y de noche.
- Requiere el permiso especial **«Mostrar sobre otras apps»** (`SYSTEM_ALERT_WINDOW`) — se pide una sola vez desde el Panel.

## Cómo está construida (patrón familia Track)

| Capa | Qué es |
| --- | --- |
| `src/` | React 19 + Vite 6 + Tailwind 4 (esqueleto TrackStack): Panel, Aceite, Ajustes |
| `android-plugin/` | **El motor, en Java**: `VelocimetroService` (GPS en primer plano + burbuja + persistencia), `VelocimetroPlugin` (puente JS), `ArranqueReceiver` (re-encendido tras reinicio) |
| `.github/workflows/build-apk.yml` | El CI: compila el APK, lo firma con la clave estable de la familia y lo publica en Releases |
| `android-icons/` | Ícono (velocímetro) + splash, todas las densidades |

El GPS corre **nativo** (no en la WebView) porque tiene que seguir midiendo con la **pantalla apagada** o dentro de otra app: servicio en primer plano `foregroundServiceType="location"` con notificación persistente. Si el teléfono se reinicia, el `ArranqueReceiver` la vuelve a encender sola.

## Armá el APK

1. Subí este repo a GitHub (push a `main`).
2. El workflow **Build SpeedTrack APK** corre solo.
3. Descargalo del Release:
   `https://github.com/RiderTrack/speedtrack/releases/latest/download/SpeedTrack.apk`
   (firmado con la clave estable de `signing/` — se instala encima sin desinstalar).

La versión web también funciona (GitHub Pages / `docs/`): mismo panel usando el GPS del navegador, sin burbuja.

## En el teléfono, primera vez

1. Abrí SpeedTrack → tocá **Iniciar velocímetro** → dale el permiso de **ubicación**.
2. Activá **«Mostrar sobre otras apps»** cuando lo pida (una sola vez).
3. Listo: la burbujita flota. Fijala donde quieras y andá.

## Permisos (todos tienen porqué)

| Permiso | Porqué |
| --- | --- |
| `ACCESS_FINE_LOCATION` | medir velocidad y kilómetros |
| `SYSTEM_ALERT_WINDOW` | la burbuja sobre otras apps |
| `FOREGROUND_SERVICE` + `_LOCATION` | GPS activo con pantalla apagada |
| `RECEIVE_BOOT_COMPLETED` | re-encender si estaba activo al reiniciar |
| `POST_NOTIFICATIONS` | la notificación del servicio en primer plano |
| `VIBRATE` | feedback al tocar botones |

---

Hecho con 🧱 TrackStack + ⚡ RiderTrack v2 + 🫧 PowerTrack — misma familia, misma firma.
