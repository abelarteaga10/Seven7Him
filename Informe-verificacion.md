# Verificación de Seven7Him 4.0.1 para Windows x64

## Instalador actual del 18 de diciembre de 2026 a las 02:32

`Instalador-Seven7Him-4.0.1/Seven7Him-4.0.1-x64.exe` incluye el botón «Detener y cerrar», el cierre automático y el avance de las listas activas. Ocupa 3.995.573.408 bytes y su SHA-256 es `D1AFF8B2A4584D64EAD1B6E2AC3A5F420A77F6311F3DD05FF6114997697B0989`. Se verificaron directamente en el instalador los 613 MP3 cantados, los 613 instrumentales y los cinco fondos MP4. Todos coincidieron byte a byte con sus originales. Las pruebas de reproducción de esta compilación se hicieron en WebView2, sin instalar el paquete. Véase la sección 7 de [PROGRESO_DESARROLLO.md](./PROGRESO_DESARROLLO.md).

## Compilación anterior del 18 de diciembre de 2026 a las 02:18

`Instalador-Seven7Him-4.0.1/Seven7Him-4.0.1-x64.exe` incluye la nueva biblioteca y el foco neutro de los buscadores. Pesa 3.995.573.066 bytes y su SHA-256 es `C67BADAF662522BEDCBD6B896952D2FEA9945B0B57B91398FD12FCB6F216B247`. Los 1.226 MP3 y los cinco fondos MP4 empaquetados se compararon byte a byte con los originales y todos coincidieron. Esta compilación fue sustituida por la de las 02:32. Más detalles en [PROGRESO_DESARROLLO.md](./PROGRESO_DESARROLLO.md).

## Antecedentes del instalador anterior

Pruebas del 18 de diciembre de 2026 en Windows 10 Pro con WebView2 y el instalador compilado con Inno Setup 7.1.1.

### Resultado de las pruebas anteriores

- Las carpetas `audio` e `Instrumentales` contienen un MP3 por cada número del 001 al 613. Hay 139 nombres con comas en los cantados y 138 en los instrumentales. El 036 y el 402 tienen una sola pista instrumental cada uno.
- Los 613 registros de `src/catalog.json` conservan su contenido íntegro, incluida la sincronización de las diapositivas.
- Las peticiones por rangos a Vite en desarrollo, a Vite Preview y al motor instalado devolvieron los mismos bytes que los originales. También se comprobaron los nombres con comas codificadas como `%2C`.
- La prueba de integración en WebView2 accedió a los 1.226 MP3 por el protocolo de recursos de Tauri y cargó los cinco fondos MP4. Reprodujo las dos versiones de 002, 088, 098 y 123 y avanzó al segundo 40 en cada caso, tanto en desarrollo como con los recursos instalados.
- FFprobe identificó 613 cantados a 192 kb/s y 613 instrumentales a 128 kb/s. La decodificación estricta con FFmpeg terminó sin errores en 1.225 archivos. La excepción es el cantado 411.
- El instalador `Seven7Him-4.0.1-x64.exe` pesa 3.994.888.906 bytes. Su SHA-256 es `323D67859219650196C2683D64AFAB80517B4694D6333CCE036CD6B38576E14B`. La instalación silenciosa en una carpeta temporal con espacios, coma y tilde terminó con código 0. Los 1.241 archivos de aplicación y contenido coincidieron por SHA-256 con sus fuentes.
- Se inició el ejecutable instalado y se comprobó que usaba su propio motor. En el mismo equipo se probó la página móvil, el acceso por PIN, la lectura del estado, el envío de un comando y el cierre de sesión. Quedan por probar un teléfono físico en la red Wi-Fi, la salida por un proyector real y la escucha del audio por altavoces.
- La desinstalación de prueba terminó con código 0 y eliminó el registro de la aplicación y todos los MP3 de la copia temporal. El desinstalador conserva `carpetas.txt` para proteger las rutas que añada el usuario.

## Cantado 411 · Bajo sus alas

El original `411 Bajo sus alas.mp3` presenta una cabecera de trama MP3 no válida cerca de 3 min 05 s. FFmpeg en modo estricto informó de un error y en modo normal llegó hasta 3 min 49 s aproximadamente. WebView2 reprodujo el tramo de 3 min 02 s a 3 min 08 s sin detenerse ni indicar error. Puede haber un defecto audible breve. Conviene escuchar ese punto antes de usar el himno en público. El archivo instalado es idéntico al original.

## Duración de 23 instrumentales

En estas pistas, FFprobe informa de una duración que difiere de la música decodificada en unos 20 segundos. La columna de audio decodificado recoge el tiempo final al procesar toda la pista con FFmpeg. El tiempo real de estas 23 pistas está a menos de 3 segundos de la referencia del catálogo. En 006 y 007 se comprobó que WebView2 también muestra la duración declarada inicialmente. Esto puede afectar al indicador de duración y a la búsqueda por posición. Se mantuvieron intactos los MP3 y los tiempos de las letras.

Todas las duraciones se expresan en segundos.

| MP3 instrumental | Catálogo | FFprobe | Audio decodificado |
|---|---:|---:|---:|
| 006 - Hosanna.mp3 | 74,397 | 93,544 | 73,510 |
| 007 - Oh Dios, mi soberano Rey.mp3 | 89,809 | 69,016 | 89,105 |
| 018 - Load al Padre.mp3 | 92,056 | 72,098 | 92,187 |
| 040 - Shalom.mp3 | 90,906 | 70,583 | 90,672 |
| 043 - Agua de vida.mp3 | 68,180 | 88,033 | 67,998 |
| 054 - Tan bueno es Dios.mp3 | 71,523 | 90,619 | 70,584 |
| 125 - Infinito amor de Cristo.mp3 | 88,398 | 67,344 | 87,433 |
| 130 - Cristo, Cristo, Cristo.mp3 | 88,242 | 67,657 | 87,746 |
| 146 - Ni en la tierra.mp3 | 93,309 | 72,620 | 92,710 |
| 151 - Por eso lo amo.mp3 | 72,150 | 92,186 | 72,151 |
| 152 - A ti, Jesus.mp3 | 73,038 | 92,238 | 72,204 |
| 228 - Me buscareis y me hallareis.mp3 | 70,217 | 89,992 | 69,957 |
| 345 - Canta y tus penas se iran.mp3 | 71,105 | 90,619 | 70,584 |
| 354 - Voy caminando.mp3 | 70,687 | 90,044 | 70,009 |
| 389 - Conversar con Jesucristo.mp3 | 70,113 | 90,044 | 70,009 |
| 428 - Su oveja soy.mp3 | 68,441 | 88,555 | 68,520 |
| 499 - Jesus anduvo por aqui.mp3 | 67,657 | 87,223 | 67,110 |
| 531 - La familia de Dios.mp3 | 89,339 | 68,754 | 88,844 |
| 540 - Ya asoma el sol brillante.mp3 | 93,257 | 72,568 | 92,657 |
| 587 - Te dedicamos, oh Senor.mp3 | 92,264 | 71,053 | 91,142 |
| 594 - Senor, gracias por mi hogar.mp3 | 91,794 | 71,210 | 91,299 |
| 611 - Oh, juventud del Rey.mp3 | 71,262 | 89,992 | 69,957 |
| 612 - Jesus te necesita hoy.mp3 | 93,884 | 73,195 | 93,284 |
