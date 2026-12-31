import { useEffect, useState } from 'react'
import { TemaProvider } from '@/core/theme/TemaProvider'
import { ToastProvider } from '@/components/ui/Toast'
import { Actualizador } from '@/components/actualizacion/Actualizador'
import { Header } from '@/components/layout/Header'
import { BottomNav } from '@/components/layout/BottomNav'
import { PanelView } from '@/views/PanelView'
import { MantenimientoView } from '@/views/MantenimientoView'
import { AjustesView } from '@/views/AjustesView'
import { arranqueNativo } from '@/core/natives/plataforma'
import { leer } from '@/core/storage/almacenamiento'
import type { Ajustes, PestannaId } from '@/types'
import { AJUSTES_POR_DEFECTO } from '@/types'

// ═══════════════════════════════════════════════════════════
// 🏍️ SPEEDTRACK — orquestador (patrón TrackStack):
// providers → pestañas + toasts + arranque nativo + aviso de
// actualización (como RiderTrack v2 / PowerTrack).
// El motor (GPS + burbuja) vive en Java nativo.
// ═══════════════════════════════════════════════════════════

export default function App() {
  return (
    <TemaProvider>
      <ToastProvider>
        <Contenido />
      </ToastProvider>
    </TemaProvider>
  )
}

function Contenido() {
  const [pestanna, setPestanna] = useState<PestannaId>('panel')

  useEffect(() => {
    arranqueNativo()
    // acento personalizado (se cambia en Ajustes) — se aplica a
    // toda la app por la CSS var que usan todos los componentes
    const acento = leer<Ajustes>('ajustes', AJUSTES_POR_DEFECTO).acento
    if (acento) document.documentElement.style.setProperty('--ts-acento', acento)
  }, [])

  return (
    <div className="flex min-h-screen flex-col bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
      <Actualizador />
      <Header />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-28 pt-5">
        {pestanna === 'panel' && <PanelView irA={setPestanna} />}
        {pestanna === 'mantenimiento' && <MantenimientoView />}
        {pestanna === 'ajustes' && <AjustesView />}
      </main>
      <BottomNav activa={pestanna} alCambiar={setPestanna} />
    </div>
  )
}
