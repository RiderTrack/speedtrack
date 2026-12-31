package com.ridertrack.speedtrack;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.view.View;

// ═══════════════════════════════════════════════════════════
// 🔢 DIGITO LCD — display de 7 segmentos para la burbuja, como
// el LCD de un tablero de verdad: dígitos dibujados a mano en
// Canvas (polígonos con puntas), con los segmentos "apagados"
// tenuamente detrás (el fantasma del 8). Sin fuentes externas —
// se ve idéntico en cualquier teléfono.
//
//   ██a██        a: horizontal arriba      b/c: verticales der
//  f╱   ╲b       g: horizontal del medio   e/f: verticales izq
//  │  g  │       d: horizontal abajo
//  e╲   ╱c
//   ██d██
// ═══════════════════════════════════════════════════════════

public class DigitoLCD extends View {

  private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);

  /** qué segmentos enciende cada dígito (a-g) */
  private static final String[] MAPA = {
      "abcdef", // 0
      "bc",     // 1
      "abged",  // 2
      "abgcd",  // 3
      "fgbc",   // 4
      "afgcd",  // 5
      "afgedc", // 6
      "abc",    // 7
      "abcdefg",// 8
      "abcdfg", // 9
  };

  private String texto = "0";
  private int colorActivo = Color.rgb(34, 211, 238);

  public DigitoLCD(Context ctx) {
    super(ctx);
    p.setStyle(Paint.Style.STROKE); // segmentos como líneas gruesas
    p.setStrokeCap(Paint.Cap.ROUND); // puntas redondeadas (más LCD que LED)
  }

  /** Fija el número a mostrar y su color (zona o parpadeo). */
  public void fijar(String t, int color) {
    this.texto = t == null ? "" : t;
    this.colorActivo = color;
    invalidate();
  }

  @Override
  protected void onDraw(Canvas cv) {
    int n = Math.max(1, texto.length());
    float w = getWidth(), h = getHeight();
    float celda = w / n;
    float t = Math.min(celda, h) * 0.17f; // grosor del segmento
    float inset = t * 0.9f;

    // inclinación italic sutil (deportivo, como los clusters)
    cv.save();
    cv.skew(-0.08f, 0f);

    for (int i = 0; i < texto.length(); i++) {
      char ch = texto.charAt(i);
      int idx = ch - '0';
      String activos = (idx >= 0 && idx <= 9) ? MAPA[idx] : "";
      float x0 = i * celda + inset, x1 = (i + 1) * celda - inset;
      float y0 = inset, y1 = h - inset, ym = h / 2f;
      // ── fantasma: los 7 segmentos tenues detrás ──
      p.setStrokeWidth(t);
      p.setColor((colorActivo & 0x00FFFFFF) | 0x14000000); // ~8% alpha
      dibujarSegmentos(cv, x0, x1, y0, y1, ym, "abcdefg");
      // ── activos ──
      p.setColor(colorActivo);
      dibujarSegmentos(cv, x0, x1, y0, y1, ym, activos);
    }
    cv.restore();
  }

  private void dibujarSegmentos(Canvas cv, float x0, float x1, float y0, float y1, float ym, String activos) {
    float m = 0.16f; // margen interno para que respiren los segmentos
    if (activos.indexOf('a') >= 0) cv.drawLine(x0 + m, y0, x1 - m, y0, p);
    if (activos.indexOf('g') >= 0) cv.drawLine(x0 + m, ym, x1 - m, ym, p);
    if (activos.indexOf('d') >= 0) cv.drawLine(x0 + m, y1, x1 - m, y1, p);
    if (activos.indexOf('f') >= 0) cv.drawLine(x0, y0 + m, x0, ym - m, p);
    if (activos.indexOf('b') >= 0) cv.drawLine(x1, y0 + m, x1, ym - m, p);
    if (activos.indexOf('e') >= 0) cv.drawLine(x0, ym + m, x0, y1 - m, p);
    if (activos.indexOf('c') >= 0) cv.drawLine(x1, ym + m, x1, y1 - m, p);
  }
}
