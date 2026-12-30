import { useCallback, useEffect, useRef, useState } from 'react'
import { guardar, leer } from '@/core/storage/almacenamiento'
import { registrarDia } from '@/core/historial/historial'
import {
  evaluarFix,
  fixContable,
  nivelMantenimiento,
  restanteKm,
  selloDia,
  type Fix,
} from '@/core/velocimetro/velocidad'
import type { Ajustes, EstadoVelocimetro } from '@/types'
import { AJUSTES_POR_DEFECTO } from '@/types'

// ═══════════════════════════════════════════════════════════
// 🌐 MODO WEB — velocímetro con el GPS del navegador.
//
// En el APK todo esto lo hace el servicio NATIVO (la burbuja
// sigue viva con la pantalla apagada). Pero la versión web
// (GitHub Pages) también tiene que ser un velocímetro real:
// usa navigator.geolocation + la matemática de ridertrack v2,
// persiste el odómetro y las estadísticas del día en
// localStorage, reinicia los km del día a medianoche (dejando
// el día anotado en el historial para el gráfico semanal) y
// calcula la punta máxima, el promedio y el tiempo en marcha.
// ═══════════════════════════════════════════════════════════

interface Odometro {
  totalM: number
  dayM: number
  dayStamp: number
  aceiteM: number
  // ── estadísticas ──
  maxVelHoy: number
  recordVel: number
  sumaVelDt: number
  tiempoMovidoMs: number
}

const ODO_POR_DEFECTO: Odometro = {
  totalM: 0, dayM: 0, dayStamp: selloDia(), aceiteM: 0,
  maxVelHoy: 0, recordVel: 0, sumaVelDt: 0, tiempoMovidoMs: 0,
}

/** Lee el odómetro viejo y le completa las estadísticas nuevas. */
function leerOdo(): Odometro {
  const crudo = leer<Partial<Odometro>>('odometro', ODO_POR_DEFECTO)
  return { ...ODO_POR_DEFECTO, ...crudo }
}

/** Lee los ajustes y completa las claves nuevas (migración). */
export function leerAjustes(): Ajustes {
  const crudo = leer<Partial<Ajustes>>('ajustes', AJUSTES_POR_DEFECTO)
  return { ...AJUSTES_POR_DEFECTO, ...crudo }
}

