import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { Browser } from '@capacitor/browser'
import { SplashScreen } from '@capacitor/splash-screen'
import { StatusBar, Style } from '@capacitor/status-bar'

// ═══════════════════════════════════════════════════════════
// 📱 CAPA NATIVA — Capacitor con guardas web: todo lo de acá
// se puede llamar desde cualquier vista sin pensar en la
// plataforma (en web degrada silenciosamente).
// ═══════════════════════════════════════════════════════════

export const esNativo = (): boolean => Capacitor.isNativePlatform()

/** 'web' | 'android' | 'ios' */
export const plataformaActual = (): string => Capacitor.getPlatform()

export async function vibrar(intensidad: 'ligera' | 'media' | 'fuerte' = 'ligera'): Promise<void> {
  try {
    const estilo =
      intensidad === 'fuerte' ? ImpactStyle.Heavy : intensidad === 'media' ? ImpactStyle.Medium : ImpactStyle.Light
    await Haptics.impact({ style: estilo })
  } catch {
    /* web sin soporte */
  }
}

/** Abre una URL externa — en APK abre una pestaña del navegador
 *  del sistema (Browser plugin); en web, una pestaña normal. */
export async function abrirURL(url: string): Promise<boolean> {
  try {
    if (esNativo()) {
      await Browser.open({ url, presentationStyle: 'fullscreen' })
    } else {
      window.open(url, '_blank', 'noopener')
    }
    return true
  } catch {
    try {
      window.open(url, '_blank', 'noopener')
      return true
    } catch {
      return false
    }
  }
}

/** Arranque nativo: splash + status bar oscuro. Web-safe. */
export async function arranqueNativo(): Promise<void> {
  try {
    await SplashScreen.hide()
  } catch {
    /* web */
  }
  try {
    await StatusBar.setStyle({ style: Style.Dark })
  } catch {
    /* web */
  }
}
