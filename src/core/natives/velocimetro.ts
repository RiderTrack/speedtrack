import { registerPlugin } from '@capacitor/core'
import { esNativo } from '@/core/natives/plataforma'
import { ESTADO_CERO } from '@/types'
import type { EstadoVelocimetro, Historial, NivelMantenimiento } from '@/types'

// ═══════════════════════════════════════════════════════════
// ⚡ PLUGIN NATIVO "VelocimetroTrack" — el corazón de la app.
//
// El velocímetro NO vive en la WebView: vive en Java nativo
// (android-plugin/VelocimetroService.java), porque tiene que
// seguir funcionando con la PANTALLA APAGADA o con otra app
// abierta. Este puente es lo único que la WebView ve:
//
//   • permisoUbicacion / pedirUbicacion → permiso de GPS
//   • permisoEncima / abrirAjustesEncima → «Mostrar sobre
//     otras apps» (SYSTEM_ALERT_WINDOW, igual que WinTrack
//     y PowerTrack)
//   • iniciar / detener → enciende/apaga el servicio en
//     primer plano (GPS + burbuja flotante)
//   • estado → velocidad, km, aceite, estadísticas y zonas
//   • ajustarMantenimiento / reiniciarMantenimiento → aceite
//   • ajustarVisual → zonas de color + límite de exceso
//   • historial → días para el gráfico + cambios de aceite
//
// En web no existe el plugin → todo degrada silenciosamente y
// el panel usa el GPS del navegador (useVelocimetroWeb).
// ═══════════════════════════════════════════════════════════

interface OpcionesVisual {
  zonaAmarillaKm?: number
  zonaRojaKm?: number
  limiteExcesoKmh?: number
  excesoActivo?: boolean
  /** color de acento en hex (#22d3ee) — pinta burbuja y zonas */
  acento?: string
}

interface VelocimetroTrackPlugin {
  /** ¿Ya concedió el permiso de ubicación (GPS)? */
  permisoUbicacion(): Promise<{ concedido: boolean }>
  /** Pide el permiso de ubicación (cartel del sistema). */
  pedirUbicacion(): Promise<{ concedido: boolean }>
  /** ¿Ya concedió «Mostrar sobre otras apps»? */
  permisoEncima(): Promise<{ concedido: boolean }>
  /** Abre el ajuste «Mostrar sobre otras apps» de SpeedTrack. */
  abrirAjustesEncima(): Promise<void>
  /** Enciende el servicio: GPS + notificación + burbuja flotante. */
  iniciar(opciones: { intervaloAceiteKm?: number } & OpcionesVisual): Promise<void>
  /** Apaga el servicio y quita la burbuja. */
  detener(): Promise<void>
  /** Estado vivo del velocímetro. */
  estado(): Promise<EstadoVelocimetro>
  /** Historial (días + cambios de aceite) para el gráfico. */
  historial(): Promise<Historial>
  /** Cambia cada cuántos km toca el cambio de aceite. */
  ajustarMantenimiento(opciones: { intervaloKm: number }): Promise<void>
  /** Reinicia el contador de aceite (ya hice el cambio). */
  reiniciarMantenimiento(): Promise<void>
  /** Cambia zonas de color y límite de exceso — en vivo. */
  ajustarVisual(opciones: OpcionesVisual): Promise<void>
}

const plugin = registerPlugin<VelocimetroTrackPlugin>('VelocimetroTrack')

/** ¿Ya concedió el permiso de ubicación? (web: false) */
export async function permisoUbicacion(): Promise<boolean> {
  if (!esNativo()) return false
  try {
    const r = await plugin.permisoUbicacion()
    return r.concedido === true
  } catch {
    return false
  }
}

/** Pide el permiso de ubicación — devuelve si quedó concedido. */
export async function pedirUbicacion(): Promise<boolean> {
  if (!esNativo()) return false
  try {
    const r = await plugin.pedirUbicacion()
    return r.concedido === true
  } catch {
    return false
  }
}

/** ¿Ya concedió «Mostrar sobre otras apps»? (web: false) */
export async function permisoEncima(): Promise<boolean> {
  if (!esNativo()) return false
  try {
    const r = await plugin.permisoEncima()
    return r.concedido === true
  } catch {
    return false
  }
}

/** Lleva al ajuste «Mostrar sobre otras apps» para SpeedTrack. */
export async function abrirAjustesEncima(): Promise<boolean> {
  if (!esNativo()) return false
  try {
    await plugin.abrirAjustesEncima()
    return true
  } catch {
    return false
  }
}

/** Enciende el velocímetro (servicio + burbuja). */
export async function iniciarVelocimetro(opciones?: { intervaloAceiteKm?: number } & OpcionesVisual): Promise<void> {
  if (!esNativo()) return
  try {
    await plugin.iniciar(opciones ?? {})
  } catch {
    /* ajustes viejos sin las nuevas claves — el servicio usa las guardadas */
  }
}

/** Apaga el velocímetro. */
export async function detenerVelocimetro(): Promise<void> {
  if (!esNativo()) return
  try {
    await plugin.detener()
  } catch {
    /* sin servicio corriendo */
  }
}

/** Estado vivo (web: el estado cero — el panel usa su propio hook). */
export async function estadoVelocimetro(): Promise<EstadoVelocimetro> {
  if (!esNativo()) return ESTADO_CERO
  try {
    const r = await plugin.estado()
    return {
      corriendo: !!r.corriendo,
      velKmh: r.velKmh ?? 0,
      hoyKm: r.hoyKm ?? 0,
      totalKm: r.totalKm ?? 0,
      aceiteKm: r.aceiteKm ?? 0,
      intervaloAceiteKm: r.intervaloAceiteKm ?? 2000,
      restanteKm: r.restanteKm ?? 0,
      nivel: normalizarNivel(r.nivel),
      velMaxHoy: r.velMaxHoy ?? 0,
      recordVel: r.recordVel ?? 0,
      velPromedio: r.velPromedio ?? 0,
      tiempoMovidoS: r.tiempoMovidoS ?? 0,
      zonaAmarillaKm: r.zonaAmarillaKm ?? 40,
      zonaRojaKm: r.zonaRojaKm ?? 70,
      limiteExcesoKmh: r.limiteExcesoKmh ?? 80,
      excesoActivo: r.excesoActivo !== false,
    }
  } catch {
    return ESTADO_CERO
  }
}

/** Historial para el gráfico semanal y la lista de cambios de aceite. */
export async function historialVelocimetro(): Promise<Historial | null> {
  if (!esNativo()) return null
  try {
    return await plugin.historial()
  } catch {
    return null
  }
}

/** Cambia el intervalo del cambio de aceite (km). */
export async function ajustarMantenimiento(intervaloKm: number): Promise<void> {
  if (!esNativo()) return
  try {
    await plugin.ajustarMantenimiento({ intervaloKm })
  } catch {
    /* web */
  }
}

/** Reinicia el contador de aceite (ya hice el cambio). */
export async function reiniciarMantenimiento(): Promise<void> {
  if (!esNativo()) return
  try {
    await plugin.reiniciarMantenimiento()
  } catch {
    /* web */
  }
}

/** Cambia zonas de color y límite de exceso — en vivo. */
export async function ajustarVisual(opciones: OpcionesVisual): Promise<void> {
  if (!esNativo()) return
  try {
    await plugin.ajustarVisual(opciones)
  } catch {
    /* web — queda guardado igual en los ajustes locales */
  }
}

function normalizarNivel(n: unknown): NivelMantenimiento {
  return n === 'amarillo' || n === 'rojo' ? n : 'verde'
}
