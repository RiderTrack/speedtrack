import { useRef, useState } from 'react'
import { Info, RefreshCw, Save, Smartphone, Upload } from 'lucide-react'
import { Boton } from '@/components/ui/Boton'
import { useToast } from '@/components/ui/Toast'
import { esNativo, vibrar } from '@/core/natives/plataforma'
import { contarClaves, descargarRespaldo, importarRespaldo } from '@/core/storage/almacenamiento'
import { APP } from '@/data/app'
import { APP_BUILD, APP_VERSION } from '@/version'
import { buscarActualizacion } from '@/services/actualizador'

// ═══════════════════════════════════════════════════════════
// ⚙️ AJUSTES — info de la app + respaldo de datos. Lo único
// que hay que configurar (el aceite) vive en su pestaña.
// ═══════════════════════════════════════════════════════════

export function AjustesView() {
  const { mostrar } = useToast()
  const inputArchivo = useRef<HTMLInputElement>(null)
  const nativo = esNativo()
  const [buscando, setBuscando] = useState(false)

  async function importar(file: File) {
    try {
      const n = await importarRespaldo(file)
      mostrar(`Respaldo importado (${n} claves) — reabrí la app`, 'ok', 3500)
    } catch {
      mostrar('El archivo no es un respaldo válido', 'error')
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
