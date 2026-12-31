import { useEffect, useRef, useState } from 'react'
import { Battery, CircleDot, Maximize2, Signal } from 'lucide-react'
import type { EstadoVelocimetro } from '@/types'
import { vibrar } from '@/core/natives/plataforma'
import { zonaVelocidad } from '@/core/velocimetro/velocidad'
import { SieteSegmentos } from '@/components/velocimetro/SieteSegmentos'

// ═══════════════════════════════════════════════════════════
// 🏍️ VISTA VELOCÍMETRO — el tablero GRANDE del Panel, como el
// tablero de una moto moderna:
//
//   • aro con ZONAS PINTADAS (cian → tramo amarillo → tramo
//     rojo, estilo redline de cuenta-vueltas)
//   • marcas cada 10 km/h (más gruesas cada 20) + números
//     (0, 20, 40… 120) alrededor del aro
//   • AGUJA CÓNICA con FÍSICA: al acelerar fuerte se pasa un
//     toque y vuelve (resorte amortiguado), como aguja mecánica
//   • marcador de PUNTA del día (rayita punteada que queda
//     clavada en tu máxima)
//   • número en display LCD de 7 segmentos (con fantasma)
//   • al pasar el límite: número y borde PARPADEAN en rojo
//   • al batir tu récord: la aguja hace una vuelta completa +
//     vibración de festejo
//   • tocá el tablero → velocidad GIGANTE a pantalla completa
//     (ideal con sol fuerte)
//
// La versión burbuja (la que flota sobre las apps) la dibuja el
// servicio nativo con los mismos colores y estilo.
// ═══════════════════════════════════════════════════════════

interface Props {
  estado: EstadoVelocimetro
}

const MAX_ARCO = 120 // km/h que llena el aro completo
const A0 = 135 // grados donde arranca el arco (abajo-izquierda)
const SWEEP = 270 // ¾ de vuelta, como velocímetro de moto
const C = 120 // centro del viewBox 240x240
const R = 86 // radio del aro
const TRAZO = 13
const CIRC = 2 * Math.PI * R

const AMARILLO = '#fbbf24'
const ROJO = '#f87171'

function pol(r: number, grados: number): [number, number] {
  const rad = (grados * Math.PI) / 180
  return [C + r * Math.cos(rad), C + r * Math.sin(rad)]
}

/** Lee el acento actual de la CSS var (y se refresca cuando
 *  el usuario lo cambia en Ajustes). */
