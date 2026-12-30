package com.ridertrack.speedtrack;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;
import org.json.JSONArray;
import org.json.JSONObject;

// ═══════════════════════════════════════════════════════════
// 🏍️ VELOCÍMETRO FLOTANTE PARA MOTO — el corazón de SpeedTrack.
//
// Servicio en PRIMER PLANO con GPS nativo (LocationManager):
// sigue midiendo con la pantalla apagada o dentro de otra app.
// Encima dibuja una BURBUJA FLOTANTE (TYPE_APPLICATION_OVERLAY,
// igual que las burbujitas de WinTrack y PowerTrack) con:
//
//   • la velocidad GRANDE al centro (km/h) — con COLOR POR
//     ZONAS: cian tranqui → amarillo → rojo, configurable
//   • km del día (se reinicia solo a medianoche) y km totales
//   • el recordatorio de aceite con semáforo verde/amarillo/rojo
//   • hora y fecha, chiquitas, para que no estorben
//
// ⚠️ AVISO DE EXCESO: al pasar el límite configurado la burbuja
// PARPADEA en rojo y el teléfono VIBRA una vez — te avisa sin
// mirar la pantalla (vas en moto, no hay tiempo de leer).
//
// La burbuja se ARRASTRA con el dedo y al TOCARLA se expande o
// se achica — cero botones de más.
//
// Matemática portada de RiderTrack v2 (Fase 3.36): doppler del
// chip → Pitágoras entre fixes + Δt del timestamp del fix,
// suavizado EMA; saltos de teletransporte y ruido parado no
// cuentan kilómetros. También lleva las ESTADÍSTICAS (punta
// máxima del día, promedio en movimiento, tiempo en marcha,
// récord histórico) y el HISTORIAL (km por día para el gráfico
// semanal y registro de cada cambio de aceite).
//
// TODO se persiste en SharedPreferences (nada de nube): los
// datos sobreviven cierres, matadas de proceso y reinicios.
// ═══════════════════════════════════════════════════════════

public class VelocimetroService extends Service {

  private static final String CANAL = "velocimetro";
  private static final int ID_NOTIF = 0x56; // 86 — «V»

  // ── constantes afinadas para moto en ciudad (ridertrack v2) ──
  private static final double DT_MIN_S      = 0.4;   // s — ráfaga/cache repetido
  private static final double DT_MAX_S      = 30.0;  // s — GPS dormido
  private static final double DIST_QUIETO_M = 2.0;   // m — ruido parado
  private static final double DIST_SALTO_M  = 400.0; // m — teletransporte
  private static final float  ACCURACY_MAX_M = 60f;  // m — precisión del fix
  private static final double EMA_DOPPLER   = 0.5;
  private static final double EMA_HAVERSINE = 0.35;
  private static final double EMA_PARADO    = 0.4;

  // ── colores de zona (los mismos del panel web) ──
  private static final int COLOR_NORMAL  = Color.rgb(34, 211, 238);  // cian — acento familia
  private static final int COLOR_AMARILLO = Color.rgb(251, 191, 36);
  private static final int COLOR_ROJO    = Color.rgb(248, 113, 113);

  // ── estado vivo ──
  private LocationManager locMgr = null;
  private boolean gpsActivo = false;
  private Location fixPrevio = null;
  private double velKmh = 0.0;                      // suavizada (EMA)
  private double totalM = 0.0;                      // km totales (en metros)
  private double dayM = 0.0;                        // km del día (en metros)
  private double aceiteM = 0.0;                     // m desde el último cambio
  private double intervaloAceiteM = 2000.0 * 1000.0;// default: 2000 km
  private int dayStamp = 0;                         // yyyyMMdd del día actual
  private long ultimoFixRT = 0L;                    // elapsedRealtime del último fix
  private long ultimaPersistencia = 0L;
  private boolean sucio = false;

  // ── zonas de color + aviso de exceso ──
  private double zonaAmarillaKmh = 40.0;
  private double zonaRojaKmh = 70.0;
  private double limiteExcesoKmh = 80.0;
  private boolean excesoActivo = true;
  private boolean excesoNotificado = false;  // dispara UNA vibración por cruce
  private boolean parpadeoOn = false;

  // ── estadísticas ──
  private double maxVelHoy = 0.0;
  private double recordVel = 0.0;
  private double sumaVelDt = 0.0;    // Σ vel·Δt — para el promedio
  private double tiempoMovidoMs = 0.0;

  // ── burbuja ──
  private View burbuja = null;
  private boolean expandida = true;
  private int burbujaX = -1, burbujaY = -1;
  private TextView tvVel = null, tvHoy = null, tvTotal = null,
      tvAceite = null, tvHora = null, tvFecha = null;
  private View barra = null;

  private static volatile VelocimetroService instancia = null;

  private final Handler hilo = new Handler(Looper.getMainLooper());
  private final java.text.SimpleDateFormat fmtHora =
      new java.text.SimpleDateFormat("HH:mm", java.util.Locale.getDefault());
  private final java.text.SimpleDateFormat fmtFecha =
      new java.text.SimpleDateFormat("EEE d MMM", java.util.Locale.getDefault());

