import { registerPlugin } from '@capacitor/core'
import { esNativo } from '@/core/natives/plataforma'
import type { EstadoVelocimetro, NivelMantenimiento } from '@/types'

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
//   • estado → velocidad, km del día, km totales y aceite,
//     para el panel de la app
//   • ajustarMantenimiento / reiniciarMantenimiento → el
//     recordatorio de cambio de aceite
//
// En web no existe el plugin → todo degrada silenciosamente y
// el panel usa el GPS del navegador (useVelocimetroWeb).
// ═══════════════════════════════════════════════════════════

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
  iniciar(opciones: { intervaloAceiteKm?: number }): Promise<void>
  /** Apaga el servicio y quita la burbuja. */
  detener(): Promise<void>
  /** Estado vivo del velocímetro. */
  estado(): Promise<EstadoVelocimetro>
  /** Cambia cada cuántos km toca el cambio de aceite. */
  ajustarMantenimiento(opciones: { intervaloKm: number }): Promise<void>
  /** Reinicia el contador de aceite (ya hice el cambio). */
  reiniciarMantenimiento(): Promise<void>
}

const plugin = registerPlugin<VelocimetroTrackPlugin>('VelocimetroTrack')

const ESTADO_CERO: EstadoVelocimetro = {
  corriendo: false,
  velKmh: 0,
  hoyKm: 0,
  totalKm: 0,
  aceiteKm: 0,
  intervaloAceiteKm: 2000,
  restanteKm: 2000,
  nivel: 'verde',
}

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
export async function iniciarVelocimetro(intervaloAceiteKm?: number): Promise<void> {
  if (!esNativo()) return
  await plugin.iniciar({ intervaloAceiteKm })
}

/** Apaga el velocímetro. */
export async function detenerVelocimetro(): Promise<void> {
  if (!esNativo()) return
  await plugin.detener()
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
    }
  } catch {
    return ESTADO_CERO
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

function normalizarNivel(n: unknown): NivelMantenimiento {
  return n === 'amarillo' || n === 'rojo' ? n : 'verde'
}
