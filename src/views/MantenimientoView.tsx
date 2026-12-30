import { useEffect, useState } from 'react'
import { BarChart3, Droplets, History, RotateCcw } from 'lucide-react'
import { Boton } from '@/components/ui/Boton'
import { useToast } from '@/components/ui/Toast'
import { GraficoSemanal } from '@/components/velocimetro/GraficoSemanal'
import { esNativo, vibrar } from '@/core/natives/plataforma'
import {
  ajustarMantenimiento,
  estadoVelocimetro,
  historialVelocimetro,
  reiniciarMantenimiento,
} from '@/core/natives/velocimetro'
import { guardar, leer } from '@/core/storage/almacenamiento'
import { leerAjustes } from '@/core/velocimetro/useVelocimetroWeb'
import { leerHistorial, registrarCambioAceite } from '@/core/historial/historial'
import { nivelMantenimiento, restanteKm } from '@/core/velocimetro/velocidad'
import type { Ajustes, EstadoVelocimetro, Historial } from '@/types'

// ═══════════════════════════════════════════════════════════
// 🛢️ MANTENIMIENTO — el recordatorio del cambio de aceite:
// • configurás cada cuántos km toca (default 2000)
// • muestra EN VIVO cuántos llevás desde el último cambio y
//   cuántos faltan
// • semáforo: verde → amarillo (80%) → rojo (vencido)
// • botón grande para REINICIAR el contador cuando hacés el
//   cambio — ese es el único trámite, todo lo demás es automático.
// • HISTORIAL: cada cambio queda anotado (fecha + km) y abajo
//   el gráfico de los kilómetros de los últimos 7 días.
// ═══════════════════════════════════════════════════════════

const OPCIONES_KM = [1000, 1500, 2000, 2500, 3000, 4000, 5000]

