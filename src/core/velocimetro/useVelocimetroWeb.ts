import { useCallback, useEffect, useRef, useState } from 'react'
import { guardar, leer } from '@/core/storage/almacenamiento'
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
// persiste el odómetro en localStorage y reinicia los km del
// día a medianoche.
// ═══════════════════════════════════════════════════════════

interface Odometro {
  totalM: number
  dayM: number
  dayStamp: number
  aceiteM: number
}

const ODO_POR_DEFECTO: Odometro = { totalM: 0, dayM: 0, dayStamp: selloDia(), aceiteM: 0 }

export function useVelocimetroWeb() {
  const ajustes = useState<Ajustes>(() => leer<Ajustes>('ajustes', AJUSTES_POR_DEFECTO))[0]
  const [corriendo, setCorriendo] = useState(false)
  const [estado, setEstado] = useState<EstadoVelocimetro>(() => {
    const odo = leer<Odometro>('odometro', ODO_POR_DEFECTO)
    return armarEstado(false, 0, odo, ajustes)
  })

  const velRef = useRef(0)
  const prevFix = useRef<Fix | null>(null)
  const odoRef = useRef<Odometro>(leer<Odometro>('odometro', ODO_POR_DEFECTO))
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

        // medianoche → los km del día vuelven a cero
        const hoy = selloDia()
        if (odoRef.current.dayStamp !== hoy) {
          odoRef.current.dayM = 0
          odoRef.current.dayStamp = hoy
          persistir(true)
        }

        const lect = evaluarFix(prevFix.current, fix, velRef.current)
        velRef.current = lect.kmh
        if (lect.tipo !== 'ignorado' && fixContable(fix, prevFix.current, lect.distM, lect.dt)) {
          odoRef.current.totalM += lect.distM
          odoRef.current.dayM += lect.distM
          odoRef.current.aceiteM += lect.distM
          persistir()
        }
        prevFix.current = fix
        setEstado(armarEstado(true, lect.kmh, odoRef.current, ajustes))
      },
      () => {
        /* sin permiso / sin señal — se queda en 0 */
      },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 },
    )
  }, [ajustes, persistir])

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

  // refresco de reloj/velocidad cuando está parado (EMA a 0)
  useEffect(() => {
    if (!corriendo) return
    const t = window.setInterval(() => {
      if (velRef.current > 0.3) {
        velRef.current = velRef.current * 0.7
        setEstado(armarEstado(true, velRef.current, odoRef.current, ajustes))
      }
    }, 1000)
    return () => window.clearInterval(t)
  }, [corriendo, ajustes])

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
  return {
    corriendo,
    velKmh: Math.max(0, vel),
    hoyKm: odo.dayM / 1000,
    totalKm: odo.totalM / 1000,
    aceiteKm,
    intervaloAceiteKm: intervalo,
    restanteKm: restanteKm(aceiteKm, intervalo),
    nivel: nivelMantenimiento(aceiteKm, intervalo),
  }
}
