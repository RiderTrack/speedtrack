import { useEffect, useState } from 'react'
import { ArrowDownToLine, Sparkles } from 'lucide-react'
import { APP_BUILD, APP_VERSION } from '@/version'
import { buscarActualizacion, type InfoRelease } from '@/services/actualizador'
import { Modal } from '@/components/ui/Modal'
import { Boton } from '@/components/ui/Boton'
import { useInstalar } from '@/components/actualizacion/useInstalar'
import { BarraDescarga } from '@/components/actualizacion/BarraDescarga'

// ═══════════════════════════════════════════════════════════
// ⚡ ACTUALIZADOR IN-APP — se monta una sola vez en App.tsx
// (patrón PowerTrack / RiderTrack v2).
//
// Al abrir la app pregunta (silencioso) a GitHub Releases cuál
// es el último build; si es más nuevo que el instalado, salta
// SOLA la pantallita al centro «¡Hay una nueva versión!».
//
// «Descargar e instalar» hace TODO dentro de la app — descarga
// con barra de progreso real y dispara el instalador de
// Android directo (sin navegador). «Ahora no» guarda el build
// rechazado → no vuelve a molestar para ese mismo build (y
// queda el cartelito verde arriba como recordatorio).
// ═══════════════════════════════════════════════════════════

const CLAVE_IGNORADO = 'speedtrack_update_ignorado'

export function Actualizador() {
  const [info, setInfo] = useState<InfoRelease | null>(null)
  const [abierto, setAbierto] = useState(false)
  const { fase, bytes, total, instalar } = useInstalar()

  // chequeo silencioso al montar (una sola vez por apertura)
  useEffect(() => {
    let vivo = true
    void buscarActualizacion(APP_BUILD).then((r) => {
      if (!vivo || r.estado !== 'disponible') return
      setInfo(r.actual)
      const ignorado = Number(localStorage.getItem(CLAVE_IGNORADO) ?? 0)
      if (ignorado !== r.actual.build) {
        // pequeño delay: deja que la app pinte primero
        window.setTimeout(() => setAbierto(true), 900)
      }
    })
    return () => {
      vivo = false
    }
  }, [])

  // «Buscar ahora» desde Ajustes → abre esta pantallita con la
  // info ya encontrada (mismo evento que usa AjustesView).
  useEffect(() => {
    const abrir = (ev: Event) => {
      const detalle = (ev as CustomEvent<InfoRelease | undefined>).detail
      if (detalle) {
        setInfo(detalle)
        setAbierto(true)
      }
    }
    window.addEventListener('st-abrir-actualizacion', abrir)
    return () => window.removeEventListener('st-abrir-actualizacion', abrir)
  }, [])

  function descartar() {
    if (!info) return
    try {
      localStorage.setItem(CLAVE_IGNORADO, String(info.build))
    } catch {
      /* sin espacio — no importa, solo volverá a avisar */
    }
    setAbierto(false)
  }

  async function iniciar() {
    const como = await instalar()
    if (como === 'navegador') {
      // degradó al navegador (web o plan B) — no rompe nada
      setAbierto(false)
    }
  }

  // ── cartelito recordatorio (arriba de todo, discreto) ──
  const recordatorio = info && !abierto
  const enCurso = fase === 'bajando' || fase === 'instalando'

  return (
    <>
      {recordatorio && (
        <button
          onClick={() => setAbierto(true)}
          className="fixed inset-x-0 top-16 z-40 mx-auto flex w-fit max-w-[90%] items-center gap-2 rounded-full border border-acento/40 bg-acento/10 px-4 py-1.5 text-xs font-semibold text-acento backdrop-blur animate-[aparecer_.25s_ease-out]"
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Nueva versión disponible — tocá acá</span>
          <ArrowDownToLine className="h-3.5 w-3.5 shrink-0" />
        </button>
      )}

      <Modal abierto={abierto} onCerrar={() => { if (!enCurso) setAbierto(false) }} titulo="⚡ Nueva actualización disponible">
        <div className="space-y-4">
          <div>
            <p className="text-sm font-bold text-neutral-900 dark:text-white">{info?.titulo}</p>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Tenés instalada la v{APP_VERSION} (build {APP_BUILD}) — esta es la build {info?.build}. Se instala
              encima sin perder tus kilómetros ni ajustes.
            </p>
            {info?.notas && (
              <p className="mt-2 rounded-xl bg-neutral-100 p-3 text-xs leading-relaxed text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                {info.notas}
              </p>
            )}
          </div>

          {fase === 'bajando' ? (
            <BarraDescarga bytes={bytes} total={total} />
          ) : fase === 'instalando' ? (
            <p className="rounded-2xl border border-acento/40 bg-acento/10 p-4 text-center text-sm font-semibold text-acento">
              Abriendo el instalador… elegí «Instalar» en la pantallita de Android
            </p>
          ) : fase === 'fallo' ? (
            <p className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-600 dark:text-red-400">
              La descarga falló — reintentá, o descargala por el navegador.
            </p>
          ) : null}

          <div className="flex gap-2">
            {fase === '' || fase === 'fallo' ? (
              <Boton variante="primario" tamano="md" className="flex-1" icono={<ArrowDownToLine className="h-4 w-4" />} onClick={() => void iniciar()}>
                {fase === 'fallo' ? 'Reintentar' : 'Descargar e instalar'}
              </Boton>
            ) : null}
            {fase === '' && (
              <Boton variante="secundario" tamano="md" className="flex-1" onClick={descartar}>
                Ahora no
              </Boton>
            )}
          </div>
          {fase !== '' && fase !== 'fallo' && (
            <p className="text-center text-[11px] text-neutral-400">
              Podés cerrar esto — la descarga sigue en segundo plano
            </p>
          )}
        </div>
      </Modal>
    </>
  )
}
