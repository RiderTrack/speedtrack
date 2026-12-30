import { leer, guardar } from '@/core/storage/almacenamiento'
import { selloDia } from '@/core/velocimetro/velocidad'
import type { CambioAceite, DiaHistorial, Historial } from '@/types'

// ═══════════════════════════════════════════════════════════
// 📜 HISTORIAL (modo web) — los días para el gráfico semanal
// y el registro de cambios de aceite, en localStorage.
// En el APK esto lo guarda el servicio nativo en SharedPreferences
// (mismas estructuras) — este módulo es el espejo web.
// ═══════════════════════════════════════════════════════════

const MAX_DIAS = 14
const MAX_ACEITE = 30

function leerDias(): DiaHistorial[] {
  try {
    const arr = leer<DiaHistorial[]>('hist_dias', [])
    return Array.isArray(arr) ? arr.filter((x) => x && typeof x.d === 'number') : []
  } catch {
    return []
  }
}

function leerAceite(): CambioAceite[] {
  try {
    const arr = leer<CambioAceite[]>('hist_aceite', [])
    return Array.isArray(arr) ? arr.filter((x) => x && typeof x.t === 'number') : []
  } catch {
    return []
  }
}

/** Registra (o reemplaza) el km de un día — sello yyyyMMdd. */
export function registrarDia(d: number, km: number): void {
  let dias = leerDias().filter((x) => x.d !== d)
  dias.push({ d, km: Math.round(km * 10) / 10 })
  dias.sort((a, b) => a.d - b.d)
  if (dias.length > MAX_DIAS) dias = dias.slice(dias.length - MAX_DIAS)
  guardar('hist_dias', dias)
}

/** Registra un cambio de aceite hecho ahora, con el km total actual. */
export function registrarCambioAceite(totalKm: number): void {
  const cambios = leerAceite()
  cambios.push({ t: Date.now(), km: Math.round(totalKm * 10) / 10 })
  const recortados = cambios.length > MAX_ACEITE ? cambios.slice(cambios.length - MAX_ACEITE) : cambios
  guardar('hist_aceite', recortados)
}

/** Historial completo + el día de HOY en vivo (km acumulados). */
export function leerHistorial(hoyKm: number): Historial {
  const dias = leerDias().filter((x) => x.d !== selloDia())
  dias.push({ d: selloDia(), km: Math.round(hoyKm * 10) / 10 })
  dias.sort((a, b) => a.d - b.d)
  return { dias: dias.slice(-8), aceite: leerAceite() }
}

