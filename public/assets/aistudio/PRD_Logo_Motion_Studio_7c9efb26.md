# Logo Motion Studio
## Product Requirements Document (PRD)

**Versión:** 0.1 · 29 de diciembre de 2026  
**Estado:** Prototipo funcional / propuesta para validación con usuarios  
**Product owner:** Por asignar · **Plataforma inicial:** navegador local + Python  
**Nombre comercial:** provisional

---

## 1. Resumen ejecutivo

**Crear visuales de escenario en minutos a partir de una identidad gráfica existente.**

Logo Motion Studio convierte logotipos o texto estático en piezas animadas personalizables, sin necesidad de saber utilizar software especializado en motion graphics. El producto está dirigido a artistas independientes, productores, VJs, DJs, diseñadores y operadores de pantallas LED que necesitan presentar una identidad visual con movimiento continuo.

El usuario importa su logotipo o escribe su nombre, elige una dirección artística, ajusta la animación en un previsualizador y genera un MP4 sin audio o un GIF de repetición infinita. Además, puede diseñar una tipografía de presentación propia y exportarla como TTF.

La referencia de partida es un visual de concierto de Nacho Quirarte: identidad tipográfica protagonista, contornos que se transforman en sólidos y un fondo tornasol en movimiento, todo con transiciones sutiles. Se generaliza esa idea; no se limita al rock ni a un artista concreto.

La hipótesis principal es que **una herramienta enfocada en loops de identidad**, con un flujo más directo que un editor de vídeo generalista, puede reducir el esfuerzo de preparación visual para conciertos y otros eventos. La proposición no depende de IA generativa: los controles artísticos y el render determinista son el núcleo.

### Resultados que se quieren validar

| Resultado | Métrica propuesta | Meta inicial (no medida) |
|---|---|---:|
| Crear un visual sin conocimientos de motion graphics | Tiempo mediano desde importar hasta archivo válido, con FFmpeg instalado | ≤ 5 minutos |
| Conseguir un acabado adecuado para escenario | Usuarios que califican el resultado ≥ 4/5 tras verlo en pantalla | ≥ 80% |
| Mantener la identidad de marca | Usuarios que no identifican una deformación no deseada del logo | ≥ 90% |
| Evitar el salto en el loop | Pruebas que superan comparación matemática y revisión visual en reproductor | 100% en preset estándar |
| Entrega fiable | Renders HD/Full HD de prueba que finalizan sin error | ≥ 95% |
| Reutilización | Usuarios piloto que guardan y reutilizan un proyecto en otro evento | ≥ 30% |

Estas cifras son objetivos de descubrimiento y aceptación, no resultados comerciales o benchmarks ya obtenidos.

## 2. Contexto y problema

Un artista emergente suele disponer de un logotipo, la portada de un disco o un nombre con tipografía reconocible, pero no necesariamente de un equipo de animación. Cuando consigue una fecha en una sala o festival, necesita una pieza visual que pueda reproducirse continuamente, que no distraiga de la actuación y cuya resolución y formato sean compatibles con el equipo técnico.

Los flujos actuales pueden implicar pedir un archivo a un diseñador, aprender software de composición, ajustar plantillas que no reflejan la marca o entregar una imagen estática. La necesidad específica no es editar películas, sino **dar vida a una identidad sin perder su carácter y entregarla lista para reproducirse**.

### Jobs to be Done

- Cuando tengo un concierto, quiero subir mi logotipo, aplicar movimiento y obtener un archivo compatible con las pantallas, para no depender de una pieza estática.
- Cuando preparo la imagen de un evento o de una gira, quiero reproducir un estilo uniforme a partir de varios nombres o logos, para mantener coherencia visual.
- Cuando dirijo el aspecto visual del escenario, quiero ajustar con precisión el contraste, la velocidad, el contorno y la atmósfera, para que el resultado acompañe al espectáculo.
- Cuando quiero una identidad única, quiero poder diseñar caracteres propios y aplicar la fuente al instante, para reutilizarla dentro y fuera de la herramienta.

## 3. Usuarios y segmentos