  // latido de 1 s: medianoche, decaimiento de la velocidad, reloj,
  // parpadeo de exceso y persistencia
  private final Runnable latido = new Runnable() {
    @Override public void run() {
      try {
        chequearMedianoche();
        if (ultimoFixRT > 0L && SystemClock.elapsedRealtime() - ultimoFixRT > 4000L && velKmh > 0.3) {
          velKmh = velKmh * 0.72; // sin fixes hace rato → la velocidad muere suave
          pintarVelocidad();
        }
        // ⚠️ exceso: la burbuja PARPADEA en rojo (cambia cada latido)
        boolean enExceso = excesoActivo && velKmh >= limiteExcesoKmh;
        if (enExceso) {
          parpadeoOn = !parpadeoOn;
          pintarVelocidad();
        } else if (parpadeoOn) {
          parpadeoOn = false;
          pintarVelocidad();
        }
        pintarHoraFecha();
        persistir(false);
      } finally {
        hilo.postDelayed(latido, 1000L);
      }
    }
  };

  // ═════════════════════════════════════════════════════════
  // CICLO DE VIDA
  // ═════════════════════════════════════════════════════════

  @Override
  public void onCreate() {
    super.onCreate();
    crearCanal();
    cargar();
    instancia = this;
  }

  @Override
  public int onStartCommand(Intent intent, int flags, int startId) {
    // primero lo primero: foreground YA (Android castiga si tardás)
    startForeground(ID_NOTIF, notificacion());

    if (intent != null && "DETENER".equals(intent.getAction())) {
      stopSelf();
      return START_NOT_STICKY;
    }

    if (!gpsActivo) arrancarGPS();
    mostrarBurbuja();
    hilo.removeCallbacks(latido);
    hilo.postDelayed(latido, 1000L);
    guardarActivo(true);
    return START_STICKY;
  }

