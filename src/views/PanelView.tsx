import { useEffect, useState } from 'react'
import { CalendarDays, Droplets, Gauge, Play, Square, Sunrise, Timer, TrendingUp, Zap } from 'lucide-react'
import { Boton } from '@/components/ui/Boton'
import { KPI } from '@/components/ui/KPI'
import { useToast } from '@/components/ui/Toast'
import { VistaVelocimetro } from '@/components/velocimetro/VistaVelocimetro'
import { PermisoBurbujaTarjeta, PermisoUbicacionTarjeta } from '@/components/velocimetro/PermisoTarjeta'
import { esNativo, vibrar } from '@/core/natives/plataforma'
import {
  abrirAjustesEncima,
  estadoVelocimetro,
  iniciarVelocimetro,
  detenerVelocimetro,
  pedirUbicacion,
  permisoEncima,
  permisoUbicacion,
} from '@/core/natives/velocimetro'
import { leerAjustes, useVelocimetroWeb } from '@/core/velocimetro/useVelocimetroWeb'
import type { EstadoVelocimetro } from '@/types'
import { ESTADO_CERO } from '@/types'

// ═══════════════════════════════════════════════════════════
// 📊 PANEL — el tablero: velocidad GRANDE al centro (con aguja
// y zonas de color), estadísticas del día, km y totales, aceite
// con su semáforo, y el botón de encender/apagar. En nativo el
// estado viene del servicio (polling 1s); en web, del GPS del
// navegador.
// ═══════════════════════════════════════════════════════════

interface Props {
  irA: (p: 'panel' | 'mantenimiento' | 'ajustes') => void
}

