package com.ridertrack.speedtrack;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

// ═══════════════════════════════════════════════════════════
// 🔄 ARRANQUEReceiver — si el velocímetro estaba corriendo
// cuando apagaste el teléfono, vuelve a encenderse solo al
// reiniciar (patrón del VigilanteService de PowerTrack).
// Si Android 14+ se pone quisquilloso con el FGS de ubicación
// desde BOOT, queda para la próxima vez que abras la app — los
// kilómetros guardados no se pierden nunca.
// ═══════════════════════════════════════════════════════════

public class ArranqueReceiver extends BroadcastReceiver {

  @Override
  public void onReceive(Context ctx, Intent intent) {
    try {
      if (intent == null) return;
      String accion = intent.getAction();
      if (!Intent.ACTION_BOOT_COMPLETED.equals(accion)
          && !"android.intent.action.QUICKBOOT_POWERON".equals(accion)) {
        return;
      }
      // ¿estaba corriendo cuando se apagó?
      boolean activo = ctx.getSharedPreferences("velocimetro", Context.MODE_PRIVATE)
          .getBoolean("activo", false);
      if (!activo) return;
      VelocimetroService.arrancar(ctx);
    } catch (Throwable ignored) {
      // arranque pos-boot restringido — los datos ya están guardados
    }
  }
}