function useAcento(): string {
  const leer = () =>
    getComputedStyle(document.documentElement).getPropertyValue('--ts-acento').trim() || '#22d3ee'
  const [acento, setAcento] = useState(leer)
  useEffect(() => {
    const alCambiar = () => setAcento(leer())
    window.addEventListener('st-acento-cambiado', alCambiar)
    return () => window.removeEventListener('st-acento-cambiado', alCambiar)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return acento
}

export function VistaVelocimetro({ estado }: Props) {
  const acento = useAcento()
  const vel = Math.max(0, Math.min(estado.velKmh, MAX_ARCO))
  const fraccion = estado.corriendo ? vel / MAX_ARCO : 0

  // ── zona de color + parpadeo de exceso ──
  const zona = zonaVelocidad(vel, estado.zonaAmarillaKm, estado.zonaRojaKm)
  const exceso = estado.excesoActivo && estado.corriendo && estado.velKmh >= estado.limiteExcesoKmh
  const [parpadeo, setParpadeo] = useState(false)
  useEffect(() => {
    if (!exceso) {
      setParpadeo(false)
      return
    }
    const t = window.setInterval(() => setParpadeo((p) => !p), 460)
    return () => window.clearInterval(t)
  }, [exceso])

  const colorVel =
    exceso && parpadeo ? '#ffffff' : zona === 'roja' ? ROJO : zona === 'amarilla' ? AMARILLO : acento

  // ── pantalla completa (velocidad gigante) ──
  const [gigante, setGigante] = useState(false)
  useEffect(() => {
    if (!gigante) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setGigante(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [gigante])

  // ── física de la aguja (resorte amortiguado, requestAnimationFrame) ──
  const agujaRef = useRef<SVGGElement | null>(null)
  const angRef = useRef(A0)
  const velAngRef = useRef(0)
  const objetivoRef = useRef(A0)

  useEffect(() => {
    objetivoRef.current = A0 + SWEEP * fraccion
  }, [fraccion])

  // 🎉 celebración de récord: una sola por andada, la aguja da
  // la vuelta completa + vibración de festejo
  const recordArranque = useRef<number | null>(null)
  const celebradoRef = useRef(false)
  const celebracionHasta = useRef(0)
  useEffect(() => {
    if (recordArranque.current === null) {
      recordArranque.current = estado.recordVel
      return
    }
    if (
      !celebradoRef.current &&
      recordArranque.current > 10 &&
      estado.recordVel > recordArranque.current + 1
    ) {
      celebradoRef.current = true
      celebracionHasta.current = performance.now() + 1200
      void vibrar('fuerte')
    }
  }, [estado.recordVel])

  useEffect(() => {
    let raf = 0
    let prev = performance.now()
    const paso = (t: number) => {
      const dt = Math.min(0.05, (t - prev) / 1000)
      prev = t
      const objetivo = t < celebracionHasta.current ? A0 + SWEEP : objetivoRef.current
      const k = 170
      const c = 24
      const x = angRef.current - objetivo
      velAngRef.current += (-k * x - c * velAngRef.current) * dt
      angRef.current += velAngRef.current * dt
      agujaRef.current?.setAttribute('transform', `rotate(${angRef.current} ${C} ${C})`)
      raf = requestAnimationFrame(paso)
    }
    raf = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(raf)
  }, [])

  const ang = (v: number) => A0 + SWEEP * (Math.max(0, Math.min(v, MAX_ARCO)) / MAX_ARCO)

  // zonas del aro (fracciones del arco visible)
  const zA = Math.min(estado.zonaAmarillaKm, MAX_ARCO)
  const zR = Math.min(Math.max(estado.zonaRojaKm, zA + 1), MAX_ARCO)
  const fA = zA / MAX_ARCO
  const fR = zR / MAX_ARCO

  const celebrando = celebradoRef.current && performance.now() < celebracionHasta.current

  return (
    <>
      <div
        className={`relative overflow-hidden rounded-3xl border p-5 transition-colors duration-500 ${
          exceso
            ? 'border-red-500/60 bg-gradient-to-b from-red-950/40 to-neutral-950'
            : 'border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950'
        }`}
      >
        {/* brillo de fondo que sigue la zona */}
        <div
          className="pointer-events-none absolute -top-24 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full blur-3xl transition-colors duration-500"
          style={{
            backgroundColor:
              zona === 'roja' ? 'rgba(248,113,113,0.14)' : zona === 'amarilla' ? 'rgba(251,191,36,0.12)' : 'rgba(34,211,238,0.10)',
          }}
        />

        {/* botón pantalla completa */}
        <button
          onClick={(e) => {
            e.stopPropagation()
            vibrar('ligera')
            setGigante(true)
          }}
          aria-label="Velocidad gigante a pantalla completa"
          className="absolute right-3 top-3 z-10 rounded-xl p-2 text-neutral-500 transition-colors hover:bg-neutral-800 hover:text-acento"
        >
          <Maximize2 className="h-4 w-4" />
        </button>

        {/* el tablero: tocarlo también abre pantalla completa */}
        <div
          className="relative mx-auto flex w-full max-w-[300px] cursor-pointer flex-col items-center"
          onClick={() => {
            vibrar('ligera')
            setGigante(true)
          }}
        >
          <svg viewBox="0 0 240 240" className="h-[260px] w-[260px]">
            {/* ── zonas pintadas (redline) + arco activo ── */}
            <g transform={`rotate(-135 ${C} ${C})`}>
              <circle
                cx={C} cy={C} r={R} fill="none" strokeWidth={TRAZO}
                stroke={acento} opacity={0.16} strokeLinecap="round"
                strokeDasharray={`0 ${CIRC * fA} ${CIRC * fA} ${CIRC}`}
              />
              <circle
                cx={C} cy={C} r={R} fill="none" strokeWidth={TRAZO}
                stroke={AMARILLO} opacity={0.26} strokeLinecap="round"
                strokeDasharray={`0 ${CIRC * fA} ${CIRC * (fR - fA)} ${CIRC}`}
              />
              <circle
                cx={C} cy={C} r={R} fill="none" strokeWidth={TRAZO}
                stroke={ROJO} opacity={0.30} strokeLinecap="round"
                strokeDasharray={`0 ${CIRC * fR} ${CIRC * (0.75 - fR)} ${CIRC}`}
              />
              {/* arco activo (llena hasta la velocidad) */}
              <circle
                cx={C} cy={C} r={R} fill="none" strokeWidth={TRAZO} strokeLinecap="round"
                stroke={colorVel}
                strokeDasharray={`0 0 ${CIRC * fraccion} ${CIRC}`}
              />
            </g>

            {/* ── marcas cada 10 (mayores cada 20) ── */}
            {Array.from({ length: 13 }, (_, i) => i * 10).map((v) => {
              const g = ang(v)
              const mayor = v % 20 === 0
              const [x1, y1] = pol(R - 9, g)
              const [x2, y2] = pol(R + (mayor ? 11 : 6), g)
              const col = v >= zR ? ROJO : v >= zA ? AMARILLO : '#e5e7eb'
              return (
                <line
                  key={v} x1={x1} y1={y1} x2={x2} y2={y2}
                  stroke={col} strokeWidth={mayor ? 2.6 : 1.2}
                  opacity={mayor ? 0.85 : 0.45} strokeLinecap="round"
                />
              )
            })}

            {/* ── números cada 20 ── */}
            {[0, 20, 40, 60, 80, 100, 120].map((v) => {
              const g = ang(v)
              const [x, y] = pol(R + 22, g)
              const col = v >= zR ? ROJO : v >= zA ? AMARILLO : '#8b98ab'
              return (
                <text key={v} x={x} y={y + 3.5} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={col}>
                  {v}
                </text>
              )
            })}

            {/* ── marcador de PUNTA del día (rayita punteada) ── */}
            {estado.velMaxHoy > 2 && (() => {
              const g = ang(estado.velMaxHoy)
              const [x1, y1] = pol(R - 15, g)
              const [x2, y2] = pol(R + 15, g)
              return (
                <line
                  x1={x1} y1={y1} x2={x2} y2={y2}
                  stroke="#ffffff" strokeWidth="2.2" opacity="0.55" strokeLinecap="round" strokeDasharray="3 4"
                />
              )
            })()}

            {/* ── AGUJA CÓNICA con física (se actualiza en el rAF) ── */}
            <g ref={agujaRef} transform={`rotate(${A0} ${C} ${C})`}>
              <polygon
                points={`${C - 13},${C} ${C + R - 20},${C - 2.6} ${C + R - 20},${C + 2.6}`}
                fill={colorVel}
                opacity={estado.corriendo ? 1 : 0.4}
              />
              <circle cx={C - 17} cy={C} r="5.5" fill={colorVel} opacity="0.45" />
            </g>
            <circle cx={C} cy={C} r="8" fill="#0c0f11" stroke={colorVel} strokeWidth="3" />
          </svg>

          {/* ── número LCD de 7 segmentos + km/h ── */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pt-2">
            <SieteSegmentos valor={Math.round(estado.velKmh)} color={colorVel} alto={80} />
            <p className="mt-1.5 text-[10px] font-bold uppercase tracking-[0.25em] text-neutral-400">km/h</p>
            {exceso && (
              <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-red-400 animate-pulse">
                ⚠ exceso · límite {estado.limiteExcesoKmh}
              </p>
            )}
            {celebrando && (
              <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-acento animate-pulse">
                ¡récord! {Math.round(estado.recordVel)} km/h
              </p>
            )}
          </div>
        </div>

        {/* estado del servicio — línea discreta abajo */}
        <div className="mt-3 flex items-center justify-center gap-4 text-[11px] font-medium">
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
            <span className="flex items-center gap-1 text-neutral-500">
              <Battery className="h-3 w-3" /> detenido — tocá Iniciar
            </span>
          )}
        </div>
      </div>

      {/* ═══ MODO PANTALLA COMPLETA — velocidad GIGANTE ═══ */}
      {gigante && (
        <div
          className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-black px-4"
          onClick={() => setGigante(false)}
          role="button"
          aria-label="Tocá para salir de pantalla completa"
        >
          <div className="animate-[aparecer_.2s_ease-out]">
            <SieteSegmentos valor={Math.round(estado.velKmh)} color={colorVel} alto={150} />
          </div>
          <p className="mt-2 text-sm font-bold uppercase tracking-[0.3em] text-neutral-500">km/h</p>
          {exceso && (
            <p className="mt-2 text-sm font-bold uppercase tracking-wider text-red-500 animate-pulse">
              ⚠ exceso · límite {estado.limiteExcesoKmh}
            </p>
          )}
          <div className="mt-10 flex items-center justify-center gap-8 text-center">
            <span>
              <p className="numeros-tab text-lg font-bold text-white">{formatear(estado.hoyKm)}</p>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">km hoy</p>
            </span>
            <span>
              <p className="numeros-tab text-lg font-bold text-white">{Math.round(estado.velMaxHoy)}</p>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">punta</p>
            </span>
            <span>
              <p className="numeros-tab text-lg font-bold text-white">{formatear(estado.totalKm)}</p>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">km total</p>
            </span>
          </div>
          <p className="absolute bottom-8 text-[11px] text-neutral-600">tocá la pantalla para volver</p>
        </div>
      )}
    </>
  )
}

function formatear(km: number): string {
  return km >= 100 ? km.toFixed(0).replace(',', '.') : km.toFixed(1)
}