export function useVelocimetroWeb() {
  const ajustes = useState<Ajustes>(() => leerAjustes())[0]
  const [corriendo, setCorriendo] = useState(false)
  const [estado, setEstado] = useState<EstadoVelocimetro>(() => {
    const odo = leerOdo()
    return armarEstado(false, 0, odo, ajustes)
  })

  const velRef = useRef(0)
  const prevFix = useRef<Fix | null>(null)
  const odoRef = useRef<Odometro>(leerOdo())
  const watchId = useRef<number | null>(null)
  const ultimoGuardado = useRef(0)

  const persistir = useCallback((forzar = false) => {
    const ahora = Date.now()
    if (!forzar && ahora - ultimoGuardado.current < 5000) return
    ultimoGuardado.current = ahora
    guardar('odometro', odoRef.current)
  }, [])

  const refrescar = useCallback(() => {
    setEstado(armarEstado(corriendo, velRef.current, odoRef.current, ajustes))
  }, [corriendo, ajustes])

  // medianoche / cambio de día: el día que termina queda anotado
  // en el historial (para el gráfico) y las estadísticas vuelven a 0
  const rodarDia = useCallback(() => {
    const odo = odoRef.current
    const hoy = selloDia()
    if (odo.dayStamp === hoy) return
    registrarDia(odo.dayStamp, odo.dayM / 1000)
    odo.dayM = 0
    odo.dayStamp = hoy
    odo.maxVelHoy = 0
    odo.sumaVelDt = 0
    odo.tiempoMovidoMs = 0
    persistir(true)
  }, [persistir])

  const arrancar = useCallback(() => {
    if (!('geolocation' in navigator)) return
    setCorriendo(true)
    watchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        const fix: Fix = {
          t: pos.timestamp,
          c: {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            speed: pos.coords.speed,
            accuracy: pos.coords.accuracy,
          },
        }

        rodarDia()

        const lect = evaluarFix(prevFix.current, fix, velRef.current)
        velRef.current = lect.kmh
        const odo = odoRef.current
        if (lect.tipo !== 'ignorado' && fixContable(fix, prevFix.current, lect.distM, lect.dt)) {
          odo.totalM += lect.distM
          odo.dayM += lect.distM
          odo.aceiteM += lect.distM
          // ── estadísticas en vivo ──
          if (lect.dt > 0) {
            const dtS = lect.dt
            odo.tiempoMovidoMs += dtS * 1000
            odo.sumaVelDt += lect.kmh * dtS
            odo.maxVelHoy = Math.max(odo.maxVelHoy, lect.kmh)
            odo.recordVel = Math.max(odo.recordVel, lect.kmh)
          }
          persistir()
        }
        prevFix.current = fix
        setEstado(armarEstado(true, lect.kmh, odo, ajustes))
      },
      () => {
        /* sin permiso / sin señal — se queda en 0 */
      },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 },
    )
  }, [ajustes, persistir, rodarDia])

  const parar = useCallback(() => {
    if (watchId.current !== null) {
      navigator.geolocation.clearWatch(watchId.current)
      watchId.current = null
    }
    velRef.current = 0
    setCorriendo(false)
    persistir(true)
    setEstado(armarEstado(false, 0, odoRef.current, ajustes))
  }, [ajustes, persistir])

  // refresco de reloj/velocidad cuando está parado (EMA a 0) + medianoche
  useEffect(() => {
    if (!corriendo) return
    const t = window.setInterval(() => {
      rodarDia()
      if (velRef.current > 0.3) {
        velRef.current = velRef.current * 0.7
        setEstado(armarEstado(true, velRef.current, odoRef.current, ajustes))
      }
    }, 1000)
    return () => window.clearInterval(t)
  }, [corriendo, ajustes, rodarDia])

  // al cerrar la pestaña: persistir ya
  useEffect(() => {
    const antes = () => persistir(true)
    window.addEventListener('beforeunload', antes)
    return () => window.removeEventListener('beforeunload', antes)
  }, [persistir])

  return { corriendo, estado, arrancar, parar, refrescar, odoRef, ajustes }
}

function armarEstado(corriendo: boolean, vel: number, odo: Odometro, ajustes: Ajustes): EstadoVelocimetro {
  const aceiteKm = odo.aceiteM / 1000
  const intervalo = ajustes.intervaloAceiteKm || AJUSTES_POR_DEFECTO.intervaloAceiteKm
  const tiempoS = odo.tiempoMovidoMs / 1000
  return {
    corriendo,
    velKmh: Math.max(0, vel),
    hoyKm: odo.dayM / 1000,
    totalKm: odo.totalM / 1000,
    aceiteKm,
    intervaloAceiteKm: intervalo,
    restanteKm: restanteKm(aceiteKm, intervalo),
    nivel: nivelMantenimiento(aceiteKm, intervalo),
    velMaxHoy: odo.maxVelHoy,
    recordVel: odo.recordVel,
    velPromedio: tiempoS > 2 ? odo.sumaVelDt / tiempoS : 0,
    tiempoMovidoS: tiempoS,
    zonaAmarillaKm: ajustes.zonaAmarillaKm || AJUSTES_POR_DEFECTO.zonaAmarillaKm,
    zonaRojaKm: ajustes.zonaRojaKm || AJUSTES_POR_DEFECTO.zonaRojaKm,
    limiteExcesoKmh: ajustes.limiteExcesoKmh || AJUSTES_POR_DEFECTO.limiteExcesoKmh,
    excesoActivo: ajustes.excesoActivo !== false,
  }
}