  private void arrancarGPS() {
    if (locMgr == null) locMgr = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
    if (locMgr == null) return;
    try {
      locMgr.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 0f, oyente, Looper.getMainLooper());
      gpsActivo = true;
    } catch (SecurityException se) {
      stopSelf(); // sin permiso de ubicación — el plugin no debió dejarnos llegar acá
    } catch (Throwable t) {
      try { // GPS provider ausente (emulador) → probamos passive
        locMgr.requestLocationUpdates(LocationManager.PASSIVE_PROVIDER, 1000L, 0f, oyente, Looper.getMainLooper());
        gpsActivo = true;
      } catch (Throwable ignored) { }
    }
  }

  @Override
  public void onDestroy() {
    hilo.removeCallbacks(latido);
    if (locMgr != null) {
      try { locMgr.removeUpdates(oyente); } catch (Throwable ignored) { }
      locMgr = null;
      gpsActivo = false;
    }
    ocultarBurbuja();
    persistir(true);
    guardarActivo(false);
    instancia = null;
    super.onDestroy();
  }

  @Override
  public IBinder onBind(Intent intent) { return null; }

  /** ¿Corre el servicio ahora? (lo pregunta el plugin) */
  public static boolean corriendo() { return instancia != null; }

  // ═════════════════════════════════════════════════════════
  // GPS — la matemática de RiderTrack v2, en Java
  // ═════════════════════════════════════════════════════════

  private final LocationListener oyente = new LocationListener() {
    @Override public void onLocationChanged(Location loc) {
      try { procesarFix(loc); } catch (Throwable ignored) { }
    }
    @Override public void onStatusChanged(String p, int s, Bundle e) { }
    @Override public void onProviderEnabled(String p) { }
    @Override public void onProviderDisabled(String p) { }
  };

  private void procesarFix(Location loc) {
    ultimoFixRT = SystemClock.elapsedRealtime();
    long t = loc.getTime(); // timestamp DEL FIX, no de recepción
    double dt = fixPrevio != null ? (t - fixPrevio.getTime()) / 1000.0 : 0.0;
    double distM = fixPrevio != null ? metrosEntre(loc, fixPrevio) : 0.0;

    if (fixPrevio == null || dt < DT_MIN_S) {
      // ráfaga / primer fix — nada que calcular, conservo velocidad
    } else if (loc.hasSpeed() && loc.getSpeed() >= 0f) {
      // ⚡ 1) DOPPLER del chip — la medición exacta (m/s → km/h)
      velKmh = ema(velKmh, loc.getSpeed() * 3.6, EMA_DOPPLER);
    } else if (dt > DT_MAX_S) {
      // GPS dormido / hueco — no inventar velocidad
      velKmh = 0.0;
    } else if (distM < DIST_QUIETO_M) {
      // 🅿️ parado (ruido GPS)
      velKmh = ema(velKmh, 0.0, EMA_PARADO);
    } else {
      // 📐 2) Pitágoras entre fixes con Δt del fix
      velKmh = ema(velKmh, (distM / dt) * 3.6, EMA_HAVERSINE);
    }

    // ── ¿el fix es contable para el odómetro y las estadísticas? ──
    boolean contable = fixPrevio != null
        && (!loc.hasAccuracy() || loc.getAccuracy() <= ACCURACY_MAX_M)
        && dt <= DT_MAX_S
        && distM <= DIST_SALTO_M
        && distM >= 1.0;

    if (contable) {
      totalM += distM;
      dayM += distM;
      aceiteM += distM;
      // 📊 estadísticas en vivo
      maxVelHoy = Math.max(maxVelHoy, velKmh);
      recordVel = Math.max(recordVel, velKmh);
      tiempoMovidoMs += dt * 1000.0;
      sumaVelDt += velKmh * dt;
      sucio = true;
    }

    fixPrevio = loc;
    chequearMedianoche();
    chequearExceso();
    pintarTodo();
    persistir(false);
  }

  /** Metros entre dos fixes — Pitágoras CORRECTO (aprox local) */
  private static double metrosEntre(Location a, Location b) {
    double mLat = (a.getLatitude() - b.getLatitude()) * 111320.0;
    double cosLat = Math.cos(((a.getLatitude() + b.getLatitude()) / 2.0) * Math.PI / 180.0);
    double mLng = (a.getLongitude() - b.getLongitude()) * 111320.0 * cosLat;
    return Math.sqrt(mLat * mLat + mLng * mLng);
  }

  private static double ema(double actual, double nuevo, double alfa) {
    return actual + (nuevo - actual) * alfa;
  }

  /** yyyyMMdd local — sello del «día» del odómetro */
  private static int selloDia(java.util.Calendar c) {
    return c.get(java.util.Calendar.YEAR) * 10000
        + (c.get(java.util.Calendar.MONTH) + 1) * 100
        + c.get(java.util.Calendar.DAY_OF_MONTH);
  }

  /** medianoche → los km del día vuelven a cero, el día queda
   *  anotado en el historial y las estadísticas arrancan de 0 */
  private void chequearMedianoche() {
    int hoy = selloDia(java.util.Calendar.getInstance());
    if (dayStamp == 0) { dayStamp = hoy; return; }
    if (hoy != dayStamp) {
      registrarDia(dayStamp, dayM / 1000.0);
      dayM = 0.0;
      dayStamp = hoy;
      maxVelHoy = 0.0;
      sumaVelDt = 0.0;
      tiempoMovidoMs = 0.0;
      sucio = true;
      pintarKilometros();
    }
  }

  // ── ⚠️ aviso de exceso: UNA vibración por cruce (histéresis) ──

  private void chequearExceso() {
    if (!excesoActivo || velKmh < limiteExcesoKmh) {
      // bajó del límite (con margen) → rearma el aviso
      if (velKmh < limiteExcesoKmh - 3.0) excesoNotificado = false;
      return;
    }
    if (!excesoNotificado) {
      excesoNotificado = true;
      vibrar();
    }
  }

  private void vibrar() {
    try {
      Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
      if (v == null) return;
      if (Build.VERSION.SDK_INT >= 26) {
        v.vibrate(VibrationEffect.createOneShot(350L, VibrationEffect.DEFAULT_AMPLITUDE));
      } else {
        v.vibrate(350L);
      }
    } catch (Throwable ignored) { }
  }

  // ═════════════════════════════════════════════════════════
  // BURBUJA FLOTANTE — el velocímetro que ves sobre otras apps
  // ═════════════════════════════════════════════════════════

  private void mostrarBurbuja() {
    if (burbuja != null) return;
    if (Build.VERSION.SDK_INT < 26) return;
    try {
      if (!Settings.canDrawOverlays(this)) return; // sin permiso: sin burbuja (todo lo demás igual)
      final WindowManager wm = (WindowManager) getSystemService(WINDOW_SERVICE);
      if (wm == null) return;
      LinearLayout vista = construirVista();
      final WindowManager.LayoutParams lp = layoutParamsPara(vista);
      montarToque(wm, vista, lp);
      wm.addView(vista, lp);
      burbuja = vista;
      pintarTodo();
    } catch (Throwable ignored) { }
  }

  private void ocultarBurbuja() {
    if (burbuja == null) return;
    try {
      WindowManager wm = (WindowManager) getSystemService(WINDOW_SERVICE);
      if (wm != null) wm.removeView(burbuja);
    } catch (Throwable ignored) { }
    burbuja = null;
    tvVel = null; tvHoy = null; tvTotal = null;
    tvAceite = null; tvHora = null; tvFecha = null;
    barra = null;
  }

  private WindowManager.LayoutParams layoutParamsPara(View vista) {
    final android.util.DisplayMetrics dm = getResources().getDisplayMetrics();
    final float dens = dm.density;
    int ancho = expandida ? Math.round(232f * dens) : Math.round(76f * dens);
    int alto = expandida ? WindowManager.LayoutParams.WRAP_CONTENT : Math.round(76f * dens);
    final WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
        ancho, alto,
        WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
        WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
          | WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
          | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
        PixelFormat.TRANSLUCENT);
    lp.gravity = Gravity.TOP | Gravity.START;
    if (burbujaX < 0 || burbujaY < 0) {
      burbujaX = Math.max(0, dm.widthPixels - ancho - Math.round(12f * dens));
      burbujaY = Math.round(72f * dens);
    }
    lp.x = burbujaX;
    lp.y = burbujaY;
    return lp;
  }

  /** arrastre con el dedo + tap corto → expande o achica */
  private void montarToque(final WindowManager wm, final View vista, final WindowManager.LayoutParams lp) {
    vista.setOnTouchListener(new View.OnTouchListener() {
      private float x0 = 0f, y0 = 0f;
      private int px0 = 0, py0 = 0;
      private boolean movido = false;
      private long t0 = 0L;
      @Override public boolean onTouch(View v, MotionEvent ev) {
        switch (ev.getActionMasked()) {
          case MotionEvent.ACTION_DOWN:
            x0 = ev.getRawX(); y0 = ev.getRawY();
            px0 = lp.x; py0 = lp.y;
            movido = false; t0 = SystemClock.uptimeMillis();
            return true;
          case MotionEvent.ACTION_MOVE:
            float dx = ev.getRawX() - x0;
            float dy = ev.getRawY() - y0;
            if (Math.abs(dx) > 8f || Math.abs(dy) > 8f) movido = true;
            lp.x = px0 + (int) dx;
            lp.y = py0 + (int) dy;
            try { wm.updateViewLayout(vista, lp); } catch (Throwable ignored) { }
            return true;
          case MotionEvent.ACTION_UP:
            burbujaX = lp.x;
            burbujaY = lp.y;
            if (!movido && (SystemClock.uptimeMillis() - t0) < 500L) alternarTamano();
            return true;
          default:
            return false;
        }
      }
    });
  }

  /** tap → se expande/achica (se re-crea la vista conservando posición) */
  private void alternarTamano() {
    expandida = !expandida;
    sucio = true;
    try {
      WindowManager wm = (WindowManager) getSystemService(WINDOW_SERVICE);
      if (wm == null || burbuja == null) return;
      wm.removeView(burbuja);
      tvVel = null; tvHoy = null; tvTotal = null;
      tvAceite = null; tvHora = null; tvFecha = null;
      barra = null;
      LinearLayout vista = construirVista();
      final WindowManager.LayoutParams lp = layoutParamsPara(vista);
      montarToque(wm, vista, lp);
      wm.addView(vista, lp);
      burbuja = vista;
      pintarTodo();
    } catch (Throwable ignored) { }
  }

  // ── construcción de la vista (programática, sin XML) ──

  private LinearLayout construirVista() {
    final float dens = getResources().getDisplayMetrics().density;
    LinearLayout cont = new LinearLayout(this);
    cont.setOrientation(LinearLayout.VERTICAL);
    int pad = expandida ? Math.round(14f * dens) : Math.round(4f * dens);
    cont.setPadding(pad, pad, pad, pad);

    GradientDrawable fondo = new GradientDrawable();
    fondo.setShape(GradientDrawable.RECTANGLE);
    fondo.setCornerRadius(expandida ? 20f * dens : 38f * dens);
    // fondo oscuro SEMITRANSPARENTE: se lee de día y de noche
    fondo.setColor(Color.argb(235, 15, 18, 22));
    fondo.setStroke(Math.round(1f * dens), Color.argb(60, 255, 255, 255));
    cont.setBackground(fondo);

    // ── velocidad, GRANDE, al centro — con color por zona ──
    tvVel = texto(Typeface.DEFAULT_BOLD, expandida ? 52f : 24f, COLOR_NORMAL, Gravity.CENTER);
    LinearLayout.LayoutParams lpVel = new LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
    if (expandida) lpVel.topMargin = Math.round(4f * dens);
    cont.addView(tvVel, lpVel);
    TextView tvU = texto(Typeface.DEFAULT_BOLD, expandida ? 12f : 8f, Color.argb(190, 160, 174, 192), Gravity.CENTER);
    tvU.setText("km/h");
    cont.addView(tvU, new LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

    if (!expandida) {
      // burbuja CHICA: solo la velocidad, que quepa redondita
      cont.setGravity(Gravity.CENTER);
      return cont;
    }

    // ── burbuja GRANDE: km del día | km totales ──
    LinearLayout filaKm = new LinearLayout(this);
    filaKm.setOrientation(LinearLayout.HORIZONTAL);
    filaKm.setGravity(Gravity.CENTER);
    LinearLayout.LayoutParams lpCol = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
    filaKm.addView(columnaKm("HOY"), lpCol);
    filaKm.addView(columnaKm("TOTAL"), lpCol);
    LinearLayout.LayoutParams lpFila = new LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
    lpFila.topMargin = Math.round(10f * dens);
    cont.addView(filaKm, lpFila);

    View linea = new View(this);
    linea.setBackgroundColor(Color.argb(45, 255, 255, 255));
    LinearLayout.LayoutParams lpSep = new LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT, Math.round(1f * dens));
    lpSep.setMargins(0, Math.round(8f * dens), 0, Math.round(8f * dens));
    cont.addView(linea, lpSep);

    // ── aceite con su semáforo ──
    tvAceite = texto(Typeface.DEFAULT_BOLD, 11f, Color.WHITE, Gravity.CENTER);
    cont.addView(tvAceite, new LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
    barra = new View(this);
    GradientDrawable fdb = new GradientDrawable();
    fdb.setCornerRadius(2f * dens);
    fdb.setColor(Color.argb(60, 255, 255, 255));
    barra.setBackground(fdb);
    LinearLayout.LayoutParams lpBarra = new LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT, Math.round(4f * dens));
    lpBarra.topMargin = Math.round(5f * dens);
    cont.addView(barra, lpBarra);

    // ── hora y fecha, chiquitas ──
    tvHora = texto(Typeface.DEFAULT_BOLD, 11f, Color.argb(200, 226, 232, 240), Gravity.CENTER);
    LinearLayout.LayoutParams lpHora = new LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
    lpHora.topMargin = Math.round(8f * dens);
    cont.addView(tvHora, lpHora);
    tvFecha = texto(Typeface.DEFAULT, 9f, Color.argb(150, 148, 163, 184), Gravity.CENTER);
    cont.addView(tvFecha, new LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
    return cont;
  }

  /** columna «valor / etiqueta» para la fila de km */
  private LinearLayout columnaKm(String etiqueta) {
    LinearLayout col = new LinearLayout(this);
    col.setOrientation(LinearLayout.VERTICAL);
    col.setGravity(Gravity.CENTER);
    TextView valor = texto(Typeface.DEFAULT_BOLD, 13f, Color.WHITE, Gravity.CENTER);
    valor.setText("-- km");
    col.addView(valor, new LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
    TextView rotulo = texto(Typeface.DEFAULT, 8f, Color.argb(150, 148, 163, 184), Gravity.CENTER);
    rotulo.setText(etiqueta);
    col.addView(rotulo, new LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
    if ("HOY".equals(etiqueta)) tvHoy = valor; else tvTotal = valor;
    return col;
  }

  private TextView texto(Typeface tf, float sp, int color, int gravedad) {
    TextView tv = new TextView(this);
    tv.setTypeface(tf);
    tv.setTextSize(sp);
    tv.setTextColor(color);
    tv.setGravity(gravedad);
    tv.setIncludeFontPadding(true);
    return tv;
  }

  // ── pintado en vivo ──

  private void pintarTodo() { pintarVelocidad(); pintarKilometros(); pintarAceite(); pintarHoraFecha(); }

  /** 🎨 color de la velocidad por zona (cian → amarillo → rojo),
   *  y PARPADEO rojo/blanco cuando estás en exceso */
  private int colorVelocidad() {
    if (excesoActivo && velKmh >= limiteExcesoKmh) {
      return parpadeoOn ? Color.WHITE : COLOR_ROJO;
    }
    if (velKmh >= zonaRojaKmh) return COLOR_ROJO;
    if (velKmh >= zonaAmarillaKmh) return COLOR_AMARILLO;
    return COLOR_NORMAL;
  }

  private void pintarVelocidad() {
    final TextView v = tvVel;
    if (v == null) return;
    final int vel = (int) Math.round(Math.max(0.0, Math.min(velKmh, 999.0)));
    final int color = colorVelocidad();
    hilo.post(new Runnable() { @Override public void run() {
      v.setText(String.valueOf(vel));
      v.setTextColor(color);
    } });
  }

  private void pintarKilometros() {
    final TextView h = tvHoy, t = tvTotal;
    if (h == null || t == null) return;
    final String sHoy = formatearKm(dayM / 1000.0) + " km";
    final String sTot = formatearKm(totalM / 1000.0) + " km";
    hilo.post(new Runnable() { @Override public void run() { h.setText(sHoy); t.setText(sTot); } });
  }

  private void pintarAceite() {
    final TextView a = tvAceite;
    final View b = barra;
    if (a == null || b == null) return;
    final double desde = aceiteM / 1000.0;
    final double intervalo = intervaloAceiteM / 1000.0;
    final double falta = intervalo - desde;
    final float dens = getResources().getDisplayMetrics().density;
    int color;
    String rotulo;
    if (falta <= 0) {
      color = Color.rgb(248, 113, 113); // 🔴 rojo — vencido
      rotulo = "OIL " + formatearKm(desde) + " · vencido +" + formatearKm(-falta);
    } else if (falta <= intervalo * 0.2) {
      color = Color.rgb(251, 191, 36);  // 🟡 amarillo — se acerca
      rotulo = "OIL " + formatearKm(desde) + " · faltan " + formatearKm(falta);
    } else {
      color = Color.rgb(74, 222, 128);  // 🟢 verde — tranqui
      rotulo = "OIL " + formatearKm(desde) + " · faltan " + formatearKm(falta);
    }
    final String s = rotulo;
    final int c = color;
    hilo.post(new Runnable() {
      @Override public void run() {
        a.setText(s);
        a.setTextColor(c);
        GradientDrawable fdb = new GradientDrawable();
        fdb.setCornerRadius(2f * dens);
        fdb.setColor(c);
        try { b.setBackground(fdb); } catch (Throwable ignored) { }
      }
    });
  }

  private void pintarHoraFecha() {
    final TextView h = tvHora, f = tvFecha;
    if (h == null && f == null) return;
    final long ahora = System.currentTimeMillis();
    final String sH = fmtHora.format(new java.util.Date(ahora));
    final String sF = fmtFecha.format(new java.util.Date(ahora));
    hilo.post(new Runnable() {
      @Override public void run() {
        if (h != null) h.setText(sH);
        if (f != null) f.setText(sF);
      }
    });
  }

  private static String formatearKm(double km) {
    if (km >= 100.0) return String.format(java.util.Locale.getDefault(), "%.0f", km);
    return String.format(java.util.Locale.getDefault(), "%.1f", km);
  }

  // ═════════════════════════════════════════════════════════
  // NOTIFICACIÓN del servicio en primer plano
  // ═════════════════════════════════════════════════════════

  private void crearCanal() {
    if (Build.VERSION.SDK_INT >= 26) {
      try {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm != null) {
          NotificationChannel canal = new NotificationChannel(CANAL, "Velocímetro", NotificationManager.IMPORTANCE_LOW);
          canal.setDescription("El velocímetro sigue midiendo con la pantalla apagada");
          canal.setShowBadge(false);
          nm.createNotificationChannel(canal);
        }
      } catch (Throwable ignored) { }
    }
  }

  @SuppressWarnings("deprecation")
  private Notification notificacion() {
    Notification.Builder nb;
    if (Build.VERSION.SDK_INT >= 26) {
      nb = new Notification.Builder(this, CANAL);
    } else {
      nb = new Notification.Builder(this);
    }
    nb.setContentTitle("SpeedTrack activo")
      .setContentText("Velocímetro midiendo — la burbujita flota sobre tus apps")
      .setSmallIcon(android.R.drawable.ic_menu_compass)
      .setOngoing(true)
      .setOnlyAlertOnce(true);
    Intent abrir = getPackageManager().getLaunchIntentForPackage(getPackageName());
    if (abrir != null) {
      abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      int banderas = Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0;
      nb.setContentIntent(PendingIntent.getActivity(this, 0, abrir, banderas));
    }
    return nb.build();
  }

  // ═════════════════════════════════════════════════════════
  // PERSISTENCIA — SharedPreferences (todo queda en el teléfono)
  // ═════════════════════════════════════════════════════════

  private SharedPreferences prefs() {
    return getSharedPreferences("velocimetro", Context.MODE_PRIVATE);
  }

  /** carga el estado guardado (lo primero que hace onCreate) */
  private void cargar() {
    try {
      SharedPreferences p = prefs();
      totalM = p.getLong("total_cm", 0L) / 100.0;
      dayM = p.getLong("day_cm", 0L) / 100.0;
      aceiteM = p.getLong("aceite_cm", 0L) / 100.0;
      intervaloAceiteM = p.getFloat("intervalo_km", 2000f) * 1000.0;
      if (intervaloAceiteM <= 0) intervaloAceiteM = 2000.0 * 1000.0;
      expandida = p.getBoolean("expandida", true);
      burbujaX = p.getInt("burbuja_x", -1);
      burbujaY = p.getInt("burbuja_y", -1);
      // zonas + exceso
      zonaAmarillaKmh = p.getFloat("zona_amarilla", 40f);
      zonaRojaKmh = p.getFloat("zona_roja", 70f);
      limiteExcesoKmh = p.getFloat("limite_exceso", 80f);
      excesoActivo = p.getBoolean("exceso_on", true);
      // estadísticas
      maxVelHoy = p.getFloat("max_hoy", 0f);
      recordVel = p.getFloat("record_vel", 0f);
      sumaVelDt = p.getFloat("suma_vel_dt", 0f);
      tiempoMovidoMs = p.getLong("tiempo_movido_ms", 0L);
      // día
      dayStamp = p.getInt("day_stamp", 0);
      int hoy = selloDia(java.util.Calendar.getInstance());
      if (dayStamp == 0) dayStamp = hoy;
      if (dayStamp != hoy) {
        // el teléfono estuvo apagado días — el día que quedó se
        // anota en el historial y el nuevo día arranca en cero
        registrarDia(dayStamp, dayM / 1000.0);
        dayM = 0.0;
        dayStamp = hoy;
        maxVelHoy = 0.0;
        sumaVelDt = 0.0;
        tiempoMovidoMs = 0.0;
      }
    } catch (Throwable ignored) { }
  }

  /** persiste (cm exactos en long) — con descarga de escrituras */
  private void persistir(boolean forzar) {
    long ahora = SystemClock.elapsedRealtime();
    if (!forzar) {
      if (!sucio) return;
      if (ahora - ultimaPersistencia < 20000L) return;
    }
    ultimaPersistencia = ahora;
    sucio = false;
    try {
      prefs().edit()
        .putLong("total_cm", Math.round(totalM * 100.0))
        .putLong("day_cm", Math.round(dayM * 100.0))
        .putLong("aceite_cm", Math.round(aceiteM * 100.0))
        .putInt("day_stamp", dayStamp)
        .putInt("burbuja_x", burbujaX)
        .putInt("burbuja_y", burbujaY)
        .putBoolean("expandida", expandida)
        .putFloat("intervalo_km", (float) (intervaloAceiteM / 1000.0))
        .putFloat("zona_amarilla", (float) zonaAmarillaKmh)
        .putFloat("zona_roja", (float) zonaRojaKmh)
        .putFloat("limite_exceso", (float) limiteExcesoKmh)
        .putBoolean("exceso_on", excesoActivo)
        .putFloat("max_hoy", (float) maxVelHoy)
        .putFloat("record_vel", (float) recordVel)
        .putFloat("suma_vel_dt", (float) sumaVelDt)
        .putLong("tiempo_movido_ms", Math.round(tiempoMovidoMs))
        .apply();
    } catch (Throwable ignored) { }
  }

  private void guardarActivo(boolean activo) {
    try { prefs().edit().putBoolean("activo", activo).apply(); } catch (Throwable ignored) { }
  }

  // ═════════════════════════════════════════════════════════
  // HISTORIAL — días para el gráfico semanal + cambios de aceite
  // ═════════════════════════════════════════════════════════

  /** Registra (o reemplaza) el km de un día — sello yyyyMMdd. */
  private static void registrarDiaEn(SharedPreferences p, int d, double km) {
    try {
      JSONArray arr = new JSONArray(p.getString("hist_dias", "[]"));
      JSONArray out = new JSONArray();
      boolean puesto = false;
      for (int i = 0; i < arr.length(); i++) {
        JSONObject o = arr.getJSONObject(i);
        if (o.optInt("d") == d) {
          out.put(new JSONObject().put("d", d).put("km", redondear(km)));
          puesto = true;
        } else {
          out.put(o);
        }
      }
      if (!puesto) out.put(new JSONObject().put("d", d).put("km", redondear(km)));
      while (out.length() > 14) out.remove(0);
      p.edit().putString("hist_dias", out.toString()).apply();
    } catch (Throwable ignored) { }
  }

  private void registrarDia(int d, double km) {
    registrarDiaEn(prefs(), d, km);
  }

  /** Registra un cambio de aceite con el km total de la moto. */
  private static void registrarCambioAceite(Context ctx) {
    try {
      SharedPreferences p = ctx.getSharedPreferences("velocimetro", Context.MODE_PRIVATE);
      double totalKm = (instancia != null ? instancia.totalM : p.getLong("total_cm", 0L) / 100.0) / 1000.0;
      JSONArray arr = new JSONArray(p.getString("hist_aceite", "[]"));
      arr.put(new JSONObject().put("t", System.currentTimeMillis()).put("km", redondear(totalKm)));
      while (arr.length() > 30) arr.remove(0);
      p.edit().putString("hist_aceite", arr.toString()).apply();
    } catch (Throwable ignored) { }
  }

  /** Historial para el gráfico semanal + lista de cambios. */
  public static String historialJSON(Context ctx) {
    SharedPreferences p = ctx.getSharedPreferences("velocimetro", Context.MODE_PRIVATE);
    try {
      JSONArray dias = new JSONArray(p.getString("hist_dias", "[]"));
      // el día de HOY se agrega en vivo (la barra de hoy se ve mover)
      double hoyKm = (instancia != null ? instancia.dayM : p.getLong("day_cm", 0L) / 100.0) / 1000.0;
      int hoyD = instancia != null ? instancia.dayStamp : selloDia(java.util.Calendar.getInstance());
      JSONArray out = new JSONArray();
      boolean puesto = false;
      for (int i = 0; i < dias.length(); i++) {
        JSONObject o = dias.getJSONObject(i);
        if (o.optInt("d") == hoyD) {
          out.put(new JSONObject().put("d", hoyD).put("km", redondear(hoyKm)));
          puesto = true;
        } else {
          out.put(o);
        }
      }
      if (!puesto) out.put(new JSONObject().put("d", hoyD).put("km", redondear(hoyKm)));
      JSONArray aceite = new JSONArray(p.getString("hist_aceite", "[]"));
      return "{\"dias\":" + out.toString() + ",\"aceite\":" + aceite.toString() + "}";
    } catch (Throwable t) {
      return "{\"dias\":[],\"aceite\":[]}";
    }
  }

  // ═════════════════════════════════════════════════════════
  // PUERTA DEL PLUGIN — lo que la WebView puede pedir
  // ═════════════════════════════════════════════════════════

  /** Instantánea del estado (la lee el plugin para el panel JS) */
  public static String estadoJSON(Context ctx) {
    SharedPreferences p = ctx.getSharedPreferences("velocimetro", Context.MODE_PRIVATE);
    VelocimetroService s = instancia;
    double vel = s != null ? s.velKmh : 0.0;
    double hoy = s != null ? s.dayM : p.getLong("day_cm", 0L) / 100.0;
    double total = s != null ? s.totalM : p.getLong("total_cm", 0L) / 100.0;
    double aceite = s != null ? s.aceiteM : p.getLong("aceite_cm", 0L) / 100.0;
    double intervalo = p.getFloat("intervalo_km", 2000f);
    if (intervalo <= 0) intervalo = 2000.0;
    double falta = intervalo - aceite / 1000.0;
    String nivel = falta <= 0 ? "rojo" : (falta <= intervalo * 0.2 ? "amarillo" : "verde");
    // estadísticas (si el servicio corre, en vivo; si no, lo guardado)
    double maxHoy = s != null ? s.maxVelHoy : p.getFloat("max_hoy", 0f);
    double record = s != null ? s.recordVel : p.getFloat("record_vel", 0f);
    double tMovMs = s != null ? s.tiempoMovidoMs : (double) p.getLong("tiempo_movido_ms", 0L);
    double suma = s != null ? s.sumaVelDt : (double) p.getFloat("suma_vel_dt", 0f);
    double promedio = tMovMs > 2000.0 ? suma / (tMovMs / 1000.0) : 0.0;
    double zA = p.getFloat("zona_amarilla", 40f);
    double zR = p.getFloat("zona_roja", 70f);
    double lim = p.getFloat("limite_exceso", 80f);
    boolean excesoOn = p.getBoolean("exceso_on", true);
    return "{\"corriendo\":" + (s != null)
        + ",\"velKmh\":" + redondear(vel)
        + ",\"hoyKm\":" + redondear(hoy / 1000.0)
        + ",\"totalKm\":" + redondear(total / 1000.0)
        + ",\"aceiteKm\":" + redondear(aceite / 1000.0)
        + ",\"intervaloAceiteKm\":" + redondear(intervalo)
        + ",\"restanteKm\":" + redondear(falta)
        + ",\"nivel\":\"" + nivel + "\""
        + ",\"velMaxHoy\":" + redondear(maxHoy)
        + ",\"recordVel\":" + redondear(record)
        + ",\"velPromedio\":" + redondear(promedio)
        + ",\"tiempoMovidoS\":" + redondear(tMovMs / 1000.0)
        + ",\"zonaAmarillaKm\":" + redondear(zA)
        + ",\"zonaRojaKm\":" + redondear(zR)
        + ",\"limiteExcesoKmh\":" + redondear(lim)
        + ",\"excesoActivo\":" + excesoOn
        + "}";
  }

  private static double redondear(double v) { return Math.round(v * 10.0) / 10.0; }

  /** cambia cada cuántos km toca el aceite — en vivo */
  public static void ajustarMantenimiento(Context ctx, double km) {
    try {
      float nuevo = (float) Math.max(100.0, Math.min(50000.0, km));
      ctx.getSharedPreferences("velocimetro", Context.MODE_PRIVATE)
          .edit().putFloat("intervalo_km", nuevo).apply();
      if (instancia != null) {
        instancia.intervaloAceiteM = nuevo * 1000.0;
        instancia.sucio = true;
        instancia.pintarAceite();
      }
    } catch (Throwable ignored) { }
  }

  /** 🎨 cambia zonas de color + límite de exceso — en vivo */
  public static void ajustarVisual(Context ctx, double amarilla, double roja, double limite, boolean excesoOn) {
    try {
      SharedPreferences p = ctx.getSharedPreferences("velocimetro", Context.MODE_PRIVATE);
      SharedPreferences.Editor e = p.edit();
      if (amarilla > 0) e.putFloat("zona_amarilla", (float) amarilla);
      if (roja > amarilla) e.putFloat("zona_roja", (float) roja);
      if (limite > roja) e.putFloat("limite_exceso", (float) limite);
      e.putBoolean("exceso_on", excesoOn);
      e.apply();
      if (instancia != null) {
        if (amarilla > 0) instancia.zonaAmarillaKmh = amarilla;
        if (roja > amarilla) instancia.zonaRojaKmh = roja;
        if (limite > roja) instancia.limiteExcesoKmh = limite;
        instancia.excesoActivo = excesoOn;
        instancia.sucio = true;
        instancia.pintarVelocidad();
      }
    } catch (Throwable ignored) { }
  }

  /** reinicia el contador de aceite (ya hice el cambio) + lo anota */
  public static void reiniciarMantenimiento(Context ctx) {
    try {
      registrarCambioAceite(ctx);
      ctx.getSharedPreferences("velocimetro", Context.MODE_PRIVATE)
          .edit().putLong("aceite_cm", 0L).apply();
      if (instancia != null) {
        instancia.aceiteM = 0.0;
        instancia.sucio = true;
        instancia.pintarAceite();
      }
    } catch (Throwable ignored) { }
  }

  /** enciende el servicio (desde el plugin) */
  public static void arrancar(Context ctx) {
    Intent i = new Intent(ctx, VelocimetroService.class);
    if (Build.VERSION.SDK_INT >= 26) {
      ctx.startForegroundService(i);
    } else {
      ctx.startService(i);
    }
  }

  /** apaga el servicio (desde el plugin) */
  public static void parar(Context ctx) {
    Intent i = new Intent(ctx, VelocimetroService.class);
    i.setAction("DETENER");
    try {
      ctx.startService(i);
    } catch (Throwable ignored) {
      ctx.stopService(new Intent(ctx, VelocimetroService.class));
    }
  }
}
