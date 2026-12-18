# Seven7Him · Registro de desarrollo

**Actualización del 18 de diciembre de 2026.** Tras la revisión personal se autorizó regenerar el instalador con los ajustes de los buscadores y del fin de reproducción. El registro más reciente figura en la sección 7. Las verificaciones que requieren hardware adicional o sesiones prolongadas se enumeran al final.

## Alcance y estado del trabajo

El 18 de diciembre de 2026 se retomó la modernización sobre el proyecto 4.0.1 existente. Se revisaron el documento de requisitos completo, las dos referencias, los módulos y los cambios locales de Git. Se mantienen las correcciones previas de audio e Inno Setup 7, las bajas manuales de duplicados instrumentales 036 y 402 y los registros del usuario. En esa etapa se mantuvo el instalador anterior. La solicitud posterior autorizó generar uno nuevo con la misma versión. Se mantienen las restricciones de publicación y de cambios en Git.

## 1. Integración y comprobaciones iniciales

- [x] Verificar dependencias de JavaScript con `npm ls --depth=0`. No faltaron paquetes directos.
- [x] Integrar la bienvenida y los temas, la biblioteca central, las carpetas reales, las listas, el minirreproductor, la búsqueda, la virtualización y el modo de bajo consumo.
- [x] Integrar SQLite, observación de carpetas, previsualizaciones y recuperación de unidades desconectadas.
- [x] Probar las dos colecciones completas y la desconexión simulada en Rust. El ensayo independiente de 10.000 archivos temporales midió 461,90 ms para indexar y 6,80 ms para verificar sin cambios. Incluyendo creación y serialización de la respuesta se obtuvieron 633,83 y 261,39 ms. Se excluyen creación y limpieza de archivos de prueba.

## 2. Verificaciones de interfaz con perfil aislado

- [x] Separar el acceso al índice del inicio de observadores. En dos aperturas correctas se midieron 68 y 44 ms desde el clic en Biblioteca con la aplicación iniciada. Durante otras ejecuciones se observaron esperas en el arranque, que se investigan por separado. Los tiempos de apertura no incluyen el arranque de Tauri.
- [x] Confirmar en WebView2 los temas y la persistencia entre aperturas. Recorrer carpetas y subcarpetas, probar títulos largos y la consulta «conkistadores». Recuperar filtro, vista y desplazamiento de 3.075 píxeles al regresar. Probar Ctrl + rueda y los diez criterios de orden en el modelo.
- [x] Comprobar ventanas de 820 × 560, 1366 × 768, 1600 × 900, 1920 × 1080 y 2560 × 1440 sin desbordamiento horizontal en el recorrido. En Full HD hubo 4, 6, 8 y 1 columnas. La vista mediana montó 36 tarjetas de los 613 MP3. También se comprobaron cabecera y minirreproductor con zoom del motor web al 125 % y 150 %.
- [x] Probar caché. Las cinco vistas de fondos ocuparon 41,5 KB. Al limpiar quedó en cero. Generarlas tomó 1.508 ms y volver a mostrarlas 36 ms, con las cinco duraciones visibles.
- [x] Probar video, 088 instrumental, 088 cantado y regreso a video, con dos ventanas WebView2. Se observaron el título y dos diapositivas correctas a los 13,64 s y 39,49 s. El video terminó sin avance automático. Se probaron pausa, reanudación, salto a 8 s, favoritos, listas, búsqueda, navegación y cambio de tema durante la reproducción.

## 3. Control y rendimiento

- [x] Probar el motor en bucle local con puertos aislados. PIN rechazado y aceptado, estado, entrega única de comando y desconexión.
- [x] Medir el recorrido de 34 desplazamientos por modo en 1366 × 768, durante el 088. Las mediciones de CPU, memoria privada y GPU se detallan al final.
- [x] Regenerar la edición portátil y revisar los recursos con `node Crear-Instalador.cjs --revisar`.
- [x] Comprobar de nuevo los tiempos al arrancar, cerrar las pruebas de WebView2 y retirar el ejemplo temporal de captura.
- [x] Completar pruebas finales, compilación sin instalador y documentación de límites.

## Informe técnico de esta etapa

### Interfaz y reproducción

