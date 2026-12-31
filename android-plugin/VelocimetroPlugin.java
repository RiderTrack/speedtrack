package com.ridertrack.speedtrack;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONObject;

// ═══════════════════════════════════════════════════════════
// ⚡ PLUGIN "VelocimetroTrack" — puente JS ⇄ VelocimetroService.
//
// Es el mismo mecanismo de los plugins propios de la familia
// (el «PantallaVigilante» de PowerTrack, registrado acá por
// el CI): la WebView pregunta y manda, el servicio hace todo
// el trabajo pesado (GPS + burbuja + persistencia).
//
// Expone:
//   permisoUbicacion / pedirUbicacion  → GPS
//   permisoEncima / abrirAjustesEncima → «Mostrar sobre otras apps»
//   iniciar / detener                  → enciende/apaga todo
//   estado                             → velocidad + km + aceite
//   ajustarMantenimiento / reiniciarMantenimiento → aceite
// ═══════════════════════════════════════════════════════════

@CapacitorPlugin(
    name = "VelocimetroTrack",
    permissions = {
      @Permission(
          alias = "ubicacion",
          strings = {
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION
          })
    })
public class VelocimetroPlugin extends Plugin {

  // ── permisos de ubicación ──

  @PluginMethod
  public void permisoUbicacion(PluginCall call) {
    JSObject r = new JSObject();
    r.put("concedido", tieneUbicacion());
    call.resolve(r);
  }

  @PluginMethod
  public void pedirUbicacion(PluginCall call) {
    if (tieneUbicacion()) {
      JSObject r = new JSObject();
      r.put("concedido", true);
      call.resolve(r);
      return;
    }
    requestPermissionForAlias("ubicacion", call, "alTenerUbicacion");
  }

  @PermissionCallback
  private void alTenerUbicacion(PluginCall call) {
    JSObject r = new JSObject();
    r.put("concedido", tieneUbicacion());
    call.resolve(r);
  }

