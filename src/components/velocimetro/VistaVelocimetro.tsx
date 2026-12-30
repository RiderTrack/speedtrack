import { Battery, CircleDot, Signal } from 'lucide-react'
import type { EstadoVelocimetro } from '@/types'
import { vibrar } from '@/core/natives/plataforma'
import { zonaVelocidad } from '@/core/velocimetro/velocidad'

// ═══════════════════════════════════════════════════════════
// 🏍️ VISTA VELOCÍMETRO — el tablero grande del Panel:
// aro SVG que llena con la velocidad (0→120 km/h), AGUJA que
// gira como un velocímetro de moto real, y COLOR que cambia
// por zonas mientras acelerás (cian → amarillo → rojo).
// Pasando el límite de exceso, el número y el borde PARPADEAN
// en rojo — lo ves de reojo sin leer números.
// La versión burbuja (la que flota sobre las apps) la dibuja
// el servicio nativo con los mismos colores.
// ═══════════════════════════════════════════════════════════

interface Props {
  estado: EstadoVelocimetro
}

const MAX_ARCO = 120 // km/h que llena el aro completo

export function VistaVelocimetro({ estado }: Props) {
  const vel = Math.max(0, Math.min(estado.velKmh, MAX_ARCO))
  const fraccion = estado.corriendo ? vel / MAX_ARCO : 0

  // ── zona de color por velocidad ──
  const zona = zonaVelocidad(vel, estado.zonaAmarillaKm, estado.zonaRojaKm)
  const exceso = estado.excesoActivo && estado.corriendo && vel >= estado.limiteExcesoKmh

  const colorAro =
    zona === 'roja' ? '#f87171' : zona === 'amarilla' ? '#fbbf24' : 'var(--ts-acento)'
  const colorTexto =
    zona === 'roja' ? 'text-red-400' : zona === 'amarilla' ? 'text-amber-400' : 'text-acento'
  const glow =
    zona === 'roja'
      ? 'drop-shadow-[0_0_14px_rgba(248,113,113,0.5)]'
      : zona === 'amarilla'
        ? 'drop-shadow-[0_0_14px_rgba(251,191,36,0.4)]'
        : 'drop-shadow-[0_0_12px_rgba(34,211,238,0.35)]'

  // ── geometría del aro (stroke-dasharray sobre la vuelta completa) ──
  const R = 78
  const C = 2 * Math.PI * R
  const visible = 0.75 // ¾ de vuelta, como velocímetro de moto
  const dash = C * visible
  const lleno = dash * fraccion

  // ── aguja: ángulo del inicio (135°) + ¾ de vuelta según la velocidad ──
  const anguloAguja = 135 + 270 * fraccion

  // ── rayitas que marcan dónde arranca cada zona ──
  const marcas: Array<{ angulo: number; color: string }> = []
  const zonaA = Math.max(1, Math.min(MAX_ARCO, estado.zonaAmarillaKm))
  const zonaR = Math.max(zonaA + 1, Math.min(MAX_ARCO, estado.zonaRojaKm))
  if (estado.corriendo || vel > 0) {
    marcas.push({ angulo: 135 + 270 * (zonaA / MAX_ARCO), color: '#fbbf2477' })
    marcas.push({ angulo: 135 + 270 * (zonaR / MAX_ARCO), color: '#f8717177' })
  }

  return (
    <div
      className={`relative overflow-hidden rounded-3xl border p-6 transition-colors duration-500 ${
        exceso
          ? 'border-red-500/60 bg-gradient-to-b from-red-950/40 to-neutral-950'
          : 'border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950'
      }`}
    >
      {/* brillo sutil de fondo que sigue la zona */}
      <div
        className="pointer-events-none absolute -top-24 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full blur-3xl transition-colors duration-500"
        style={{
          backgroundColor:
            zona === 'roja' ? 'rgba(248,113,113,0.14)' : zona === 'amarilla' ? 'rgba(251,191,36,0.12)' : 'rgba(34,211,238,0.10)',
        }}
      />

      <div className="relative mx-auto flex w-full max-w-[280px] flex-col items-center">
        <svg viewBox="0 0 200 200" className="h-[220px] w-[220px]">
          {/* aro base + aro activo (¾ de vuelta, rotado 135°) */}
          <g transform="rotate(-135 100 100)">
            <circle
              cx="100" cy="100" r={R} fill="none" strokeWidth="14" strokeLinecap="round"
              className="stroke-neutral-800"
              strokeDasharray={`${dash} ${C}`}
            />
            <circle
              cx="100" cy="100" r={R} fill="none" strokeWidth="14" strokeLinecap="round"
              className={`transition-[stroke-dasharray] duration-300 ${exceso ? 'animate-pulse' : ''}`}
              strokeDasharray={`${lleno} ${C}`}
              stroke={colorAro}
            />
          </g>

          {/* rayitas de zona (amarilla / roja) */}
          {marcas.map((m, i) => (
            <line
              key={i}
              x1={100 + (R - 9) * Math.cos((m.angulo * Math.PI) / 180)}
              y1={100 + (R - 9) * Math.sin((m.angulo * Math.PI) / 180)}
              x2={100 + (R + 9) * Math.cos((m.angulo * Math.PI) / 180)}
              y2={100 + (R + 9) * Math.sin((m.angulo * Math.PI) / 180)}
              stroke={m.color} strokeWidth="3" strokeLinecap="round"
            />
          ))}

          {/* ⚡ LA AGUJA — gira siguiendo la velocidad */}
          <g
            style={{
              transform: `rotate(${anguloAguja}deg)`,
              transformOrigin: '100px 100px',
              transition: 'transform 380ms cubic-bezier(0.2, 0.8, 0.3, 1)',
            }}
          >
            <line
              x1="100" y1="100" x2={100 + R - 16} y2="100"
              stroke={colorAro} strokeWidth="5" strokeLinecap="round"
              opacity={estado.corriendo ? 1 : 0.35}
            />
          </g>

          {/* eje central */}
          <circle cx="100" cy="100" r="7" fill="#0c0f11" stroke={colorAro} strokeWidth="3" />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <p
            className={`numeros-tab text-6xl font-black leading-none ${colorTexto} ${glow} ${exceso ? 'animate-pulse' : ''}`}
            style={{ textShadow: undefined }}
          >
            {Math.round(estado.velKmh)}
          </p>
          <p className="mt-1 text-xs font-semibold uppercase tracking-[0.2em] text-neutral-400">km/h</p>
          {exceso && (
            <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-red-400 animate-pulse">
              ⚠ exceso · límite {estado.limiteExcesoKmh}
            </p>
          )}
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
