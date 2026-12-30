// ═══════════════════════════════════════════════════════════
// 🏍️ IDENTIDAD DE SPEEDTRACK — única fuente de verdad.
//
// Nacida del esqueleto TrackStack (la madre de la familia):
// React 19 + Vite 6 + Tailwind 4 + Capacitor 6, con el motor
// del velocímetro y la burbuja en Java nativo (android-plugin/).
//
// prefijoClaves: TODAS las claves de localStorage llevan este
// prefijo (`speedtrack_ajustes`, `speedtrack_odometro`…) — así
// los datos de cada app de la familia quedan aislados.
// ═══════════════════════════════════════════════════════════

export interface IdentidadApp {
  nombre: string
  id: string
  version: string
  prefijoClaves: string
  acento: string
  descripcion: string
}

export const APP: IdentidadApp = {
  nombre: 'SpeedTrack',
  id: 'com.ridertrack.speedtrack',
  version: '1.1.0',
  prefijoClaves: 'speedtrack',
  acento: '#22d3ee',
  descripcion:
    'Velocímetro flotante para moto — burbuja sobre otras apps, GPS en servicio en primer plano, km del día y totales, recordatorio de cambio de aceite.',
}