- El selector de la cabecera cambia entre el tema oscuro predeterminado y el claro. Se usan las dos paletas solicitadas y se recupera la elección antes del montaje de React. El logotipo, el título y el pentagrama originales se conservan en la bienvenida. El pentagrama también sigue en Fondos. Las demás pantallas usan superficies uniformes.
- Biblioteca ocupa el área central. En el inicio aparecen las carpetas propias del equipo, sin una sección de recientes. Se puede agregar con el selector nativo o desde el menú de tres puntos de la biblioteca mediante «Vincular por ruta». El menú de cada carpeta permite personalizar el nombre visual, color e icono, fijarla, actualizar, abrir en Windows y desvincular. Estas preferencias se guardan sin renombrar el directorio. Las ubicaciones automáticas de Biblioteca y carpetas.txt se conservan para compatibilidad.
- El explorador muestra la ruta interactiva, los filtros, la búsqueda global o por carpeta y la carpeta de origen. Conserva por carpeta la vista y el orden. Durante la sesión recuerda los filtros, la búsqueda y el desplazamiento. Tiene tres tamaños de cuadrícula y una lista, seleccionables por menú y Ctrl + rueda. Los diez criterios de orden usan comparación natural en español. La búsqueda normaliza tildes, tolera errores y palabras omitidas, cancela solicitudes anteriores y publica lotes.
- El minirreproductor controla el elemento activo mientras se navega. Incluye retorno al reproductor, avance y retroceso de lista, pausa, búsqueda por tiempo, volumen y silencio. En el reproductor principal se muestran sus propios controles. El botón + actúa sobre la lista activa y el menú permite elegir otra. El avance automático requiere «Reproducir lista».
- La proyección recibe solo la presentación o el video silenciado coordinado con el operador. Se mantienen el ajuste de letra, los tiempos originales del catálogo, los fondos, la ventana de pantalla completa y el modo de cambio de versión con confirmación. El control remoto conserva el flujo de QR y PIN, y adopta el tema del operador tras conectarse.

### Rendimiento y almacenamiento

- En Windows la biblioteca usa `%LOCALAPPDATA%\Seven7Him\multimedia.sqlite3` para las rutas, los identificadores, la jerarquía, los tipos, los tamaños y las fechas. El nombre se deriva de la ruta y la disponibilidad se calcula al comprobar la unidad. Se sigue leyendo `biblioteca.json`. El identificador inicial usa el hash de la ruta, compatible con las listas anteriores. Localizar una raíz conserva los identificadores del índice. Si la unidad se desconecta se conservan los registros.
- La lectura inicial se separa de la verificación. Rust procesa los directorios en otro hilo, recibe eventos de Windows y revisa por lotes los cambios ocurridos con la aplicación cerrada. La actualización manual permite comprobar una carpeta o toda la biblioteca. La aplicación usa el protocolo de recursos con permisos por archivo para leer los medios desde su ubicación.
- Las duraciones y las imágenes WebP se guardan por identificador en IndexedDB del perfil de WebView2, con una clave de tamaño y modificación. La caché limita los datos de imágenes a 96 MiB y expulsa primero las menos usadas. El tamaño físico de la base incluye otros metadatos. La caché se consulta y limpia desde Biblioteca o Herramientas. Los videos se examinan mediante el decodificador del sistema y se prueban otros fotogramas si el inicial es oscuro. Se buscan portadas de audio en la cabecera de hasta 512 KiB o en cover o folder JPG o PNG junto al audio. Si no se consigue una portada se muestra un icono.
- Solo se montan las filas visibles y un margen. Se usa una tarea de previsualización a la vez, con cancelación al salir. Se libera cada URL temporal. Las duraciones se completan progresivamente y la ordenación por duración suma las conocidas para las carpetas. Durante la reproducción se ralentizan las miniaturas, se detienen las mediciones masivas y se reduce la frecuencia del sondeo.
- Herramientas permite activar «Modo de bajo consumo». Fuerza la lista compacta, reutiliza miniaturas guardadas, suspende la generación de nuevas y reduce efectos. Al desactivarlo se recupera la vista elegida. Los archivos reproducidos y la resolución de proyección se mantienen.
- Se añadieron dos dependencias directas de Rust. `rusqlite` 0.37 incluye SQLite mediante la opción bundled. `notify` 8.2 vigila los cambios de carpetas. No se requiere instalar un servidor de base de datos, FFmpeg ni otro programa para generar miniaturas. No se agregaron dependencias de ejecución de JavaScript.

### Archivos de modernización

