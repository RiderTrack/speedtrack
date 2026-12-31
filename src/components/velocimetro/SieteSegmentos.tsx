// ═══════════════════════════════════════════════════════════
// 🔢 SIETE SEGMENTOS — el número de velocidad como un display
// LCD de tablero real: dígitos dibujados en SVG (polígonos),
// con los segmentos "apagados" fantasma detrás (como un LCD
// que muestra los 8 tenuemente). Sin fuentes externas — funciona
// igual en APK sin internet y en web.
// ═══════════════════════════════════════════════════════════

const CELDA_W = 56
const CELDA_H = 96
const T = 10 // grosor del segmento

/** polígono de segmento horizontal centrado en cy, de x0 a x1 */
function hSeg(cy: number, x0: number, x1: number): string {
  const d = T / 2 + 1
  return `${x0 + d},${cy - T / 2} ${x1 - d},${cy - T / 2} ${x1},${cy} ${x1 - d},${cy + T / 2} ${x0 + d},${cy + T / 2} ${x0},${cy}`
}

/** polígono de segmento vertical centrado en cx, de y0 a y1 */
function vSeg(cx: number, y0: number, y1: number): string {
  const d = T / 2 + 1
  return `${cx},${y0} ${cx + T / 2},${y0 + d} ${cx + T / 2},${y1 - d} ${cx},${y1} ${cx - T / 2},${y1 - d} ${cx - T / 2},${y0 + d}`
}

// posiciones de los 7 segmentos dentro de la celda (xL=6, xR=50, yT=5, yB=91, yM=48)
const PUNTOS: Record<string, string> = {
  a: hSeg(5, 7, 49),
  b: vSeg(50, 7, 43),
  c: vSeg(50, 53, 89),
  d: hSeg(91, 7, 49),
  e: vSeg(6, 53, 89),
  f: vSeg(6, 7, 43),
  g: hSeg(48, 7, 49),
}

// qué segmentos enciende cada dígito
const MAPA: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abged',
  '3': 'abgcd',
  '4': 'fgbc',
  '5': 'afgcd',
  '6': 'afgedc',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
}

interface Props {
  valor: number | string
  color: string
  alto?: number
  className?: string
}

export function SieteSegmentos({ valor, color, alto = 96, className }: Props) {
  const texto = String(valor).replace(/\D/g, '') || '0'
  const n = texto.length
  return (
    <svg
      viewBox={`0 0 ${n * CELDA_W} ${CELDA_H}`}
      height={alto}
      className={className}
      style={{ filter: `drop-shadow(0 0 5px ${color}88)`, display: 'block' }}
      aria-label={`${texto} kilómetros por hora`}
      role="img"
    >
      {texto.split('').map((ch, i) => {
        const activos = MAPA[ch] ?? ''
        return (
          <g key={i} transform={`translate(${i * CELDA_W}) skewX(-4)`}>
            {(['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const).map((s) => (
              <polygon
                key={s}
                points={PUNTOS[s]}
                fill={color}
                opacity={activos.includes(s) ? 1 : 0.07}
              />
            ))}
          </g>
        )
      })}
    </svg>
  )
}