| Persona | Necesidad principal | Criterio de éxito |
|---|---|---|
| Artista independiente / banda | Resultado atractivo sin diseño técnico avanzado | Crear y descargar con un preset en minutos |
| VJ / técnico audiovisual | Loop predecible, sin saltos, conforme a resolución de la pantalla | Archivo válido y control sobre duración/FPS |
| Estudio creativo / diseñador | Ajustes finos, conservar logotipo y tipografía | Configuración repetible y exportable |
| DJ / productora de eventos | Generar variaciones para fechas, salas y artistas | Reutilizar proyectos, cambiar marca y renderizar rápido |
| Usuario de marca / comercio | Animar una identidad para pantallas de tienda, eventos o presentaciones | Formatos y tamaño adaptables |

**Beachhead recomendado:** artistas independientes y pequeños equipos de producción que ya tienen logotipo y necesitan una salida para eventos reales. Los estudios/VJs profesionales son un segundo segmento para un producto con funciones avanzadas de entrega y control.

## 4. Propuesta de valor y principios

1. **Personalización sin complejidad accidental.** Los presets proporcionan un punto de partida; el inspector ofrece control detallado.
2. **Identidad primero.** El usuario conserva forma, relación de aspecto y colores del logo cuando no solicita una transformación.
3. **Loop por construcción.** Los efectos toman como entrada una fase normalizada periódica y sin un corte temporal artificial.
4. **Previsualización honesta.** El mismo motor calcula previsualización y exportación. La calidad y resolución del preview son menores para acelerar la iteración.
5. **Salida profesional y reproducible.** Resolución, duración, FPS, formato y configuración se guardan explícitamente.
6. **Creación local y privada.** El MVP no necesita cargar la identidad del artista a un SaaS.
7. **Menos distracciones.** No añadir textos, sellos, marcas de agua ni decoración fuera de lo solicitado por el usuario.

## 5. Alcance y priorización

P0 = necesario para el prototipo; P1 = siguiente versión utilizable profesionalmente; P2 = expansión condicionada a validación.

| Capacidad | Prioridad | Estado 0.1 |
|---|---|---|
| Entrada de texto multilínea, presets y ajuste fino | P0 | Implementado |
| Importación PNG/JPEG/WebP; conservar alpha y aspecto | P0 | Implementado |
| Contorno → relleno y movimiento suave periódico | P0 | Implementado |
| Fondo tornasol, degradado, sólido y negro; grano y partículas | P0 | Implementado |
| Preview estático por fase, vídeo con loop, pausa y scrub | P0 | Implementado; UI no probada en navegador real en este entorno |
| Exportación MP4 H.264 / GIF con progreso, cancelación y descarga | P0 | Implementado y probado en resolución de test |
| Personalización de tamaño, posición, duración, FPS y resolución | P0 | Implementado |
| Guardar / abrir proyecto JSON portable con recursos | P0 | Implementado; pendiente de prueba de interfaz completa |
| Módulo de creación de fuentes TTF, cuadrícula editable | P0 | Implementado y probado vía API |
| Logo vectorial SVG seguro y capas múltiples | P1 | Pendiente |
| Motor de glifos vectoriales Bézier, métricas por glifo, kerning | P1 | Pendiente |
| Keyframes y curvas de interpolación editables | P1 | Pendiente |
| Exportaciones transparentes (PNG sequence / ProRes 4444 / WebM alpha) | P1 | Pendiente |
| Exportación por lote e historial de trabajos persistente | P1 | CLI básica disponible; lote/historial pendientes |
| Análisis de contraste y zonas seguras, perfiles de pantallas | P1 | Guía segura visual 5%; análisis y perfiles pendientes |
| Importación animada de imágenes/vídeo y fuentes variables | P2 | Pendiente |
| Sincronía opcional a BPM, MIDI, OSC o entradas de audio | P2 | Pendiente |
| Recomendaciones de estilo por IA o segmentación de logos | P2 | Pendiente |
| SaaS, cuentas, colaboración y biblioteca comercial de presets | P2 | Pendiente |

No se incluyen música, archivos de terceros no autorizados, mezcla de vídeo en vivo, streaming ni un sustituto completo de software VJ en 0.1.

## 6. Experiencia de usuario

### 6.1 Flujo principal

**Entrada → Identidad → Estilo → Ajuste → Preview → Render → Entrega**

