#!/bin/bash
# ═══════════════════════════════════════════════════════════
# 🔧 ENTORNO-JAVA — prepara (si falta) el JDK portátil + el
# android.jar (API 34) + los stubs de Capacitor en /tmp para
# poder compilar el motor nativo LOCALMENTE antes de que llegue
# al CI. Re-ejecutable: si ya está todo, no hace nada.
# Uso:  bash scripts/entorno-java.sh
# ═══════════════════════════════════════════════════════════
set -e

# ── JDK 17 portátil (Temurin tarball) ──
if [ ! -x /tmp/jdk/jdk-17*/bin/javac ]; then
  echo "⬇️ bajando JDK 17 (Temurin)…"
  mkdir -p /tmp/jdk && cd /tmp/jdk
  curl -sL "https://api.adoptium.net/v3/binary/latest/17/ga/linux/x64/jdk/hotspot/normal/eclipse" -o jdk.tgz
  tar xzf jdk.tgz
fi
JAVAC=$(ls /tmp/jdk/jdk-*/bin/javac | head -1)

# ── android.jar (plataforma 34) ──
if [ ! -f /tmp/android-sdk/platforms/android-34/android.jar ]; then
  echo "⬇️ bajando Android SDK cmdline-tools + plataforma 34…"
  mkdir -p /tmp/android-sdk/cmdline-tools && cd /tmp/android-sdk/cmdline-tools
  curl -sL -o clt.zip "https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip"
  unzip -q clt.zip && mv cmdline-tools latest
  cd latest
  yes | ./bin/sdkmanager --licenses > /dev/null 2>&1 || true
  yes | ./bin/sdkmanager "platforms;android-34" > /dev/null 2>&1 || true
fi
ANDROID_JAR=/tmp/android-sdk/platforms/android-34/android.jar

# ── androidx.core (la usa el plugin) ──
if [ ! -f /tmp/androidx/classes.jar ]; then
  echo "⬇️ bajando androidx.core…"
  mkdir -p /tmp/androidx && cd /tmp
  curl -sL -o core.aar "https://maven.google.com/androidx/core/core/1.13.1/core-1.13.1.aar"
  unzip -q -o core.aar classes.jar -d /tmp/androidx
fi
ANDROIDX=/tmp/androidx/classes.jar

# ── stubs de Capacitor (firmas exactas de @capacitor/android 6) ──
if [ ! -f /tmp/cap-stubs/com/getcapacitor/PluginMethod.java ]; then
  echo "🧱 creando stubs de Capacitor…"
  mkdir -p /tmp/cap-stubs/com/getcapacitor/annotation
  cd /tmp/cap-stubs/com/getcapacitor
  cat > JSObject.java <<'EOF'
package com.getcapacitor;
import org.json.JSONException;
import org.json.JSONObject;
public class JSObject extends JSONObject {
  public JSObject() { super(); }
  public JSObject(String json) throws JSONException { super(json); }
  public static JSObject fromJSONObject(JSONObject obj) throws JSONException {
    return new JSObject(obj.toString());
  }
  public JSObject put(String key, boolean value) { return this; }
  public JSObject put(String key, int value) { return this; }
  public JSObject put(String key, double value) { return this; }
}
EOF
  cat > PluginCall.java <<'EOF'
package com.getcapacitor;
public class PluginCall {
  public void resolve() { }
  public void resolve(JSObject data) { }
  public void reject(String msg) { }
  public Double getDouble(String name) { return null; }
  public Boolean getBoolean(String name) { return null; }
  public String getString(String name) { return null; }
}
EOF
  cat > Plugin.java <<'EOF'
package com.getcapacitor;
import android.content.Context;
public class Plugin {
  public Context getContext() { return null; }
  protected void requestPermissionForAlias(String alias, PluginCall call, String callbackName) { }
}
EOF
  cat > BridgeActivity.java <<'EOF'
package com.getcapacitor;
import android.os.Bundle;
import android.app.Activity;
public class BridgeActivity extends Activity {
  public void onCreate(Bundle savedInstanceState) { super.onCreate(savedInstanceState); }
  public void registerPlugin(Class<? extends Plugin> plugin) { }
}
EOF
  cat > PluginMethod.java <<'EOF'
package com.getcapacitor;
import java.lang.annotation.*;
@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.METHOD)
public @interface PluginMethod { }
EOF
  cd /tmp/cap-stubs/com/getcapacitor/annotation
  cat > CapacitorPlugin.java <<'EOF'
package com.getcapacitor.annotation;
import java.lang.annotation.*;
@Retention(RetentionPolicy.RUNTIME)
public @interface CapacitorPlugin {
  String name() default "";
  Permission[] permissions() default {};
}
EOF
  cat > Permission.java <<'EOF'
package com.getcapacitor.annotation;
import java.lang.annotation.*;
@Retention(RetentionPolicy.RUNTIME)
public @interface Permission {
  String[] strings() default {};
  String alias() default "";
}
EOF
  cat > PermissionCallback.java <<'EOF'
package com.getcapacitor.annotation;
import java.lang.annotation.*;
@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.METHOD)
public @interface PermissionCallback { }
EOF
fi

echo "✅ entorno listo: $JAVAC"
echo "   android.jar: $ANDROID_JAR"
