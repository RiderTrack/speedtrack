package com.ridertrack.speedtrack;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

// ═══════════════════════════════════════════════════════════
// 🏍️ MainActivity de SpeedTrack — registra el plugin propio
// «VelocimetroTrack» (GPS + burbuja flotante), como PowerTrack
// registra el suyo. El CI copia este archivo ENCIMA del .kt
// que genera Capacitor.
// ═══════════════════════════════════════════════════════════

public class MainActivity extends BridgeActivity {

  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(VelocimetroPlugin.class);
    super.onCreate(savedInstanceState);
  }
}