1. El usuario abre el editor local y encuentra un proyecto de ejemplo editable.
2. Selecciona Texto o Logotipo. Importa una imagen o teclea el nombre.
3. Selecciona un preset incluido (Tornasol, Monocromo, Eléctrico o Film vintage).
4. Ajusta la composición, la transición del relleno, los colores y el movimiento.
5. Mueve la posición temporal y revisa el fotograma. Reproduce el ciclo completo.
6. Elige resolución real de pantalla, duración, FPS y formato.
7. Inicia el render, observa el progreso y descarga el archivo. Puede cancelar.
8. Guarda un proyecto JSON para recuperar ajustes y recursos en la misma u otra instalación.

No se obliga a crear cuenta. El usuario no necesita aprender un editor temporal de fotogramas clave para lograr el primer resultado.

### 6.2 Layout HTML

| Zona | Contenido | Interacción |
|---|---|---|
| Barra superior | Identidad del producto, nombre de proyecto, abrir/guardar/exportar | Acciones globales |
| Panel izquierdo | Texto/logo, fuente, acceso a Font Studio, presets | Selección de una intención artística |
| Centro | Previsualización, área segura, pantalla completa, play/pause, scrub | Inspección visual del resultado |
| Inspector derecho | Propiedades agrupadas y sliders numéricos | Cambios finos con respuesta por fotograma |
| Bloque de salida | Resolución, segundos, FPS, formato, render, progreso y enlace | Producción de archivo final |
| Modal Font Studio | Retícula, listado de caracteres, espaciado, prueba y exportación TTF | Diseño de identidad tipográfica |

Tema oscuro neutro para no competir con el visual. Se utiliza ámbar como color de acción y las vistas de imagen funcionan como muestra de los presets. La UI se adapta a pantallas estrechas; el uso recomendado para edición de glifos es escritorio.

### 6.3 Estados y errores

- Sin logo cargado: mostrar acción de importación y explicar el formato admitido.
- Parámetros inválidos: mostrar causa, conservar el proyecto y permitir corrección.
- Preview desactualizado: volver al fotograma calculado, invalidar el vídeo anterior.
- Render en cola / activo: progreso visible y cancelación.
- Terminado: enlace de descarga y tamaño del archivo.
- FFmpeg ausente: informar del requisito y mantener el editor de fotogramas; no ofrecer falso render.
- Archivo incompatible: rechazo previo al procesamiento.
- Proyecto abierto con recursos inválidos: error sin sustituir el proyecto por uno incompleto.
- Logo sin píxeles visibles tras quitar fondo: solicitar reducir tolerancia o cargar un PNG transparente.

## 7. Requisitos funcionales y criterios de aceptación

### RF-01. Importación y composición

**Entrada**: texto de hasta 160 caracteres y seis líneas; PNG/JPEG/WebP de hasta 20 MB y 24 MP; TTF/OTF hasta 20 MB. Las imágenes se normalizan a RGBA y se limitan a 4096 px por dimensión.

**Criterios P0:**

- La imagen mantiene proporción, transparencia y forma.
- La eliminación opcional de fondo por estimación de color de esquina funciona en fondos uniformes. No se promete segmentación precisa en fondos complejos.
- El usuario puede elegir silueta de color o conservar RGB original.
- El rectángulo seguro del 5% es una guía (no modifica la salida).
- Texto y logo no coexisten como capas en 0.1; se elige una entrada activa.
- El ID de archivo se valida; no se aceptan rutas arbitrarias del cliente.

### RF-02. Motor visual: inspector

| Familia | Parámetro | Rango P0 / comportamiento |
|---|---|---|
| Composición | Tamaño | 10–95% del cuadro, ajuste conservando aspecto |
| Composición | Posición X/Y | 10–90%, centro inicial 50% |
| Texto | Tracking, interlineado | −12–40% / −30–60% respecto al tamaño de fuente |
| Identidad | Color interior y del contorno | RGB por selector hexadecimal |
| Identidad | Grosor contorno | 0–12 px referidos a 1080p |
| Identidad | Relleno mínimo y máximo | 0–100%; mínimo ≤ máximo |
| Identidad | Ciclos de transición | 1–4 durante la duración total |
| Identidad | Halo y profundidad | 0–100% / 0–24 px; efecto 2D multicapa, no geometría 3D |
| Fondo | Modo | Tornasol, degradado, sólido, negro |
| Fondo | Colores | Base, luz principal, reflejo tornasol |
| Fondo | Tornasol / haz / viñeta | 0–100% |
| Fondo | Ciclos de luz | 1–4 por loop |
| Movimiento | Flotación | 0–50 px referidos a 1080p |
| Movimiento | Respiración | 0–6% de escala |
| Movimiento | Inclinación | −12° a 12° de amplitud |
| Movimiento | Ciclos | 1–4 por loop |
| Atmósfera | Grano | 0–40, ruido coherente y determinista |
| Atmósfera | Partículas | 0–80 |
| Logo | Quitar fondo / tolerancia / silueta | Booleano / 0–180 / booleano |

