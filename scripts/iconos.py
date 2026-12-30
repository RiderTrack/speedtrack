#!/usr/bin/env python3
# ═══════════════════════════════════════════════════════════
# 🎨 ICONOS DE SPEEDTRACK — genera toda la carpeta android-icons/:
#  • ic_launcher + ic_launcher_round (todas las densidades)
#  • ic_launcher_foreground (adaptive, con margen de recorte)
#  • splash.png (retrato + paisaje)
#  • mipmap-anydpi-v26/*.xml + values/ic_launcher_background.xml
# Diseño: velocímetro minimal — aro cian ¾ de vuelta con marcas,
# aguja blanca apuntando a las 3, punto central.
# ═══════════════════════════════════════════════════════════
import math
from pathlib import Path
from PIL import Image, ImageDraw

RAIZ = Path(__file__).resolve().parent.parent / 'android-icons'
BG = (15, 18, 22, 255)          # #0F1216 — negro cálido
CIAN = (34, 211, 238)            # #22D3EE — acento de la familia
CIAN_SUAVE = (34, 211, 238, 90)
BLANCO = (255, 255, 255)
GRIS = (100, 116, 139)
AGUJA = (255, 255, 255)

def base(size: int, redondo: bool) -> Image.Image:
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if redondo:
        d.ellipse([0, 0, size - 1, size - 1], fill=BG)
    else:
        r = size // 5  # esquina redondeada
        d.rounded_rectangle([0, 0, size - 1, size - 1], radius=r, fill=BG)
    return img

def dibujar_gauge(img: Image.Image, margen: float = 0.14, con_aguja_hasta: float = 0.68):
    """Aro de velocímetro: ¾ de vuelta (135°→405°), marcas y aguja."""
    size = img.width
    d = ImageDraw.Draw(img)
    cx = cy = size / 2
    r = size * (0.5 - margen)
    grosor = max(2, int(size * 0.055))
    a0, a1 = 135, 405  # ¾ de vuelta, como un velocímetro de moto

    # — aro base tenue —
    d.arc([cx - r, cy - r, cx + r, cy + r], a0, a1, fill=CIAN_SUAVE, width=grosor)

    # — arco activo (hasta la aguja) —
    alfa = a0 + (a1 - a0) * con_aguja_hasta
    d.arc([cx - r, cy - r, cx + r, cy + r], a0, alfa, fill=CIAN, width=grosor)

    # — marcas cada ⅙ del arco —
    for i in range(7):
        ang = math.radians(a0 + (a1 - a0) * i / 6)
        r1 = r - grosor * 1.1
        r2 = r + grosor * 0.9
        x1, y1 = cx + r1 * math.cos(ang), cy + r1 * math.sin(ang)
        x2, y2 = cx + r2 * math.cos(ang), cy + r2 * math.sin(ang)
        w = max(1, int(size * 0.012))
        col = BLANCO if i in (0, 3, 6) else GRIS
        d.line([x1, y1, x2, y2], fill=col, width=w)

    # — aguja blanca apuntando al arco activo —
    ang = math.radians(alfa)
    rn = r - grosor * 1.4
    xi, yi = cx + rn * math.cos(ang), cy + rn * math.sin(ang)
    wg = max(2, int(size * 0.03))
    d.line([cx, cy, xi, yi], fill=AGUJA, width=wg)
    # sombra sutil de la aguja
    d.ellipse([cx - wg * 1.6, cy - wg * 1.6, cx + wg * 1.6, cy + wg * 1.6], fill=CIAN)

def icono(size: int, redondo: bool) -> Image.Image:
    img = base(size, redondo)
    dibujar_gauge(img)
    return img

def foreground(size: int) -> Image.Image:
    """Adaptive icon: canvas 108dp, contenido en el ~60% central."""
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    # contenido centrado con margen de recorte del launcher
    interior = int(size * 0.62)
    gauge = icono(interior, redondo=False)
    off = (size - interior) // 2
    img.alpha_composite(gauge, (off, off))
    return img

def splash(w: int, h: int) -> Image.Image:
    img = Image.new('RGBA', (w, h), BG)
    lado = int(min(w, h) * 0.34)
    g = icono(lado, redondo=False)
    img.alpha_composite(g, ((w - lado) // 2, (h - lado) // 2))
    return img

DENSIDADES = {'mdpi': 1.0, 'hdpi': 1.5, 'xhdpi': 2.0, 'xxhdpi': 3.0, 'xxxhdpi': 4.0}

for dens, mult in DENSIDADES.items():
    carpeta = RAIZ / f'mipmap-{dens}'
    carpeta.mkdir(parents=True, exist_ok=True)
    lado = int(48 * mult)
    icono(lado, redondo=False).save(carpeta / 'ic_launcher.png')
    icono(lado, redondo=True).save(carpeta / 'ic_launcher_round.png')
    fg = int(108 * mult)
    foreground(fg).save(carpeta / 'ic_launcher_foreground.png')
    print(f'✅ mipmap-{dens}: launcher {lado}px, round {lado}px, foreground {fg}px')

# splash (retrato 320x480dp @1x → 480x800 aprox como ridertrack)
(RAIZ / 'drawable').mkdir(parents=True, exist_ok=True)
(RAIZ / 'drawable-land').mkdir(parents=True, exist_ok=True)
splash(480, 800).save(RAIZ / 'drawable' / 'splash.png')
splash(800, 480).save(RAIZ / 'drawable-land' / 'splash.png')
print('✅ splash retrato + paisaje')

# adaptive icon XMLs (misma estructura que ridertrack-v2)
anydpi = RAIZ / 'mipmap-anydpi-v26'
anydpi.mkdir(parents=True, exist_ok=True)
(anydpi / 'ic_launcher.xml').write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n'
    '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
    '    <background android:drawable="@color/ic_launcher_background"/>\n'
    '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n'
    '</adaptive-icon>\n', encoding='utf-8')
(anydpi / 'ic_launcher_round.xml').write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n'
    '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
    '    <background android:drawable="@color/ic_launcher_background"/>\n'
    '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n'
    '</adaptive-icon>\n', encoding='utf-8')
(RAIZ / 'values').mkdir(parents=True, exist_ok=True)
(RAIZ / 'values' / 'ic_launcher_background.xml').write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n'
    '<resources>\n'
    '    <color name="ic_launcher_background">#0F1216</color>\n'
    '</resources>\n', encoding='utf-8')
print('✅ adaptive-icon XMLs + color de fondo')
print('🎉 android-icons/ completo — copiará encima del res/ generado')
