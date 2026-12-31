// ═══════════════════════════════════════════════════════════
// 🏍️ SpeedTrack — tipos compartidos de toda la app
// ═══════════════════════════════════════════════════════════

export type Tema = 'oscuro' | 'claro' | 'auto'

export type PestannaId = 'panel' | 'mantenimiento' | 'ajustes'

/** Semáforo del mantenimiento: verde → amarillo → rojo */
export type NivelMantenimiento = 'verde' | 'amarillo' | 'rojo'

/** Zona de color por velocidad: normal (cian) → amarilla → roja */
export type ZonaVelocidad = 'normal' | 'amarilla' | 'roja'

/** Un día del historial de kilómetros (para el gráfico semanal) */
export interface DiaHistorial {
  /** sello yyyyMMdd del día */
  d: number
  /** km recorridos ese día */
  km: number
}

/** Un cambio de aceite registrado */
export interface CambioAceite {
  /** fecha en ms epoch */
  t: number
  /** km totales de la moto en el momento del cambio */
  km: number
}

export interface Ajustes {
  /** Cada cuántos kilómetros toca el cambio de aceite (default 2000) */
  intervaloAceiteKm: number
  /** Desde esta velocidad el color pasa a amarillo (default 40) */
  zonaAmarillaKm: number
  /** Desde esta velocidad el color pasa a rojo (default 70) */
  zonaRojaKm: number
  /** Límite de exceso: al pasarlo la burbuja parpadea y vibra (default 80) */
  limiteExcesoKmh: number
  /** ¿El aviso de exceso está activo? */
  excesoActivo: boolean
  /** Color de acento de la app en hex (default cian de la familia) */
  acento: string
}

export const AJUSTES_POR_DEFECTO: Ajustes = {
  intervaloAceiteKm: 2000,
  zonaAmarillaKm: 40,
  zonaRojaKm: 70,
  limiteExcesoKmh: 80,
  excesoActivo: true,
  acento: '#22d3ee',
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
  // ── estadísticas del día ──
  /** velocidad máxima de hoy (km/h) */
  velMaxHoy: number
  /** récord histórico de velocidad (km/h) */
  recordVel: number
  /** promedio de velocidad en movimiento (km/h) */
  velPromedio: number
  /** segundos en movimiento hoy */
  tiempoMovidoS: number
  // ── zonas de color + exceso (config en vivo) ──
  zonaAmarillaKm: number
  zonaRojaKm: number
  limiteExcesoKmh: number
  excesoActivo: boolean
}

export const ESTADO_CERO: EstadoVelocimetro = {
  corriendo: false,
  velKmh: 0,
  hoyKm: 0,
  totalKm: 0,
  aceiteKm: 0,
  intervaloAceiteKm: 2000,
  restanteKm: 2000,
  nivel: 'verde',
  velMaxHoy: 0,
  recordVel: 0,
  velPromedio: 0,
  tiempoMovidoS: 0,
  zonaAmarillaKm: 40,
  zonaRojaKm: 70,
  limiteExcesoKmh: 80,
  excesoActivo: true,
}

/** Historial completo (lo pide la pestaña Mantenimiento) */
export interface Historial {
  dias: DiaHistorial[]
  aceite: CambioAceite[]
}
