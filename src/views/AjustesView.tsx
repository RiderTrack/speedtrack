import { useRef, useState, type ReactNode } from 'react'
import { Gauge, Info, Palette, RefreshCw, Save, Smartphone, TriangleAlert, Upload } from 'lucide-react'
import { Boton } from '@/components/ui/Boton'
import { useToast } from '@/components/ui/Toast'
import { esNativo, vibrar } from '@/core/natives/plataforma'
import { ajustarVisual } from '@/core/natives/velocimetro'
import { contarClaves, descargarRespaldo, importarRespaldo, guardar } from '@/core/storage/almacenamiento'
import { leerAjustes } from '@/core/velocimetro/useVelocimetroWeb'
import { APP } from '@/data/app'
import { APP_BUILD, APP_VERSION } from '@/version'
import { buscarActualizacion } from '@/services/actualizador'
import type { Ajustes } from '@/types'

// ═══════════════════════════════════════════════════════════
// ⚙️ AJUSTES — zonas de color por velocidad, límite de exceso
// (la burbuja parpadea y vibra), actualización, y respaldo.
// El aceite se configura en su pestaña.
// ═══════════════════════════════════════════════════════════

const OPCIONES_AMARILLA = [30, 40, 50]
const OPCIONES_ROJA = [60, 70, 80]
const OPCIONES_LIMITE = [70, 80, 90, 100]

/** Colores de acento de la app — el cian es el de la familia */
const ACENTOS: Array<{ hex: string; nombre: string }> = [
  { hex: '#22d3ee', nombre: 'Cian' },
  { hex: '#4ade80', nombre: 'Verde' },
  { hex: '#fb923c', nombre: 'Naranja' },
  { hex: '#a78bfa', nombre: 'Violeta' },
  { hex: '#f472b6', nombre: 'Rosa' },
]