Los parámetros que determinan frecuencias se expresan como **ciclos completos por duración**, no como una velocidad arbitraria. Así cada oscilación vuelve a su estado inicial.

**Aceptación:** cambiar un slider modifica el fotograma; la configuración se conserva en el proyecto; el logo o texto sigue siendo reconocible. Los efectos de luz y movimiento estándar no usan estroboscopio ni cambios bruscos.

### RF-03. Preview y exactitud temporal

- Fotograma JPEG de resolución reducida, calculado por Python a partir del mismo estado y fase que el render final.
- Reproducción del loop mediante vídeo MP4 ligero de hasta 640×480, 15 FPS, silencio y repetición.
- Scrub 0–100%; pausa, reanudación, pantalla completa y guía 5%.
- El preview informa de su condición de resolución optimizada: diferencias de compresión, suavizado y detalle frente al render final son esperables.
- P1: preview progresivo caché y reproducción interactiva de alta frecuencia durante el ajuste, manteniendo el motor de exportación como referencia.

**Aceptación:** fase 0 y fase 1 generan matrices de píxeles idénticas. Los fotogramas codificados corresponden a fase *i/N* (i = 0…N−1); el último no duplica el primero. Una revisión visual del ciclo deberá confirmar que el paso final→inicial resulta continuo.

### RF-04. Exportación

| Salida | Implementación | Uso recomendado |
|---|---|---|
| MP4 | H.264, yuv420p, CRF 17, faststart, sin audio | Visuales de escenario y compatibilidad amplia |
| GIF | Paleta global de 256 colores, dithering Bayer, loop infinito | Compartir y pantallas compatibles con GIF |
| PNG (CLI) | Un fotograma a fase seleccionada | Comprobación y arte estático |

Configuración de salida: Full HD 1920×1080; HD 1280×720; 4K 3840×2160; cuadrado 1080×1080; vertical 1080×1920; tamaño personalizado par entre 320–3840 por dimensión, área ≤ 8.29 MP. Duración 1–15 segundos, 10–60 FPS (selecciones comunes en UI). GIF limitado a 921.600 píxeles y 30 FPS. Carga máxima aproximada: 10.000 millones de píxeles-fotograma por trabajo.

- Progreso real basado en fotogramas renderizados y fase de codificación.
- Cola local con un trabajador y hasta tres trabajos activos no cancelados.
- Descarga solo cuando el trabajo ha finalizado; el usuario puede cancelar.
- MP4 no garantiza auto-repetición: configurar loop continuo en el reproductor. GIF contiene su propia instrucción de repetición.
- Para equipos LED se validará la reproducción del formato en el procesador/servidor real antes del espectáculo; no se presupone que todo hardware reproduzca los mismos codecs o dimensiones.

**Aceptación:** ffprobe confirma codec, resolución, FPS y número de fotogramas; GIF se abre con exactamente N fotogramas en la prueba estándar y loop=0. Comprobación perceptiva en dispositivo con un loop de mínimo 30 segundos. Compatibilidad real con LED es condición de piloto, no una prueba realizada en 0.1.

### RF-05. Font Studio

Tres caminos: usar fuente del sistema/paquete, importar una propia o crearla en el editor.

**Retícula inicial 0.1**: 16×20 celdas, caracteres A–Z/a–z, números, signos comunes y acentos españoles, nombre de familia y espaciado fijo. Edición por clic/arrastre, selección de carácter, invertir/borrar un glifo, plantilla inicial o vaciado completo.