export function MantenimientoView() {
  const nativo = esNativo()
  const { mostrar } = useToast()
  const [ajustes, setAjustes] = useState<Ajustes>(() => leerAjustes())
  const [estado, setEstado] = useState<EstadoVelocimetro | null>(null)
  const [intervaloLocal, setIntervaloLocal] = useState(ajustes.intervaloAceiteKm)
  const [hist, setHist] = useState<Historial>({ dias: [], aceite: [] })

  // estado en vivo (nativo: polling; web: de localStorage)
  useEffect(() => {
    if (!nativo) return
    let vivo = true
    const sondear = async () => {
      const e = await estadoVelocimetro()
      if (vivo) setEstado(e)
    }
    void sondear()
    const t = window.setInterval(sondear, 1500)
    return () => {
      vivo = false
      window.clearInterval(t)
    }
  }, [nativo])

  // historial (nativo: plugin; web: localStorage)
  useEffect(() => {
    if (nativo) {
      let vivo = true
      const pedirHist = async () => {
        const h = await historialVelocimetro()
        if (vivo && h) setHist(h)
      }
      void pedirHist()
      const t = window.setInterval(pedirHist, 4000)
      return () => {
        vivo = false
        window.clearInterval(t)
      }
    }
    const refrescar = () => {
      const odo = leer<{ totalM: number; dayM: number; dayStamp: number; aceiteM: number }>('odometro', {
        totalM: 0, dayM: 0, dayStamp: 0, aceiteM: 0,
      })
      setEstado({
        corriendo: false, velKmh: 0, hoyKm: odo.dayM / 1000, totalKm: odo.totalM / 1000,
        aceiteKm: odo.aceiteM / 1000, intervaloAceiteKm: ajustes.intervaloAceiteKm,
        restanteKm: restanteKm(odo.aceiteM / 1000, ajustes.intervaloAceiteKm),
        nivel: nivelMantenimiento(odo.aceiteM / 1000, ajustes.intervaloAceiteKm),
        velMaxHoy: 0, recordVel: 0, velPromedio: 0, tiempoMovidoS: 0,
        zonaAmarillaKm: ajustes.zonaAmarillaKm, zonaRojaKm: ajustes.zonaRojaKm,
        limiteExcesoKmh: ajustes.limiteExcesoKmh, excesoActivo: ajustes.excesoActivo,
      })
      setHist(leerHistorial(odo.dayM / 1000))
    }
    refrescar()
    const t = window.setInterval(refrescar, 3000)
    return () => window.clearInterval(t)
  }, [nativo, ajustes])

  // ── cambiar el intervalo ──
  async function fijarIntervalo(km: number) {
    vibrar('ligera')
    const nuevos: Ajustes = { ...ajustes, intervaloAceiteKm: km }
    setAjustes(nuevos)
    setIntervaloLocal(km)
    guardar('ajustes', nuevos)
    if (nativo) {
      try {
        await ajustarMantenimiento(km)
      } catch {
        /* sin servicio corriendo igual queda guardado en prefs */
      }
    }
    mostrar(`Cambio de aceite cada ${formatear(km)} km`, 'ok')
  }

  // ── reiniciar (ya hice el cambio) + queda anotado en el historial ──
  async function reiniciar() {
    vibrar('fuerte')
    if (nativo) {
      try {
        await reiniciarMantenimiento()
        mostrar('Contador de aceite en cero — aceite nuevo 🛢️✨', 'ok', 3200)
        setEstado(await estadoVelocimetro())
        const h = await historialVelocimetro()
        if (h) setHist(h)
      } catch {
        mostrar('No se pudo reiniciar', 'error')
      }
    } else {
      const odo = leer<{ totalM: number; dayM: number; dayStamp: number; aceiteM: number }>('odometro', {
        totalM: 0, dayM: 0, dayStamp: 0, aceiteM: 0,
      })
      registrarCambioAceite(odo.totalM / 1000)
      guardar('odometro', { ...odo, aceiteM: 0 })
      mostrar('Contador de aceite en cero — aceite nuevo 🛢️✨', 'ok', 3200)
      setEstado((e) => (e ? { ...e, aceiteKm: 0, restanteKm: e.intervaloAceiteKm, nivel: 'verde' } : e))
      setHist(leerHistorial(odo.dayM / 1000))
    }
  }

  const aceiteKm = estado?.aceiteKm ?? 0
  const intervalo = estado?.intervaloAceiteKm ?? ajustes.intervaloAceiteKm
  const falta = estado?.restanteKm ?? restanteKm(aceiteKm, intervalo)
  const nivel = estado?.nivel ?? nivelMantenimiento(aceiteKm, intervalo)
  const porcentaje = Math.min(100, (aceiteKm / Math.max(1, intervalo)) * 100)

  return (
    <div className="flex flex-col gap-5">
      {/* ── estado del aceite ── */}
      <div
        className={`rounded-3xl border p-6 ${
          nivel === 'rojo'
            ? 'border-red-500/40 bg-red-500/10'
            : nivel === 'amarillo'
              ? 'border-amber-400/40 bg-amber-400/10'
              : 'border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900'
        }`}
      >
        <div className="flex items-center gap-3">
          <span
            className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
              nivel === 'rojo' ? 'bg-red-500/15 text-red-500' :
              nivel === 'amarillo' ? 'bg-amber-400/15 text-amber-500' : 'bg-acento/15 text-acento'
            }`}
          >
            <Droplets className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
              Desde el último cambio
            </p>
            <p className="numeros-tab text-3xl font-black text-neutral-900 dark:text-white">
              {formatear(aceiteKm)} <span className="text-base font-bold text-neutral-400">km</span>
            </p>
          </div>
        </div>

        {/* barra de progreso */}
        <div className="mt-5">
          <div className="h-2.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
            <div
              className={`h-full rounded-full transition-all duration-700 ${
                nivel === 'rojo' ? 'bg-red-500' : nivel === 'amarillo' ? 'bg-amber-400' : 'bg-acento'
              }`}
              style={{ width: `${porcentaje}%` }}
            />
          </div>
          <div className="mt-2 flex justify-between text-[11px] text-neutral-500 dark:text-neutral-400">
            <span className="numeros-tab">0 km</span>
            <span className={`font-bold ${nivel === 'rojo' ? 'text-red-500' : nivel === 'amarillo' ? 'text-amber-500' : 'text-acento'}`}>
              {falta <= 0 ? `vencido por ${formatear(-falta)} km` : `faltan ${formatear(falta)} km`}
            </span>
            <span className="numeros-tab">{formatear(intervalo)} km</span>
          </div>
        </div>

        {/* leyenda del semáforo */}
        <div className="mt-4 flex items-center justify-center gap-4 text-[10px] font-medium text-neutral-400">
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-acento" /> verde</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-400" /> se acerca</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-red-500" /> vencido</span>
        </div>
      </div>

      {/* ── botón grande de reinicio ── */}
      <Boton variante="peligro" tamano="lg" className="w-full" icono={<RotateCcw className="h-5 w-5" />} onClick={() => void reiniciar()}>
        Ya hice el cambio — reiniciar contador
      </Boton>
      <p className="-mt-2 text-center text-[11px] text-neutral-400">
        Tocá cuando terminés de cambiar el aceite: el contador vuelve a cero, queda anotado en el
        historial y el recordatorio arranca de nuevo.
      </p>

      {/* ── gráfico semanal de km ── */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center gap-2 text-neutral-500 dark:text-neutral-400">
          <BarChart3 className="h-4 w-4" />
          <h2 className="text-[11px] font-semibold uppercase tracking-wide">Kilómetros de los últimos 7 días</h2>
        </div>
        <div className="mt-3">
          <GraficoSemanal dias={hist.dias} />
        </div>
      </div>

      {/* ── historial de cambios de aceite ── */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-neutral-500 dark:text-neutral-400">
            <History className="h-4 w-4" />
            <h2 className="text-[11px] font-semibold uppercase tracking-wide">Cambios de aceite</h2>
          </div>
          <span className="numeros-tab text-xs font-bold text-acento">
            {hist.aceite.length} {hist.aceite.length === 1 ? 'cambio' : 'cambios'}
          </span>
        </div>
        {hist.aceite.length === 0 ? (
          <p className="mt-2 text-xs leading-relaxed text-neutral-400">
            Todavía no hay cambios anotados — cada vez que toques «Ya hice el cambio» queda acá
            la fecha y los km que tenía la moto.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-neutral-100 text-xs dark:divide-neutral-800">
            {hist.aceite
              .slice()
              .reverse()
              .map((c, i) => {
                const anterior = i < hist.aceite.length - 1 ? hist.aceite[hist.aceite.length - 2 - i].km : null
                const duro = anterior != null ? c.km - anterior : null
                return (
                  <li key={c.t} className="flex items-center justify-between gap-3 py-2">
                    <span className="numeros-tab font-semibold text-neutral-700 dark:text-neutral-200">
                      {fechaCorta(c.t)}
                    </span>
                    <span className="numeros-tab text-neutral-500 dark:text-neutral-400">
                      {formatear(c.km)} km
                      {duro != null && duro > 0 ? ` · duró ${formatear(duro)} km` : ''}
                    </span>
                  </li>
                )
              })}
          </ul>
        )}
      </div>

      {/* ── intervalo ── */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
          ¿Cada cuántos km le cambiás el aceite?
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {OPCIONES_KM.map((km) => (
            <button
              key={km}
              onClick={() => void fijarIntervalo(km)}
              className={`numeros-tab h-10 min-w-[72px] rounded-xl px-3 text-sm font-bold transition-all active:scale-95 ${
                intervaloLocal === km
                  ? 'bg-acento text-black shadow-sm'
                  : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700'
              }`}
            >
              {formatear(km)} km
            </button>
          ))}
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-neutral-400">
          La burbuja avisa con color: <b className="text-acento">verde</b> mientras queda margen,
          <b className="text-amber-500"> amarillo</b> cuando se acerca el cambio y
          <b className="text-red-500"> rojo</b> cuando toca o ya se pasó.
        </p>
      </div>
    </div>
  )
}

function formatear(km: number): string {
  return km >= 100 ? km.toFixed(0).replace(',', '.') : km.toFixed(1)
}

function fechaCorta(ms: number): string {
  const d = new Date(ms)
  const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic']
  return `${d.getDate()} ${meses[d.getMonth()]} ${d.getFullYear()}`
}
