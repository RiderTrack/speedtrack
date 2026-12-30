// ═══════════════════════════════════════════════════════════
// ⚡ VELOCIDAD GPS — portada de RiderTrack V2 (Fase 3.36).
// ───────────────────────────────────────────────────────────
// La matemática del velocímetro y el odómetro, PURA (sin React)
// para poder testearla a solas.
//
// En orden de confianza:
//   1. coords.speed (doppler del chip, la medición EXACTA que
//      usan Waze/Google Maps) → ×3.6
//   2. Pitágoras √(a²+b²) entre fixes + Δt del timestamp DEL
//      FIX (no del momento de recepción)
// Y todo pasa por un suavizado EMA para que el número no
// tiemble. Los mismos filtros alimentan el odómetro: saltos
// de teletransporte, fixes en ráfaga y ruido parado no
// cuentan kilómetros.
// ═══════════════════════════════════════════════════════════

export interface Coordenadas {
  lat: number
  lng: number
  speed?: number | null
  accuracy?: number | null
}

export interface Fix {
  c: Coordenadas
  /** ms epoch — el timestamp DEL FIX, no de recepción */
  t: number
}

export interface LecturaVelocidad {
  /** km/h suavizada y lista para mostrar */
  kmh: number
  /** km/h cruda de esta medición (antes del EMA) */
  kmhCruda: number
  /** metros entre el fix anterior y este */
  distM: number
  /** segundos entre fixes (por timestamp del fix) */
  dt: number
  /** de dónde salió el número */
  tipo: 'doppler' | 'haversine' | 'parado' | 'ignorado'
}

// ── Constantes afinadas para moto en ciudad (ridertrack v2) ──
export const VELO_MAX_KMH = 120
/** Fixes más juntos que esto = ráfaga/cache repetido → se ignoran */
export const DT_MIN_S = 0.4
/** Hueco mayor a esto sin fixes → no se calcula velocidad (GPS dormido) */
export const DT_MAX_S = 30
/** Menos de esto entre fixes = parado (ruido GPS), velocidad → 0 */
export const DIST_QUIETO_M = 2
/** Salto mayor a esto = teletransporte GPS (no cuenta para el odómetro) */
export const DIST_SALTO_M = 400
/** Fix con precisión peor que esto no alimenta velocidad ni odómetro */
export const ACCURACY_MAX_M = 60

/** Metros entre dos coordenadas (aprox local — Pitágoras CORRECTO) */
export function metrosEntre(a: Coordenadas, b: Coordenadas): number {
  const mLat = (a.lat - b.lat) * 111320
  const cosLat = Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180)
  const mLng = (a.lng - b.lng) * 111320 * cosLat
  return Math.hypot(mLat, mLng)
}

/** Media móvil exponencial — suaviza sin retrasar como un promedio */
export function ema(actual: number, nuevo: number, alfa: number): number {
  return actual + (nuevo - actual) * alfa
}

/**
 * Evalúa un fix nuevo contra el anterior y devuelve la lectura de
 * velocidad. `velActual` entra solo para que el EMA viva aquí.
 */
export function evaluarFix(prev: Fix | null, actual: Fix, velActualKmh: number): LecturaVelocidad {
  const dt = prev ? (actual.t - prev.t) / 1000 : 0
  const distM = prev ? metrosEntre(actual.c, prev.c) : 0

  // Sin anterior, o fixes en ráfaga (cache entregado varias veces):
  // nada que calcular — el caller conserva la velocidad actual.
  if (!prev || dt < DT_MIN_S) {
    return { kmh: velActualKmh, kmhCruda: velActualKmh, distM, dt, tipo: 'ignorado' }
  }

  // ⚡ 1) DOPPLER del chip GPS — exacta (m/s → km/h)
  if (typeof actual.c.speed === 'number' && actual.c.speed >= 0) {
    const cruda = actual.c.speed * 3.6
    return { kmh: ema(velActualKmh, cruda, 0.5), kmhCruda: cruda, distM, dt, tipo: 'doppler' }
  }

  // GPS dormido / pantallazo de fondo: no inventar velocidad
  if (dt > DT_MAX_S) {
    return { kmh: 0, kmhCruda: 0, distM, dt, tipo: 'ignorado' }
  }

  // 🅿️ Parado (menos de DIST_QUIETO_M entre fixes = ruido)
  if (distM < DIST_QUIETO_M) {
    return { kmh: ema(velActualKmh, 0, 0.4), kmhCruda: 0, distM, dt, tipo: 'parado' }
  }

  // 📐 2) Pitágoras correcto con Δt del timestamp del fix
  const cruda = (distM / dt) * 3.6
  return { kmh: ema(velActualKmh, cruda, 0.35), kmhCruda: cruda, distM, dt, tipo: 'haversine' }
}

/** ¿Este fix es confiable para ACUMULAR kilómetros? */
export function fixContable(f: Fix, prev: Fix | null, distM: number, dt: number): boolean {
  if (typeof f.c.accuracy === 'number' && f.c.accuracy > ACCURACY_MAX_M) return false
  if (!prev) return false
  if (dt > DT_MAX_S) return false // GPS dormido: hay hueco, no es distancia continua
  if (distM > DIST_SALTO_M) return false // teletransporte
  if (distM < 1) return false // ruido puro
  return true
}

// ───────────────────────────────────────────────────────────
// 🛢️ MANTENIMIENTO (aceite) — niveles de color para la
// burbuja y el panel: verde (tranqui), amarillo (se acerca),
// rojo (vencido).
// ───────────────────────────────────────────────────────────

/** ¿Cuánto falta para el cambio? (negativo = vencido) */
export function restanteKm(desdeCambioKm: number, intervaloKm: number): number {
  return intervaloKm - desdeCambioKm
}

/** Semáforo: verde hasta el 80% del intervalo, amarillo hasta
 *  agotarlo, rojo cuando vence o se pasa. */
export function nivelMantenimiento(desdeCambioKm: number, intervaloKm: number): 'verde' | 'amarillo' | 'rojo' {
  const falta = restanteKm(desdeCambioKm, intervaloKm)
  if (falta <= 0) return 'rojo'
  if (falta <= intervaloKm * 0.2) return 'amarillo'
  return 'verde'
}

/** Fecha local en formato YYYYMMDD — sello del «día» del odómetro. */
export function selloDia(d = new Date()): number {
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()
}

// ───────────────────────────────────────────────────────────
// 🎨 ZONAS DE COLOR POR VELOCIDAD — el aro y el número del
// velocímetro van cambiando de color mientras acelerás
// (cian tranqui → amarillo → rojo), y el aviso de exceso
// parpadea pasando el límite.
// ───────────────────────────────────────────────────────────

/** Zona de color de una velocidad: normal (cian) / amarilla / roja. */
export function zonaVelocidad(velKmh: number, amarillaKm: number, rojaKm: number): 'normal' | 'amarilla' | 'roja' {
  if (velKmh >= rojaKm) return 'roja'
  if (velKmh >= amarillaKm) return 'amarilla'
  return 'normal'
}

/** ¿Pasó el límite de exceso (con histéresis para no re-avisar)? */
export function enExceso(velKmh: number, limiteKmh: number): boolean {
  return velKmh >= limiteKmh
}