Cada celda activa se transforma a geometría vectorial simple; FontTools genera tablas TrueType (cmap, glyf, métricas, nombres y OS/2). Se puede previsualizar la fuente compilada, descargarla y aplicarla al proyecto. La plantilla editable proviene de la familia libre DejaVu incluida; para crear un diseño propio desde cero, se debe vaciar la plantilla.

**Aceptación:** se edita un glifo, se exporta TTF, se valida el mapa Unicode y se renderiza texto con la fuente real. Los glifos inexistentes no se inventan.

**P1 avanzado:** pluma Bézier, puntos de control, capas internas, baseline/x-height/cap-height, sidebearings individuales, ligaduras, kerning, caracteres adicionales y exportación OTF/WOFF2. Evaluar SVG→glifo, autotracing opcional para activos autorizados y conformidad de la fuente.

### RF-06. Proyecto y reutilización

Proyecto JSON versionado, esquema 1, con config, ID de recursos y recursos incrustados en data URLs. Al abrirlo, el servidor reimporta los bytes y asigna los ID locales. Se permite editar y renderizar sin mantener una ruta de archivos original. Se advierte que estos JSON contienen activos originales y no deben compartirse si son confidenciales.

**Aceptación propuesta UI:** guardar proyecto con logo y fuente → reiniciar aplicación → abrir en nueva instalación → mismo texto, composición, imagen y fuente → generar un fotograma perceptivamente equivalente. Probar proyectos vacíos, incompatibles y corruptos.

### RF-07. CLI y automatización

`render.py` reutiliza el motor y admite texto, logo/fuente local o JSON guardado, dimensiones y salida PNG/MP4/GIF. Permite generar visuales desde scripts Python/shell sin abrir la interfaz. P1 añade procesamiento por lotes, naming y manifiesto de entregables.

## 8. Arquitectura técnica

### 8.1 Componentes

```
Navegador HTML / CSS / JavaScript
    │ HTTP localhost, JSON y archivos
    ▼
FastAPI + Uvicorn
    ├── Validación de configuración y recursos
    ├── API de frame → motor Python → JPEG
    ├── API de render → cola local / progreso / cancelación
    └── API Font Studio → FontTools → TTF
         │
         ▼
Renderer (Pillow + NumPy)
    ├── Campo de color periódico y grano coherente
    ├── Máscara alfa de texto/logo → borde, halo, opacidad
    ├── Transformaciones de escala, posición, rotación y sombras
    └── Fotogramas RGB
         │ rawvideo (stream)
         ▼
FFmpeg → MP4 H.264
       → FFV1 temporal → paleta global → GIF
```

Aplicación local por defecto en 127.0.0.1:8765; archivos en directorio de datos privado. No se requiere JavaScript externo ni API de IA. La licencia de las fuentes incluidas se distribuye con el código. No se distribuye el ejecutable FFmpeg; el usuario lo instala según su sistema.

### 8.2 Decisiones de librerías

| Alternativa | Decisión | Motivo / límite |
|---|---|---|
| FastAPI + Uvicorn | Seleccionada | API sencilla validable; sirve HTML estático y peticiones a motor |
| Pillow | Seleccionada | Rasterización de fuentes, máscaras, filtros, composición y redimensionado |
| NumPy | Seleccionada | Campos de color, trigonometría, ruido y eliminación de fondo por color |
| FFmpeg externo | Seleccionada | Codificación y paleta GIF sin almacenar todos los fotogramas en RAM |
| FontTools | Seleccionada | Construcción real de archivos TTF editables en el futuro |
| Canvas/WebGL en navegador | Evaluar P1 | Preview más rápido a costa de paridad compleja entre JS/GPU y Python |
| OpenCV / SciPy | Evaluar P1 | Segmentación, operaciones de máscara rápidas y efectos adicionales |
| Skia / Cairo + HarfBuzz | Evaluar P1 | SVG seguro, composición vectorial, shaping complejo y tipografía profesional |
| ModernGL / Blender | Evaluar P2 | GPU, shaders o 3D real; mayor complejidad de instalación y render |
| MoviePy | No necesario en P0 | FFmpeg directo evita capa intermedia; P1 evaluar si añade edición temporal útil |
| React/Vue | No necesario en P0 | HTML/JS ligero para iteración; considerar si crece la complejidad del estado |