  private boolean tieneUbicacion() {
    try {
      Context ctx = getContext();
      int fino = ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION);
      int grueso = ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION);
      return fino == PackageManager.PERMISSION_GRANTED || grueso == PackageManager.PERMISSION_GRANTED;
    } catch (Throwable t) {
      return false;
    }
  }

  // ── permiso «Mostrar sobre otras apps» (la burbujita) ──

  @PluginMethod
  public void permisoEncima(PluginCall call) {
    boolean ok = false;
    try {
      ok = Settings.canDrawOverlays(getContext());
    } catch (Throwable ignored) { }
    JSObject r = new JSObject();
    r.put("concedido", ok);
    call.resolve(r);
  }

  @PluginMethod
  public void abrirAjustesEncima(PluginCall call) {
    try {
      Uri uri = Uri.fromParts("package", getContext().getPackageName(), null);
      Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, uri);
      i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      getContext().startActivity(i);
      call.resolve();
    } catch (Throwable t) {
      // plan B: el listado general de apps con el permiso
      try {
        Intent i2 = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION);
        i2.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i2);
        call.resolve();
      } catch (Throwable t2) {
        call.reject("no-pude-abrir-los-ajustes-de-la-burbuja");
      }
    }
  }

  // ── encender / apagar ──

  @PluginMethod
  public void iniciar(PluginCall call) {
    try {
      if (!tieneUbicacion()) {
        call.reject("faltan-permisos-de-ubicacion");
        return;
      }
      Double intervalo = call.getDouble("intervaloAceiteKm");
      if (intervalo != null && intervalo > 0) {
        VelocimetroService.ajustarMantenimiento(getContext(), intervalo);
      }
      aplicarVisual(call);
      VelocimetroService.arrancar(getContext());
      call.resolve();
    } catch (Throwable t) {
      call.reject("no-pudo-encender-el-velocimetro");
    }
  }

  @PluginMethod
  public void detener(PluginCall call) {
    try {
      VelocimetroService.parar(getContext());
      call.resolve();
    } catch (Throwable t) {
      call.reject("no-pudo-apagar-el-velocimetro");
    }
  }

  // ── estado en vivo ──

  @PluginMethod
  public void estado(PluginCall call) {
    try {
      JSObject r = JSObject.fromJSONObject(new JSONObject(VelocimetroService.estadoJSON(getContext())));
      call.resolve(r);
    } catch (Throwable t) {
      JSObject r = new JSObject();
      r.put("corriendo", false);
      r.put("velKmh", 0);
      call.resolve(r);
    }
  }

  // ── historial (gráfico semanal + cambios de aceite) ──

  @PluginMethod
  public void historial(PluginCall call) {
    try {
      JSObject r = JSObject.fromJSONObject(new JSONObject(VelocimetroService.historialJSON(getContext())));
      call.resolve(r);
    } catch (Throwable t) {
      call.reject("no-pudo-leer-el-historial");
    }
  }

  // ── zonas de color + límite de exceso ──

  @PluginMethod
  public void ajustarVisual(PluginCall call) {
    try {
      aplicarVisual(call);
      call.resolve();
    } catch (Throwable t) {
      call.reject("no-pudo-ajustar-las-zonas");
    }
  }

  /** Aplica (si vienen en el call) las zonas, el límite y el acento. */
  private void aplicarVisual(PluginCall call) {
    try {
      Double zA = call.getDouble("zonaAmarillaKm");
      Double zR = call.getDouble("zonaRojaKm");
      Double lim = call.getDouble("limiteExcesoKmh");
      Boolean excesoOn = call.getBoolean("excesoActivo");
      String acento = call.getString("acento");
      double amarilla = zA != null && zA > 0 ? zA : 0.0;
      double roja = zR != null && zR > 0 ? zR : 0.0;
      double limite = lim != null && lim > 0 ? lim : 0.0;
      boolean on = excesoOn != null ? excesoOn : true;
      int acentoColor = 0;
      if (acento != null && acento.startsWith("#") && (acento.length() == 7 || acento.length() == 9)) {
        try { acentoColor = android.graphics.Color.parseColor(acento); } catch (Throwable ignored) { }
      }
      if (amarilla > 0 || roja > 0 || limite > 0 || excesoOn != null || acentoColor != 0) {
        // valores ya guardados para los que no vengan en este call
        android.content.SharedPreferences p = getContext().getSharedPreferences("velocimetro", android.content.Context.MODE_PRIVATE);
        if (amarilla <= 0) amarilla = p.getFloat("zona_amarilla", 40f);
        if (roja <= 0) roja = p.getFloat("zona_roja", 70f);
        if (limite <= 0) limite = p.getFloat("limite_exceso", 80f);
        if (acentoColor == 0) acentoColor = p.getInt("acento", android.graphics.Color.rgb(34, 211, 238));
        VelocimetroService.ajustarVisual(getContext(), amarilla, roja, limite, on, acentoColor);
      }
    } catch (Throwable ignored) {
      // sin zonas en el call — el servicio usa las guardadas
    }
  }

  // ── mantenimiento (aceite) ──

  @PluginMethod
  public void ajustarMantenimiento(PluginCall call) {
    try {
      Double km = call.getDouble("intervaloKm");
      if (km == null || km <= 0) {
        call.reject("intervaloKm-tiene-que-ser-positivo");
        return;
      }
      VelocimetroService.ajustarMantenimiento(getContext(), km);
      call.resolve();
    } catch (Throwable t) {
      call.reject("no-pudo-ajustar-el-mantenimiento");
    }
  }

  @PluginMethod
  public void reiniciarMantenimiento(PluginCall call) {
    try {
      VelocimetroService.reiniciarMantenimiento(getContext());
      call.resolve();
    } catch (Throwable t) {
      call.reject("no-pudo-reiniciar-el-mantenimiento");
    }
  }
}
