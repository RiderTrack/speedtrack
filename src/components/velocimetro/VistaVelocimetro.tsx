import { Battery, CircleDot, Signal } from 'lucide-react'
import type { EstadoVelocimetro } from '@/types'
import { vibrar } from '@/core/natives/plataforma'

// ═══════════════════════════════════════════════════════════
// 🏍️ VISTA VELOCÍMETRO — el tablero grande del Panel:
// aro SVG que llena con la velocidad (0→120 km/h) y el número
// al centro, GRANDE, de un vistazo. La versión burbuja (la que
// flota sobre las otras apps) la dibuja el servicio nativo.
// ═══════════════════════════════════════════════════════════

interface Props {
  estado: EstadoVelocimetro
}

const MAX_ARCO = 120 // km/h que llena el aro completo

export function VistaVelocimetro({ estado }: Props) {
  const vel = Math.max(0, Math.min(estado.velKmh, MAX_ARCO))
  const fraccion = estado.corriendo ? vel / MAX_ARCO : 0

  // geometría del aro (stroke-dasharray sobre la vuelta completa)
  const R = 78
  const C = 2 * Math.PI * R
  const visible = 0.75 // ¾ de vuelta, como velocímetro de moto
  const dash = C * visible
  const lleno = dash * fraccion

  const color =
    estado.nivel === 'rojo'
      ? 'stroke-red-400'
      : estado.nivel === 'amarillo'
        ? 'stroke-amber-400'
        : 'stroke-acento'

  return (
    <div className="relative overflow-hidden rounded-3xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 p-6">
      {/* brillo sutil de fondo */}
      <div className="pointer-events-none absolute -top-24 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full bg-acento/10 blur-3xl" />

      <div className="relative mx-auto flex w-full max-w-[280px] flex-col items-center">
        <svg viewBox="0 0 200 200" className="h-[220px] w-[220px] -rotate-[135deg]">
          <circle
            cx="100" cy="100" r={R} fill="none" strokeWidth="14" strokeLinecap="round"
            className="stroke-neutral-800"
            strokeDasharray={`${dash} ${C}`}
          />
          <circle
            cx="100" cy="100" r={R} fill="none" strokeWidth="14" strokeLinecap="round"
            className={`${color} transition-[stroke-dasharray] duration-300`}
            strokeDasharray={`${lleno} ${C}`}
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <p className="text-6xl font-black tabular-nums leading-none text-white drop-shadow-[0_0_12px_rgba(34,211,238,0.35)]">
            {Math.round(estado.velKmh)}
          </p>
          <p className="mt-1 text-xs font-semibold uppercase tracking-[0.2em] text-neutral-400">km/h</p>
        </div>
      </div>

      {/* estado del servicio — línea discreta abajo */}
      <div className="mt-4 flex items-center justify-center gap-4 text-[11px] font-medium">
        {estado.corriendo ? (
          <>
            <span className="flex items-center gap-1 text-acento">
              <CircleDot className="h-3 w-3 animate-pulse" /> GPS activo
            </span>
            <span className="flex items-center gap-1 text-neutral-500">
              <Signal className="h-3 w-3" /> burbuja flotando
            </span>
          </>
        ) : (
          <button onClick={() => vibrar('ligera')} className="flex items-center gap-1 text-neutral-500">
            <Battery className="h-3 w-3" /> detenido — tocá Iniciar
          </button>
        )}
      </div>
    </div>
  )
}
