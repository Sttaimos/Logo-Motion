# Logo Motion Studio — prototipo 0.1

Editor local para transformar texto y logotipos en loops de escenario. El navegador presenta los controles; **Python calcula cada fotograma**. No requiere cuenta ni servicios de IA. Nombre de producto provisional.

## Arranque rápido

Requisitos: Python 3.10+ y FFmpeg disponible en PATH (con codificador H.264 libx264). Se recomienda 8 GB de RAM o más para HD; para 4K, 16 GB o más como punto de partida, no como rendimiento garantizado.

### Linux / macOS

En Linux (Debian/Ubuntu/Pop!_OS):

```bash
sudo apt install python3-venv ffmpeg
```

En macOS, si utilizas Homebrew: `brew install ffmpeg`. Verifica `python3 --version` y `ffmpeg -version`.

Descomprime el ZIP, abre la terminal dentro de `logo-motion-studio`:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

### Windows (PowerShell)

Instala Python 3.10 o posterior y FFmpeg; verifica que `ffmpeg -version` funciona desde PowerShell. Desde la carpeta descomprimida:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe app.py
```

Abre **http://127.0.0.1:8765**. Para cerrar, pulsa Ctrl+C en la terminal. La aplicación no está preparada para ser expuesta a Internet.

## Tu primer visual

1. Edita el texto inicial o importa un logotipo PNG (preferible con transparencia), JPEG o WebP.
2. Elige un estilo, ajusta los tres colores y los niveles de relleno mínimo/máximo.
3. Ajusta la flotación, el halo, las partículas y la textura. El cursor temporal muestra un fotograma exacto del motor.
4. Pulsa ▶ para generar la previsualización de todo el loop. No es una simulación CSS; se renderiza una versión ligera en MP4.
5. En Salida, elige el tamaño real de la pantalla LED, 4–8 segundos como punto de partida creativo, FPS y MP4 o GIF. Exporta; espera el progreso y pulsa Descargar archivo.
6. Guarda el proyecto JSON. Incluye la configuración y las imágenes/fuentes importadas o creadas; permite reabrir el trabajo y editarlo en otra instalación.

**Para reproducir el MP4**: activa el modo loop de tu software de escenario. MP4 no contiene una orden universal de repetición. GIF sí se codifica con repetición infinita; su paleta y temporización de centésimas limitan su fidelidad frente al MP4. El motor calcula fases periódicas; no incluye un fotograma duplicado del final. El salto visual también depende de la reproducción del equipo LED.

### Tipografía

- Importa una fuente TTF/OTF con derechos de uso.
- Abre Diseña tu fuente. Comienza en una retícula editable de 16×20 celdas (plantilla basada en DejaVu) o vacía todos los glifos y dibuja tu diseño.
- Edita letras, números y signos disponibles; modifica el espaciado fijo.
- Crear y aplicar TTF compila una fuente real, la aplica al proyecto y permite descargarla. El área de prueba utiliza la fuente creada; vuelve a compilar tras editarla.
- No es todavía un editor vectorial de curvas Bézier, kerning entre pares o fuentes variables. No interpreta automáticamente tipografías de una imagen.

### Logotipo con fondo

Eliminar fondo por color elimina píxeles parecidos a la mediana de las cuatro esquinas; está pensado para fondos uniformes. En diseños complejos utiliza PNG transparente. Si el logotipo no es transparente, el contorno puede seguir el bloque exterior. La función no es segmentación IA. Los píxeles del logotipo se conservan cuando la opción «Convertir en silueta» no está activa; la transición modifica su opacidad.

### Interfaz de línea de comandos

```bash
python render.py --text 'NACHO\nQUIRARTE' --width 1280 --height 720 --fps 25 --duration 6 --output visual.mp4
python render.py --logo mi_logo.png --width 640 --height 360 --fps 20 --duration 4 --output visual.gif
python render.py --project logo-motion-project.json --output visual.png --phase 0.5
```

### Límites del prototipo

- Resoluciones pares: 320–3840 por dimensión, hasta 8.29 MP; duración 1–15 segundos, 10–60 FPS. Existe un límite de carga por render; 4K es compatible dentro de esos límites pero no ha sido probado en salida real de concierto.
- GIF: máximo 921.600 píxeles, 30 FPS; usa MP4 para mejor calidad en LED.
- Fondos sólidos, negros, degradados y tornasol. Los efectos están diseñados para loops sutiles; no hay audio, estroboscopio, análisis musical, 3D real, SVG editable o vídeo de entrada.
- Cola local de un render a la vez, máximo 3 activos. Las previsualizaciones nuevas sustituyen anteriores; la exportación no se cancela automáticamente.
- Los archivos y renders se guardan en `.stage-data/` dentro del proyecto (o la ruta de STAGE_DATA). Para liberar espacio, cierra el servidor y elimina esa carpeta después de guardar tus proyectos. Los archivos generados desde el navegador se descargan a tu carpeta normal de descargas.
- Aplicación privada de escritorio/local. No expongas el servidor ni cargues archivos de origen no confiable.

## Pruebas

```bash
pip install -r requirements-dev.txt
python -m unittest -v test_studio.py
```

Pruebas: periodicidad exacta, fotograma vía API, validación de configuración, importación de imagen, creación/aplicación TTF, salida MP4/GIF y cancelación. Las pruebas generan archivos temporales en la carpeta de datos. Para aislar los datos configura STAGE_DATA antes de ejecutar.

## Estructura

- `app.py`: servidor FastAPI, validación, subidas, proyectos de render y descarga.
- `engine.py`: render procedural con Pillow/NumPy, compositor, FFmpeg.
- `font_builder.py`: editor de glifos y compilación TTF con FontTools.
- `render.py`: uso no interactivo/CLI.
- `static/`: interfaz HTML, CSS y JavaScript sin dependencias externas.
- `fonts/`: familia DejaVu y aviso de licencia.
- `test_studio.py`: validación automatizada.
- `PRD_Logo_Motion_Studio.md`: definición del producto, aceptación y roadmap.

No se incluye música ni se requieren conexiones externas durante la ejecución. El texto «NACHO QUIRARTE» es una demostración editable; no se ha incorporado la imagen de referencia ni se pretende reproducir exactamente su fuente.