| Archivos | Cambios |
| --- | --- |
| `index.html`, `src/style.css`, `src/Shell.jsx` | Temas, arranque, bienvenida, cabecera, controles y minirreproductor |
| `src/main.jsx` | Integración de la biblioteca, navegación, reproducción, fondos, listas, favoritos y estado del remoto |
| `src/library/Library.jsx`, `src/library/library.css`, `src/library/Artwork.jsx` | Explorador, virtualización, iconos, menús y diálogos |
| `src/library/model.js`, `src/library/previews.js`, `src/library/useCatalogue.js` | Jerarquía, búsqueda, orden, miniaturas, caché y actualización del índice |
| `src-tauri/src/catalogue.rs`, `src-tauri/src/library.rs`, `src-tauri/src/main.rs` | SQLite, vigilancia y acceso a medios y fondos en Tauri |
| `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` | Dependencias nativas |
| `src-tauri/build.rs` | Solo formato estándar de Rust |
| `src-tauri/motor/folders.cjs`, `src-tauri/motor/server.cjs` | Compatibilidad de carpetas para la edición portátil y el motor local |
| `mobile.template`, `src/mobile.js` | Temas del teléfono |
| `src-tauri/Himnario.html`, `src-tauri/motor/mobile.html` | Salidas regeneradas de la edición portátil y del control |
| `package.json`, `tests/library.test.mjs`, `tests/remote.test.mjs` | Integración de pruebas nuevas con las de audio existentes |
| `PROGRESO_DESARROLLO.md` | Seguimiento, pruebas y limitaciones |

Los scripts de instalación y reconocimiento de MP3, el informe de verificación anterior y el instalador anterior pertenecen al trabajo previo. El instalador de aquella primera etapa se había generado antes de la modernización.

## 4. Seguimiento del arranque y de la integración

- [x] Desde la interfaz se vinculó por ruta una carpeta temporal con coma, tilde y ñ, se modificó su alias, color e icono, se fijó al inicio y se desvinculó. También se comprobó que el fondo del operador queda en pausa al navegar mientras la proyección conserva la presentación.
- [x] Se reprodujo la demora de arranque en el ensayo con ventanas ocultas. En una ejecución Rust preparó el índice en unos 17 ms pero WebView2 siguió esperando. Se cambió el envío de los índices a un canal de Tauri en fragmentos de hasta 4.000 bytes de JSON por mensaje, sin cortar caracteres UTF-8. El cliente solo aplica la respuesta completa.
- [x] Con el cambio y el motor local iniciado se probaron tres arranques consecutivos. La biblioteca mostró las carpetas con el índice existente y recuperó las cinco miniaturas. El sondeo cada 90 ms midió 94, 93 y 94 ms desde el clic. Otra ejecución midió 43 ms con un intervalo de sondeo más corto. Estos resultados no aíslan el efecto individual de cada cambio ni garantizan un tiempo de inicio en otros equipos.
- [x] Tras ese cambio se volvió a reproducir el MP4, se buscó y se pasó al 088 instrumental y cantado. El visor proyectado mostró las diapositivas esperadas en los segundos 13,63 y 40,56. Se volvió al video y terminó sin iniciar otro.
- [x] Se retiró el ejemplo de captura temporal. Las pruebas de escritorio utilizaron perfiles de ensayo distintos de la configuración real del usuario.

## Mediciones de desarrollo

Se muestreó el proceso del ensayo con sus procesos WebView2 en Windows, con 8 procesadores lógicos. Se mantuvieron la reproducción y la segunda ventana durante dos pasadas de unos 12 segundos. Cada pasada recorrió 34 posiciones de la misma carpeta. Las cifras son promedios de cinco muestras por modo. Se midió CPU normalizada al equipo, memoria privada agregada de los procesos y el mayor porcentaje entre los motores GPU de esos procesos en cada muestra. La memoria privada no equivale a RAM residente exclusiva y el indicador de GPU no representa la carga total de la tarjeta.

| Modo | CPU | Memoria privada | Motor de GPU más activo |
| --- | ---: | ---: | ---: |
| Normal con iconos pequeños | 4,16 % | 702,1 MiB | 15,4 % |
| Bajo consumo con lista | 2,32 % | 651,1 MiB | 14,0 % |

Son observaciones de una ejecución en desarrollo anterior al último ajuste del fondo y del transporte del índice. La pasada normal fue primero y la caché pudo beneficiar a la segunda. El consumo varía con el video, las ventanas y el equipo. El pico de memoria privada observado durante el cambio de contenido fue 741 MiB. No se midió una versión anterior completa en condiciones idénticas. Las comparaciones entre índice inicial y verificación, entre generación y reutilización de imágenes y entre modos sí se hicieron en el mismo equipo. Estas muestras no prueban estabilidad durante horas.

