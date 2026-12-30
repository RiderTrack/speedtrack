import type { DiaHistorial } from '@/types'

// ═══════════════════════════════════════════════════════════
// 📊 GRÁFICO SEMANAL — barras de km por día de los últimos
// 7 días (SVG puro, sin librerías, liviano para la WebView).
// El día de HOY es la barra acento, en vivo.
// ═══════════════════════════════════════════════════════════

interface Props {
  dias: DiaHistorial[]
}

const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']

function fechaDesdeSello(d: number): Date {
  return new Date(Math.floor(d / 10000), Math.floor((d / 100) % 100) - 1, d % 100)
}

export function GraficoSemanal({ dias }: Props) {
  // últimos 7 días contando hoy, rellenando huecos con 0
  const hoy = new Date()
  const diasSemana: Array<{ sello: number; km: number; etiqueta: string; esHoy: boolean }> = []
  const mapa = new Map(dias.map((x) => [x.d, x.km]))
  for (let i = 6; i >= 0; i--) {
    const f = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - i)
    const sello = f.getFullYear() * 10000 + (f.getMonth() + 1) * 100 + f.getDate()
    diasSemana.push({
      sello,
      km: mapa.get(sello) ?? 0,
      etiqueta: DIAS[f.getDay()],
      esHoy: i === 0,
    })
  }

  const max = Math.max(1, ...diasSemana.map((x) => x.km))

  return (
    <div>
      <div className="flex h-28 items-end gap-1.5">
        {diasSemana.map(({ sello, km, etiqueta, esHoy }) => (
          <div key={sello} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="numeros-tab text-[9px] font-semibold text-neutral-400">
              {km >= 100 ? Math.round(km) : km > 0 ? km.toFixed(1) : ''}
            </span>
            <div
              title={`${etiqueta}: ${km.toFixed(1)} km`}
              className={`w-full rounded-t-md transition-[height] duration-500 ${
                esHoy ? 'bg-acento' : 'bg-acento/25'
              }`}
              style={{ height: `${Math.max(km > 0 ? 6 : 2, (km / max) * 100)}%` }}
            />
            <span className={`text-[9px] font-medium ${esHoy ? 'text-acento' : 'text-neutral-500'}`}>
              {esHoy ? 'hoy' : etiqueta}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
