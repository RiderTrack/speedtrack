// ═══════════════════════════════════════════════════════════
// 📊 BARRA DE DESCARGA — progreso real del APK en vivo
// (bytes / total). Total 0 → indeterminada (rayitas).
// ═══════════════════════════════════════════════════════════

interface Props {
  bytes: number
  total: number
}

const aMb = (b: number): string => `${(b / 1048576).toFixed(1)} MB`

export function BarraDescarga({ bytes, total }: Props) {
  const porcentaje = total > 0 ? Math.min(100, Math.round((bytes / total) * 100)) : 0

  return (
    <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-neutral-950">
      {total > 0 ? (
        <div className="mb-2 flex items-center justify-between text-xs font-semibold">
          <span className="text-acento">Bajando el APK…</span>
          <span className="numeros-tab text-neutral-500 dark:text-neutral-400">
            {porcentaje}% · {aMb(bytes)} / {aMb(total)}
          </span>
        </div>
      ) : (
        <p className="mb-2 text-xs font-semibold text-acento">Bajando el APK…</p>
      )}
      <div className="h-2.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
        {total > 0 ? (
          <div className="h-full rounded-full bg-acento transition-[width] duration-300" style={{ width: `${porcentaje}%` }} />
        ) : (
          <div className="h-full w-1/3 animate-pulse rounded-full bg-acento" />
        )}
      </div>
    </div>
  )
}