## 5. Comprobaciones finales

- [x] `npm test` completó la compilación Vite y ocho pruebas. Se ejecutó además la variante con `SEVEN_TEST_MOTOR=1` y el node.exe del proyecto, con nueve pruebas correctas en total. Se compararon bytes de las 613 pistas cantadas y las 613 instrumentales contra sus archivos en desarrollo, vista previa y motor local. Se incluyeron rangos adicionales para nombres con coma, la ruta histórica del 088 y los números 002, 088, 098 y 123. Es una comprobación de lectura parcial de todas las pistas, sin audición integral de cada una.
- [x] La prueba JavaScript con datos sintéticos de 10.000 registros creó el árbol en 36 ms. La consulta «jesus» dio los primeros resultados a los 163 ms y completó las 10.000 coincidencias a los 463 ms, con espera inicial de 150 ms. También pasó la cancelación de una búsqueda anterior.
- [x] `cargo test --manifest-path src-tauri/Cargo.toml --locked --bin seven7him -- --include-ignored --nocapture` ejecutó las cuatro pruebas de Rust. En la última ejecución concurrente con compilación, indexar 10.000 archivos vacíos tardó 583,75 ms y verificar sin cambios 8,44 ms. Los totales incluyendo instantánea y serialización fueron 758,32 ms y 185,23 ms. Los archivos vacíos miden la indexación y no el coste de decodificar 10.000 videos.
- [x] `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check` y `cargo clippy --locked --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` pasaron sin errores. Se normalizó el formato de una función en build.rs sin modificar su comportamiento.
- [x] `npm run portable` regeneró el HTML local y móvil. Con el perfil aislado, el motor devolvió 618 medios, correspondientes a los cinco fondos y 613 MP3, y respondió correctamente a una petición de 128 bytes del 088. La revisión de recursos de Inno Setup contabilizó 4.051.265.751 bytes.
- [x] `npm run tauri build -- --no-bundle --ci -- --locked` produjo `src-tauri/target/release/seven7him.exe`. Se conserva la versión 4.0.1. El instalador preexistente conserva tamaño y fecha, 3.994.888.906 bytes del 18 de diciembre a las 00:15:07. No se generó un instalador nuevo, ni se hizo commit ni push.
- [x] `cargo build --manifest-path src-tauri/Cargo.toml --locked` completó la compilación de desarrollo. `git diff --check` pasó y no quedaron procesos escuchando en los puertos 5173 y 41734 al finalizar las pruebas.
- [x] La revisión de Git muestra intactos el catálogo, los fondos y los cantados. En Instrumentales solo figuran las dos bajas manuales que ya existían. No se cambió el contenido de los archivos multimedia ni los tiempos.

## Límites y comprobaciones en el equipo de uso

- [ ] Probar con un proyector físico, dos pantallas con escalas distintas y cambios reales de DPI de Windows. Las pruebas automatizadas usaron ventanas de WebView2 en el mismo equipo y zoom del navegador.
- [ ] Emparejar un teléfono físico escaneando el QR y manejar la sesión por Wi-Fi. Se probó el protocolo en bucle local sin abrir la sesión de prueba a otros equipos.
- [ ] Confirmar la desconexión y reconexión de una memoria USB física, el selector nativo interactivo y el botón que abre el Explorador. La simulación de desconexión y la vinculación por ruta se ensayaron con carpetas de prueba.
- [ ] Realizar una sesión prolongada en hardware de iglesia, con diferentes formatos de karaoke y portadas. El soporte de reproducción y de captura depende de los códecs disponibles en WebView2 y Windows. En bajo consumo se conservan las miniaturas existentes y las duraciones nuevas se obtienen con la reproducción detenida. En la edición HTML portátil se usa el escaneo del motor local. SQLite y la vigilancia de Windows corresponden a la aplicación Tauri.
- [ ] Revisar el arranque en el equipo real. Se observaron tiempos variables de inicio del proceso WebView2 en el entorno de prueba. La compilación web avisa de un bloque JavaScript de unos 2,47 MB minificado debido al catálogo, código y medios integrados en la edición portátil. La compilación finalizó correctamente.
- [ ] Validar en un equipo de destino la instalación de la compilación regenerada.

## Cómo probar la aplicación