export function AjustesView() {
  const { mostrar } = useToast()
  const inputArchivo = useRef<HTMLInputElement>(null)
  const nativo = esNativo()
  const [buscando, setBuscando] = useState(false)
  const [ajustes, setAjustes] = useState<Ajustes>(() => leerAjustes())

  async function importar(file: File) {
    try {
      const n = await importarRespaldo(file)
      mostrar(`Respaldo importado (${n} claves) — reabrí la app`, 'ok', 3500)
    } catch {
      mostrar('El archivo no es un respaldo válido', 'error')
    }
  }

  // ── guardar zonas de color + límite (web y nativo, en vivo) ──
  async function fijarVisual(parcial: Partial<Ajustes>) {
    vibrar('ligera')
    const nuevos: Ajustes = { ...ajustes, ...parcial }
    // coherencia: la roja siempre arriba de la amarilla
    if (nuevos.zonaRojaKm <= nuevos.zonaAmarillaKm) nuevos.zonaRojaKm = nuevos.zonaAmarillaKm + 10
    if (nuevos.limiteExcesoKmh < nuevos.zonaRojaKm) nuevos.limiteExcesoKmh = nuevos.zonaRojaKm + 10
    setAjustes(nuevos)
    guardar('ajustes', nuevos)
    if (nativo) {
      await ajustarVisual({
        zonaAmarillaKm: nuevos.zonaAmarillaKm,
        zonaRojaKm: nuevos.zonaRojaKm,
        limiteExcesoKmh: nuevos.limiteExcesoKmh,
        excesoActivo: nuevos.excesoActivo,
      })
    }
    mostrar('Guardado — el color cambia al toque', 'ok', 1400)
  }

  // ── cambiar el color de acento de TODA la app (en vivo) ──
  async function fijarAcento(hex: string) {
    vibrar('ligera')
    const nuevos: Ajustes = { ...ajustes, acento: hex }
    setAjustes(nuevos)
    guardar('ajustes', nuevos)
    document.documentElement.style.setProperty('--ts-acento', hex)
    window.dispatchEvent(new CustomEvent('st-acento-cambiado'))
    if (nativo) {
      await ajustarVisual({ acento: hex })
    }
  }

  // ── buscar actualización a mano (igual que RiderTrack v2):
  //    dispara el MISMO evento que abre la pantallita global del
  //    Actualizador — una sola experiencia de descarga ──
  async function buscarAhora() {
    vibrar('ligera')
    setBuscando(true)
    const r = await buscarActualizacion(APP_BUILD)
    setBuscando(false)
    if (r.estado === 'sin-conexion') {
      mostrar('No pude hablar con GitHub — ¿tenés internet?', 'error', 3200)
      return
    }
    if (r.estado === 'actualizada') {
      mostrar(`Estás en la última (${APP_VERSION}, build ${APP_BUILD}) ✨`, 'ok', 3200)
      return
    }
    window.dispatchEvent(new CustomEvent('st-abrir-actualizacion', { detail: r.actual }))
  }

  return (
    <div className="flex flex-col gap-4">
      {/* ── actualización: la app se avisa sola, y acá a mano ── */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
              Actualización
            </h2>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Instalada: <b>v{APP_VERSION}</b> (build {APP_BUILD})
            </p>
          </div>
          <Boton
            variante="secundario"
            tamano="sm"
            cargando={buscando}
            icono={<RefreshCw className="h-4 w-4" />}
            onClick={() => void buscarAhora()}
          >
            Buscar ahora
          </Boton>
        </div>
      </section>

      {/* ── color de acento de la app ── */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center gap-2 text-neutral-500 dark:text-neutral-400">
          <Palette className="h-4 w-4" />
          <h2 className="text-[11px] font-semibold uppercase tracking-wide">Color de la app</h2>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
          Cambia al toque el color del velocímetro, la burbuja y toda la app. El cian es el de la familia Track.
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          {ACENTOS.map((c) => (
            <button
              key={c.hex}
              onClick={() => void fijarAcento(c.hex)}
              title={c.nombre}
              aria-label={`Acento ${c.nombre}`}
              className={`flex h-11 w-11 items-center justify-center rounded-full transition-all active:scale-90 ${
                ajustes.acento === c.hex ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-neutral-900' : 'hover:scale-105'
              }`}
              style={{
                backgroundColor: c.hex,
                boxShadow: ajustes.acento === c.hex ? `0 0 14px ${c.hex}88` : undefined,
                ...(ajustes.acento === c.hex ? { outline: 'none' } : {}),
              }}
            >
              {ajustes.acento === c.hex && (
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="#0c0f11" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              )}
            </button>
          ))}
        </div>
      </section>

      {/* ── zonas de color por velocidad ── */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center gap-2 text-neutral-500 dark:text-neutral-400">
          <Gauge className="h-4 w-4" />
          <h2 className="text-[11px] font-semibold uppercase tracking-wide">Colores por velocidad</h2>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
          El velocímetro (panel y burbuja) cambia de color mientras acelerás:
          <b className="text-acento"> cian</b> tranqui,
          <b className="text-amber-500"> amarillo</b> y
          <b className="text-red-500"> rojo</b> en las velocidades que fijes acá.
        </p>

        <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-neutral-400">Pasa a amarillo desde…</p>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {OPCIONES_AMARILLA.map((km) => (
            <BotonZona key={km} activo={ajustes.zonaAmarillaKm === km} onClick={() => void fijarVisual({ zonaAmarillaKm: km })}>
              {km} km/h
            </BotonZona>
          ))}
        </div>

        <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-neutral-400">Pasa a rojo desde…</p>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {OPCIONES_ROJA.map((km) => (
            <BotonZona key={km} activo={ajustes.zonaRojaKm === km} onClick={() => void fijarVisual({ zonaRojaKm: km })}>
              {km} km/h
            </BotonZona>
          ))}
        </div>
      </section>

      {/* ── aviso de exceso de velocidad ── */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center gap-2 text-neutral-500 dark:text-neutral-400">
          <TriangleAlert className="h-4 w-4" />
          <h2 className="text-[11px] font-semibold uppercase tracking-wide">Aviso de exceso</h2>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
          Al pasar el límite, la burbuja <b className="text-red-500">parpadea en rojo</b> y el teléfono
          <b> vibra una vez</b> — te avisa sin mirar la pantalla. En el panel el número también parpadea.
        </p>
        <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-neutral-400">Límite</p>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {OPCIONES_LIMITE.map((km) => (
            <BotonZona key={km} activo={ajustes.limiteExcesoKmh === km} onClick={() => void fijarVisual({ limiteExcesoKmh: km })}>
              {km} km/h
            </BotonZona>
          ))}
        </div>
        <button
          onClick={() => void fijarVisual({ excesoActivo: !ajustes.excesoActivo })}
          className={`mt-3 flex w-full items-center justify-between rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors ${
            ajustes.excesoActivo
              ? 'border-acento/40 bg-acento/10 text-acento'
              : 'border-neutral-200 text-neutral-500 dark:border-neutral-700 dark:text-neutral-400'
          }`}
        >
          <span>Aviso activo {ajustes.excesoActivo ? '✓' : '— apagado'}</span>
          <span
            className={`flex h-6 w-11 items-center rounded-full px-1 transition-colors ${
              ajustes.excesoActivo ? 'bg-acento' : 'bg-neutral-300 dark:bg-neutral-700'
            }`}
          >
            <span className={`h-4 w-4 rounded-full bg-white transition-transform ${ajustes.excesoActivo ? 'translate-x-5' : ''}`} />
          </span>
        </button>
      </section>

      <section className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center gap-2 text-neutral-500 dark:text-neutral-400">
          <Info className="h-4 w-4" />
          <h2 className="text-[11px] font-semibold uppercase tracking-wide">Cómo funciona</h2>
        </div>
        <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
          <li>• <b>Burbuja flotante</b>: velocidad y kilómetros sobre cualquier app, arrastrable con el dedo; tocá para expandir/achicar.</li>
          <li>• <b>GPS en servicio en primer plano</b>: sigue midiendo con la pantalla apagada o dentro de otra app.</li>
          <li>• <b>Km del día</b> se reinician solos a medianoche; el <b>total</b> nunca se borra.</li>
          <li>• <b>Aceite</b>: configurá el intervalo en su pestaña; la burbuja cambia de color (verde/amarillo/rojo) y el contador se reinicia al hacer el cambio.</li>
          <li>• <b>Estadísticas</b>: punta y promedio del día, tiempo en marcha y récord histórico — todo automático.</li>
          <li>• Todo se guarda <b>en el teléfono</b> (nada va a la nube): sobrevive cierres y reinicios.</li>
        </ul>
      </section>

      <section className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center gap-2 text-neutral-500 dark:text-neutral-400">
          <Smartphone className="h-4 w-4" />
          <h2 className="text-[11px] font-semibold uppercase tracking-wide">Datos de la app</h2>
        </div>
        <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
          {nativo
            ? 'En el APK el velocímetro guarda todo en el teléfono (SharedPreferences). El respaldo de acá cubre los ajustes web.'
            : `Versión web (${nativo ? 'APK' : 'navegador'}) — ${contarClaves()} claves guardadas en este navegador.`}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Boton variante="secundario" tamano="sm" icono={<Save className="h-4 w-4" />} onClick={() => { descargarRespaldo(); mostrar('Respaldo descargado', 'ok') }}>
            Descargar respaldo
          </Boton>
          <Boton variante="secundario" tamano="sm" icono={<Upload className="h-4 w-4" />} onClick={() => inputArchivo.current?.click()}>
            Importar respaldo
          </Boton>
        </div>
        <input
          ref={inputArchivo}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void importar(f)
            e.target.value = ''
          }}
        />
      </section>

      <p className="text-center text-[11px] text-neutral-400">
        {APP.nombre} v{APP.version} · {APP.id}
        <br />
        hija del esqueleto TrackStack 🧱 — misma familia que RiderTrack, WinTrack y PowerTrack
      </p>
    </div>
  )
}

/** Chip de selección para zonas/limites (los mismos de Mantenimiento) */
function BotonZona({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`numeros-tab h-10 min-w-[64px] rounded-xl px-3 text-sm font-bold transition-all active:scale-95 ${
        activo
          ? 'bg-acento text-black shadow-sm'
          : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700'
      }`}
    >
      {children}
    </button>
  )
}