Selección basada en las necesidades técnicas/prototipo ejecutado, no en un benchmark exhaustivo de todas las bibliotecas. El producto se puede evolucionar sin cambiar el contrato de configuración/render.

### 8.3 Diseño del loop

Sea T la duración en segundos, f el FPS y N=T×f. Para cada fotograma i, fase p=i/N. Para cualquier frecuencia de k ciclos completos por loop, k es entero.

- Relleno: a(p)=a_min+(a_max−a_min)·[1−cos(2πkp)]/2.
- Flotación: x(p)=x₀+A_x·sin(2πkp); y(p)=y₀+A_y·cos(2πkp).
- Escala, inclinación, color/posición de la luz y partículas: funciones periódicas equivalentes.
- Grano coherente: mapas de ruido fijos combinados con seno y coseno de p, a partir de una semilla fija.

Al evaluar p=0 y p=1, el estado del render es el mismo. No se duplica el fotograma final. La duración real se deriva del FPS y, en GIF, los tiempos se representan en unidades de centésimas; 20 y 25 FPS resultan convenientes para cadencia exacta. La animación no garantiza una transición perceptiva perfecta después de compresión o reproducción en todo hardware.

### 8.4 Rendimiento y recursos

- Fondo calculado en rejilla reducida y escalado al tamaño final para minimizar operaciones de coma flotante por píxel.
- Máscara tipográfica/logo, contorno y halo precalculados por configuración.
- Exportación por streaming RGB a FFmpeg; GIF usa archivo intermedio lossless y segunda pasada, con gasto de disco controlado por límites de dimensiones y duración.
- Previsualización ligera; no intentar renderizar a 4K con cada movimiento del slider.
- Próximo paso: benchmark reproducible de 720p, 1080p y 4K con hardware objetivo; registrar tiempo por fotograma, RAM pico, tamaño de archivo y tiempos de cola.

### 8.5 API MVP

| Método | Ruta | Propósito |
|---|---|---|
| GET | /api/defaults | Configuración y disponibilidad FFmpeg |
| POST | /api/asset/{logo o font} | Subir bytes y devolver ID |
| POST | /api/project/validate | Validar y normalizar config de proyecto antes de abrir |
| POST | /api/frame | Config + fase → JPEG |
| POST | /api/render | Config + formato + flag preview → ID trabajo |
| GET | /api/jobs/{id} | Estado/progreso/error |
| POST | /api/jobs/{id}/cancel | Cancelar |
| GET | /api/jobs/{id}/file | Descarga o visualización |
| GET | /api/font/starter | Retícula inicial y caracteres |
| POST | /api/font/build | Glifos → TTF e ID |
| GET | /api/font/{id} | Descargar TTF |

### 8.6 Datos

Config: source, text, logo_id, font, font_id, dimensiones, FPS, duración, scale, tracking, posición, colores, intensidades, ciclos, seed. Esquema de proyecto serializable. Trabajo: id, status, progress, format, preview, output; estados queued/rendering/done/error/cancelled. Los estados de trabajos son en memoria; los archivos permanecen en disco hasta limpieza manual. P1: persistencia SQLite, manifest de recursos, gestión de caducidad/cuotas.

## 9. Requisitos no funcionales

| Área | P0 | Objetivo P1 / aceptación |
|---|---|---|
| Seguridad | Localhost, validación de IDs, tipos, rangos, tamaño, rechazo de origen externo | Revisión de fuentes/imágenes no confiables, aislamiento de codificador, cuotas/limpieza |
| Privacidad | Sin envío a servicios externos en ejecución | Política de tratamiento y retención si se convierte en SaaS |
| Calidad visual | Mantener relación de aspecto; fotograma periódico exacto | Validar color, contraste y aliasing en pantalla LED |
| Rendimiento | Límites de carga; ejecución asíncrona y progreso | Preview estático P95 ≤ 1 s en hardware de referencia; export 1080p 6 s/30 FPS ≤ 60 s como objetivo a medir |
| Fiabilidad | Errores explícitos y cancelación | Cierre limpio, reintento, restauración de cola y fallos de disco |
| Accesibilidad | Etiquetas, navegación mediante teclado, contraste de UI | Auditoría WCAG, revisión de controles y modal |
| Usabilidad | Presets y edición en paneles | Usuarios consiguen completar flujo sin tutorial |
| Portabilidad | Python 3.10+ y FFmpeg, sin cloud | Pruebas Linux, Windows y macOS; empaquetado con lanzador |
| Derechos | Usuario responsable de recursos que importa; licencia DejaVu incluida | Registro de licencias de fuentes/presets, mecanismos de consentimiento en cloud |
| Seguridad visual | Sin estrobo deliberado; intensidad controlable | Análisis de flashes y contrastes, guía de uso responsable en pantallas grandes |

