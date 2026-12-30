import { Layers, MapPin } from 'lucide-react'
import { Boton } from '@/components/ui/Boton'
import type { ReactNode } from 'react'

// ═══════════════════════════════════════════════════════════
// 🔑 TARJETAS DE PERMISO — el velocímetro necesita DOS permisitos:
//   1. Ubicación (GPS)               → cartel del sistema
//   2. «Mostrar sobre otras apps»    → ajuste especial (igual que
//      las burbujitas de WinTrack y PowerTrack)
// Aparecen solo en nativo y solo si falta el permiso. Sin
// permiso de burbuja todo lo demás funciona igual.
// ═══════════════════════════════════════════════════════════

interface PropsPermiso {
  icono: ReactNode
  titulo: string
  detalle: string
  textoBoton: string
  alPedir: () => void
}

export function PermisoTarjeta({ icono, titulo, detalle, textoBoton, alPedir }: PropsPermiso) {
  return (
    <div className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-xs leading-relaxed text-amber-700 dark:text-amber-300">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 shrink-0">{icono}</span>
        <div className="min-w-0 flex-1">
          <p className="font-bold">{titulo}</p>
          <p className="mt-0.5 opacity-90">{detalle}</p>
          <Boton variante="primario" tamano="sm" className="mt-2 w-full" onClick={alPedir}>
            {textoBoton}
          </Boton>
        </div>
      </div>
    </div>
  )
}

export function PermisoUbicacionTarjeta({ alPedir }: { alPedir: () => void }) {
  return (
    <PermisoTarjeta
      icono={<MapPin className="h-4 w-4" />}
      titulo="Permiso de ubicación"
      detalle="El GPS necesita el permiso de ubicación para medir velocidad y kilómetros. Es el permiso normal del sistema, se pide una sola vez."
      textoBoton="Dar permiso de ubicación"
      alPedir={alPedir}
    />
  )
}

export function PermisoBurbujaTarjeta({ alPedir }: { alPedir: () => void }) {
  return (
    <PermisoTarjeta
      icono={<Layers className="h-4 w-4" />}
      titulo="Mostrar sobre otras apps"
      detalle="Para que la burbujita flote sobre Google Maps o cualquier otra app mientras andás en moto, Android pide activar «Mostrar sobre otras apps» — una sola vez (mismo permiso de las burbujitas de WinTrack y PowerTrack)."
      textoBoton="Permitir burbujita (una sola vez)"
      alPedir={alPedir}
    />
  )
}