export function PanelView({ irA }: Props) {
  const nativo = esNativo()
  const { mostrar } = useToast()
  const web = useVelocimetroWeb()

  const ajustes = useState(() => leerAjustes())[0]
  const [estadoNativo, setEstadoNativo] = useState<EstadoVelocimetro | null>(null)
  const [faltaUbicacion, setFaltaUbicacion] = useState(false)
  const [faltaEncima, setFaltaEncima] = useState(false)
  const [cargando, setCargando] = useState(false)

  // ── estado nativo: refresco 1s mientras corre ──
  useEffect(() => {
    if (!nativo) return
    let vivo = true
    const sondear = async () => {
      const e = await estadoVelocimetro()
      if (!vivo) return
      setEstadoNativo(e)
      setFaltaEncima(!await permisoEncima())
    }
    void sondear()
    const t = window.setInterval(sondear, 1000)
    return () => {
      vivo = false
      window.clearInterval(t)
    }
  }, [nativo])

  useEffect(() => {
    if (!nativo) return
    void permisoUbicacion().then((ok) => setFaltaUbicacion(!ok))
  }, [nativo])

  const estado: EstadoVelocimetro = nativo ? (estadoNativo ?? ESTADO_CERO) : web.estado

  // ── encender ──
  async function iniciar() {
    vibrar('media')
    if (nativo) {
      setCargando(true)
      try {
        const tieneUbicacion = await pedirUbicacion()
        if (!tieneUbicacion) {
          mostrar('Sin permiso de ubicación el velocímetro no puede medir', 'error', 4000)
          setFaltaUbicacion(true)
          return
        }
        setFaltaUbicacion(false)
        await iniciarVelocimetro({
          intervaloAceiteKm: ajustes.intervaloAceiteKm,
          zonaAmarillaKm: ajustes.zonaAmarillaKm,
          zonaRojaKm: ajustes.zonaRojaKm,
          limiteExcesoKmh: ajustes.limiteExcesoKmh,
          excesoActivo: ajustes.excesoActivo,
          acento: ajustes.acento,
        })
        setFaltaEncima(!await permisoEncima())
        if (await permisoEncima()) {
          mostrar('Velocímetro encendido — la burbujita flota sobre tus apps 🏍️', 'ok', 3200)
        } else {
          mostrar('Encendido — falta «Mostrar sobre otras apps» para la burbujita', 'info', 4500)
        }
      } catch (e) {
        mostrar(e instanceof Error ? e.message : 'No se pudo encender', 'error', 4000)
      } finally {
        setCargando(false)
      }
    } else {
      web.arrancar()
      mostrar('Modo web: usando el GPS del navegador', 'info', 3000)
    }
  }

  // ── apagar ──
  async function detener() {
    vibrar('media')
    if (nativo) {
      try {
        await detenerVelocimetro()
        mostrar('Velocímetro apagado', 'ok')
      } catch {
        mostrar('No se pudo apagar', 'error')
      }
    } else {
      web.parar()
      mostrar('Detenido', 'ok')
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <VistaVelocimetro estado={estado} />

      {/* control único: encender / apagar */}
      {estado.corriendo ? (
        <Boton variante="peligro" tamano="lg" className="w-full" icono={<Square className="h-5 w-5" />} onClick={() => void detener()}>
          Detener velocímetro
        </Boton>
      ) : (
        <Boton variante="primario" tamano="lg" className="w-full" cargando={cargando} icono={<Play className="h-5 w-5" />} onClick={() => void iniciar()}>
          Iniciar velocímetro
        </Boton>
      )}

      {/* permisos que faltan (solo nativo) */}
      {nativo && faltaUbicacion && !estado.corriendo && (
        <PermisoUbicacionTarjeta alPedir={() => void pedirUbicacion().then((ok) => setFaltaUbicacion(!ok))} />
      )}
      {nativo && faltaEncima && (
        <PermisoBurbujaTarjeta alPedir={() => void abrirAjustesEncima()} />
      )}

      {/* km del día + totales */}
      <div className="grid grid-cols-2 gap-3">
        <KPI
          icono={<Sunrise className="h-4 w-4" />}
          etiqueta="Hoy"
          valor={<span className="numeros-tab">{formatearKm(estado.hoyKm)} km</span>}
          detalle="se reinicia a medianoche"
        />
        <KPI
          icono={<Gauge className="h-4 w-4" />}
          etiqueta="Total"
          valor={<span className="numeros-tab">{formatearKm(estado.totalKm)} km</span>}
          detalle="kilometraje acumulado"
        />
      </div>

      {/* ── estadísticas del día: punta, promedio y tiempo en marcha ── */}
      <div className="grid grid-cols-3 gap-3">
        <KPI
          icono={<Zap className="h-4 w-4" />}
          etiqueta="Punta hoy"
          valor={<span className="numeros-tab">{Math.round(estado.velMaxHoy)}</span>}
          detalle={estado.recordVel > 0.5 ? `récord ${Math.round(estado.recordVel)} km/h` : 'tu máxima del día'}
        />
        <KPI
          icono={<TrendingUp className="h-4 w-4" />}
          etiqueta="Promedio"
          valor={<span className="numeros-tab">{Math.round(estado.velPromedio)}</span>}
          detalle="en movimiento (km/h)"
        />
        <KPI
          icono={<Timer className="h-4 w-4" />}
          etiqueta="En marcha"
          valor={<span className="numeros-tab">{formatearTiempo(estado.tiempoMovidoS)}</span>}
          detalle="tiempo andando hoy"
        />
      </div>

      {/* aceite — semáforo en vivo */}
      <button
        onClick={() => irA('mantenimiento')}
        className={`rounded-2xl border p-4 text-left transition-colors ${
          estado.nivel === 'rojo'
            ? 'border-red-500/40 bg-red-500/10'
            : estado.nivel === 'amarillo'
              ? 'border-amber-400/40 bg-amber-400/10'
              : 'border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${
              estado.nivel === 'rojo' ? 'bg-red-500/15 text-red-500' :
              estado.nivel === 'amarillo' ? 'bg-amber-400/15 text-amber-500' : 'bg-acento/15 text-acento'
            }`}>
              <Droplets className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-bold text-neutral-900 dark:text-white">
                Cambio de aceite
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                <span className="numeros-tab">{formatearKm(estado.aceiteKm)}</span> de{' '}
                <span className="numeros-tab">{formatearKm(estado.intervaloAceiteKm)}</span> km
              </p>
            </div>
          </div>
          <span
            className={`numeros-tab shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
              estado.nivel === 'rojo'
                ? 'bg-red-500/20 text-red-500'
                : estado.nivel === 'amarillo'
                  ? 'bg-amber-400/20 text-amber-500'
                  : 'bg-acento/15 text-acento'
            }`}
          >
            {estado.restanteKm <= 0 ? `+${formatearKm(-estado.restanteKm)} vencido` : `faltan ${formatearKm(estado.restanteKm)}`}
          </span>
        </div>
        {/* barrita de progreso */}
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              estado.nivel === 'rojo' ? 'bg-red-500' : estado.nivel === 'amarillo' ? 'bg-amber-400' : 'bg-acento'
            }`}
            style={{ width: `${Math.min(100, (estado.aceiteKm / Math.max(1, estado.intervaloAceiteKm)) * 100)}%` }}
          />
        </div>
      </button>

      {/* reloj + fecha, discretos */}
      <div className="flex items-center justify-center gap-2 text-[11px] text-neutral-400">
        <CalendarDays className="h-3.5 w-3.5" />
        <span className="numeros-tab">{fechaHoy()}</span>
      </div>
    </div>
  )
}

function formatearKm(km: number): string {
  return km >= 100 ? km.toFixed(0).replace(',', '.') : km.toFixed(1)
}

/** 3725 s → "1h 02m" · 415 s → "7m" */
function formatearTiempo(seg: number): string {
  const s = Math.max(0, Math.round(seg))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`
}

function fechaHoy(): string {
  const d = new Date()
  const dias = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
  const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic']
  return `${dias[d.getDay()]} ${d.getDate()} de ${meses[d.getMonth()]} de ${d.getFullYear()} · ${d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}`
}
