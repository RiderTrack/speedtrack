// ═══════════════════════════════════════════════════════════
// 🏍️ SpeedTrack — tipos compartidos de toda la app
// ═══════════════════════════════════════════════════════════

export type Tema = 'oscuro' | 'claro' | 'auto'

export type PestannaId = 'panel' | 'mantenimiento' | 'ajustes'

/** Semáforo del mantenimiento: verde → amarillo → rojo */
export type NivelMantenimiento = 'verde' | 'amarillo' | 'rojo'

export interface Ajustes {
  /** Cada cuántos kilómetros toca el cambio de aceite (default 2000) */
  intervaloAceiteKm: number
}

export const AJUSTES_POR_DEFECTO: Ajustes = {
  intervaloAceiteKm: 2000,
}

/** Estado vivo del velocímetro — lo devuelve el plugin nativo
 *  (o el modo web con el GPS del navegador). */
export interface EstadoVelocimetro {
  corriendo: boolean
  velKmh: number
  hoyKm: number
  totalKm: number
  /** km desde el último cambio de aceite */
  aceiteKm: number
  intervaloAceiteKm: number
  /** km que faltan para el cambio (negativo = vencido) */
  restanteKm: number
  nivel: NivelMantenimiento
}