En la terminal de Visual Studio Code, desde la raíz de este proyecto, ejecutar `npm run tauri dev`. En PowerShell se puede usar `npm.cmd run tauri dev` si la política del equipo impide ejecutar npm.ps1. La primera compilación de desarrollo puede tardar. Para cerrar, salir de la aplicación y detener el comando con Ctrl + C si continúa activo.

Para revisar el flujo principal, elegir el himno 088, abrir Biblioteca, cambiar el tema y volver al reproductor desde el título inferior. Después vincular una carpeta propia, revisar los tamaños con Ctrl + rueda, usar el botón + y verificar la lista activa. El modo de bajo consumo y la limpieza de caché están en Herramientas. La primera indexación real puede requerir más tiempo que una reapertura.

## 6. Corrección del buscador y regeneración solicitada

- [x] Se corrigió la prioridad de la regla de foco en `src/style.css`. El campo de búsqueda conserva la escritura inmediata sin el rectángulo dorado interior. El borde exterior indica el foco en gris. Se unificó el mismo comportamiento en `src/library/library.css` para la biblioteca y el explorador de carpetas. La lupa, el botón y los indicadores de teclado de los demás controles se mantienen.
- [x] Pasaron las ocho pruebas de `npm test`. Se revisaron los seis buscadores en modo claro y oscuro con la compilación web de producción en WebView2. Se comprobó el elemento activo y se simularon los estados de foco de CSS en la ventana de ensayo oculta, que carece de foco de escritorio. Se verificaron la escritura y la búsqueda del 088 en Inicio, Buscar y Catálogo.
- [x] Se ejecutó `Generar-Instalador.cmd --sin-pausa` con Tauri sin empaquetado y con Inno Setup 7.1.1. Se mantuvo la versión 4.0.1.
- [x] Se generó un solo archivo `Instalador-Seven7Him-4.0.1/Seven7Him-4.0.1-x64.exe` de 3.995.573.066 bytes. El margen hasta el límite del script es de 204.426.934 bytes.
- [x] Se compararon directamente los 613 MP3 cantados, los 613 instrumentales y los cinco fondos MP4 dentro del EXE. Los 1.231 archivos coincidieron byte a byte con sus originales. SHA-256 de la compilación de las 02:18 `C67BADAF662522BEDCBD6B896952D2FEA9945B0B57B91398FD12FCB6F216B247`.
La compilación anterior de las 02:18 se comprobó sin instalarla.

## 7. Detener y cerrar la reproducción

- [x] En `src/Shell.jsx` y `src/style.css` se añadió el botón X junto al volumen del minirreproductor. En `src/main.jsx` también se añadió al reproductor de himnos y al de archivos externos.
- [x] La pausa conserva la pista y su posición. La X detiene el medio, cancela la apertura pendiente de otra pista, desactiva el avance y libera la selección. La proyección regresa a la bienvenida estática sin perder las preferencias de fondos. Al navegar se mantienen la sección actual y las listas guardadas.
- [x] Al terminar una pista solo se avanza si se activó «Reproducir lista» y existe un siguiente elemento. Al finalizar el último se limpia la selección. Que un himno figure en una lista guardada no inicia la secuencia al elegirlo individualmente.
- [x] Pasaron las ocho pruebas de `npm test`. En dos ventanas de WebView2 con perfil aislado se reprodujo el himno 120 y se avanzó cerca del final para que el motor emitiera el evento real de fin. Se comprobó el cierre automático tanto en Inicio como en el reproductor. Se verificaron también el cierre manual en pausa, la X durante el 088 en Biblioteca y el cierre manual y automático de video.
- [x] Se comprobó el estado de la segunda ventana tras solicitar de nuevo la presentación. No quedaron título, letra ni fotograma del archivo anterior. Se probó la cancelación de una lista y, en otra ejecución, el avance 120 → 088 → video y el cierre final. Se conservaron los tres elementos de la lista. La barra y la X se revisaron a 1366 × 768 y 820 × 560.

- [x] El 18 de diciembre a las 02:32 se regeneró `Instalador-Seven7Him-4.0.1/Seven7Him-4.0.1-x64.exe` con `Generar-Instalador.cmd` e Inno Setup 7.1.1. El archivo único ocupa 3.995.573.408 bytes. SHA-256 `D1AFF8B2A4584D64EAD1B6E2AC3A5F420A77F6311F3DD05FF6114997697B0989`. Dentro del EXE se verificaron los 1.226 MP3 y los cinco fondos MP4 frente a los originales con coincidencia completa. No se realizó una instalación de esta compilación en el equipo del usuario.