No publicar el servidor actual en internet: no incluye autenticación, aislamiento multiusuario, gestión de permisos ni protección exhaustiva frente a archivos maliciosos.

## 10. Validación y Definition of Done

### Evidencia disponible en el prototipo

| ID | Prueba automatizada | Resultado |
|---|---|---|
| T01 | Igualdad exacta de frame(0) y frame(1), diferencia en fase intermedia y paso de unión acotado | PASÓ |
| T02 | API HTML y JPEG 640×360; dimensión impar rechazada; host externo rechazado | PASÓ |
| T03 | Carga de PNG transparente, render de logo, cambio de glifo, compilación TTF, lectura cmap y uso en render | PASÓ |
| T04 | Exportar MP4 y GIF 640×360, 2 s, 10 FPS; ffprobe verifica H.264, 20 fotogramas; GIF 20 fotogramas y loop infinito | PASÓ |
| T05 | Cancelar render activo/pendiente | PASÓ |
| T06 | Validación sintáctica Python y JavaScript | PASÓ |
| T07 | Inspección visual de fotograma de prueba producido por el motor | REALIZADA |
| T08 | Navegación real en navegador, modal con teclado, guardado/recarga, interacción de todos los controles | PENDIENTE: Chromium binario no disponible en el entorno de ejecución |
| T09 | Full HD/4K, pruebas largas, rendimiento en los tres sistemas operativos y reproducción LED real | PENDIENTE |

Pruebas reproducibles: `python -m unittest -v test_studio.py`. Las verificaciones de API/archivo no sustituyen el pilotaje visual ni anuncian un producto terminado para uso profesional sin supervisión.

### Piloto recomendado

1. Cinco artistas o técnicos preparan un loop a partir de su logo; observar sin asistencia su tiempo y dificultades.
2. Ensayo con pantalla/proyector real: 720p / 1080p, fondo oscuro, alto contraste, diferentes tipos de logo y brillo del equipo.
3. Reproducir el ciclo repetido durante al menos 30 segundos en reproductor objetivo. Verificar continuidad perceptiva, pixelado, legibilidad y niveles de luz.
4. Comparar diseños con resultado anterior del usuario; preguntar por calidad, tiempo ahorrado y disposición a pagar.
5. Revisión especial de fuentes: verificar la utilidad del editor pixelado frente a importar TTF. Si la mayoría usa importación, priorizar el núcleo de animación y no el editor vectorial de fuentes.

### Definition of Done para MVP comercial

- T01–T09 aprobadas para resoluciones y SO declarados oficialmente.
- Guía de inicio de ≤ 5 pasos, instalación reproducible y mensajes de error comprensibles.
- Al menos cinco logos con transparencias, JPEG con colores planos, cuatro fuentes y cinco estilos probados.
- 20 renders consecutivos bajo carga normal, sin corrupción y con limpieza de temporales.
- Criterios de rendimiento medidos y documentados, cancelación verificada durante render y codificación.
- Piloto positivo con evidencias de calidad y demanda; términos de licencia y seguridad revisados.

## 11. Roadmap orientativo

Calendario propuesto para un desarrollador con apoyo de diseño/QA; no es compromiso de entrega.

| Etapa | Alcance | Gate |
|---|---|---|
| 0 · prototipo (actual) | Motor, UI, presets, logo/texto, glifos, export | Pruebas API y archivos |
| 1 · 2 semanas | Pruebas navegador/SO, empaquetado, mejoras de latencia, presets, guardado/reapertura, pruebas LED | Piloto con 5 usuarios |
| 2 · 2–4 semanas | SVG seguro, capas, más estilos, perfiles de salida, gestión robusta de trabajos | Renders profesionales repetibles |
| 3 · 4–6 semanas | Editor Bézier/kerning según demanda; timeline/keyframes; lote y CLI ampliado | Usuarios avanzados consiguen valor |
| 4 · según tracción | Instalador comercial, actualización automática, SaaS o cuentas, biblioteca colaborativa | Métrica de retención y disposición a pagar |

Épicas de backlog: E1 identidad y composición; E2 motor y efectos; E3 experiencia y previsualización; E4 exportación y producción; E5 creación tipográfica; E6 proyectos/portabilidad; E7 QA/seguridad/distribución.

## 12. Estrategia de negocio (hipótesis)

En lugar de competir como editor de vídeo generalista, posicionar el producto como **logo motion / stage visual creator** especializado. El caso de uso se extiende a pantallas de conciertos, clubes, presentaciones y activaciones de marca. Validar primero un problema frecuente y pagado.

| Oferta hipotética | Valor | Modelo a experimentar |
|---|---|---|
| Starter | Estilos básicos, texto y logo, salida HD | Acceso gratuito limitado o licencia inicial |
| Artist | HD/Full HD/4K, proyectos y estilos avanzados | Licencia individual o suscripción |
| Studio/VJ | Lote, presets de marca, formatos alpha, perfiles LED, tipografías avanzadas | Licencia profesional |
| Servicio asistido | Preparación de visuales personalizados de un evento | Precio por proyecto |

No fijar precio definitivo sin entrevistas y pruebas de compra. Medir: frecuencia de eventos, costo actual de producir visuales, tiempo evitado, precio aceptable, formatos requeridos y necesidad real de crear tipografías.

## 13. Riesgos y decisiones abiertas

| Riesgo / decisión | Mitigación |
|---|---|
| La idea más atractiva no es la de uso más frecuente (font studio vs. loops) | Medir uso separado antes de invertir en Bézier/kerning |
| Diferencias entre preview y salida final | Motor único, aviso de resolución y pruebas de comparación |
| JPEG con fondo complejo no produce contorno del texto | Recomendar logo transparente; implementar segmentación y SVG seguro como P1/P2 |
| GIF con banding, pérdida de tonos o cadencia no uniforme | Paleta global; empujar MP4 para LED; ofrecer FPS compatibles con centésimas |
| 4K en CPU se vuelve lento | Reducir campo de color, limitar carga, benchmark y GPU si se justifica |
| Reproductor reinicia MP4 con pausa observable | Probar software objetivo; reproducción en loop sin gap depende del equipo |
| Gestión de recursos y datos locales | Exportar JSON portable, limpieza manual documentada; persistent jobs y limpieza automática en P1 |
| Interpretación de logo y tipografía protegida | Importar solo material del usuario autorizado, evitar reconstruir automáticamente fuentes o marcas protegidas |
| Riesgo de hacer un producto muy técnico | Preset→preview→export como ruta corta; controles avanzados colapsados |

Preguntas para discovery: ¿la mayoría usa PNG transparente o archivos vectoriales? ¿Necesita pantalla exclusivamente de fondo o múltiples capas? ¿Qué software opera el LED y qué codecs acepta? ¿Qué resolución/aspect ratio solicita cada venue? ¿La personalización se hace antes del concierto o en directo? ¿Qué parte del proceso se repite y cuánto cuesta? ¿Cuántas veces al año compra/encarga visuales el usuario?

## 14. Entregable actual y decisiones tomadas

Se entrega un proyecto ejecutable de Python con frontend HTML, API, motor de renderizado, Font Studio real, CLI y pruebas. Se eligió una aplicación **local-first** para reducir infraestructura y preservar archivos de identidad; no se ha desplegado un SaaS ni se ha probado la interfaz en un navegador real de este entorno. Se utilizó el nombre y concepto de Nacho Quirarte como ejemplo de texto editable, no la imagen de referencia exacta; se prefirió permitir la importación de cualquier identidad.

El editor de fuente es pixel/vector por retículas, no una herramienta de diseño Bézier profesional; las imágenes complejas no se segmentan automáticamente. Los límites de exportación y carga son deliberados para proteger el equipo durante el piloto. La exportación a 4K está habilitada por configuración, pero los resultados de rendimiento y la compatibilidad de escenario siguen pendientes de validación.
