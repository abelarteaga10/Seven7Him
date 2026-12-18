# Seven7Him 4 · Windows x64

## Instalación en Windows

Ejecuta `Seven7Him-4.0.1-x64.exe` y sigue el asistente. El instalador comprueba que Windows tenga Microsoft Edge WebView2 Runtime. Si falta, instala [WebView2 Evergreen](https://developer.microsoft.com/microsoft-edge/webview2/) y vuelve a ejecutar el EXE. Se instala para el usuario actual en `%LOCALAPPDATA%\Programs\Seven7Him` de forma predeterminada. Elige una carpeta propia de la aplicación y evita instalar encima de una copia del proyecto.

Abre Seven7Him desde Inicio. La aplicación utiliza los archivos instalados junto a su ejecutable. Puedes retirar el instalador y reproducir el contenido sin internet. Las carpetas externas que vincules desde Multimedia siguen en su ubicación original. Cierra Seven7Him y espera un minuto antes de actualizar o desinstalar para que el servicio local termine.

Para la edición portátil del proyecto, abre `Abrir.cmd`. Este comando inicia el servicio y abre http://127.0.0.1:41734/ en el navegador. Mantén abierta una sola ventana de operador.

## Inicio y proyección

Busca por número, fragmento de letra o título. Enter reproduce el primer resultado. El catálogo permite filtrar por 18 temas asignados con palabras clave. Para corregir una categoría abre el himno y entra en Herramientas → Personalizar letra → Tema. Los favoritos, listas, preferencias y correcciones se guardan en el perfil local de la aplicación.

En Mis listas escribe un nombre y pulsa Crear lista. Selecciona una para editarla. El botón + de Catálogo o Multimedia añade a esa lista. Puedes mezclar himnos, karaokes y audios. Usa las flechas para ordenar. La antigua Mi lista se importa al primer inicio en el mismo perfil. Solo Reproducir lista inicia el avance automático. Elegir una pista suelta, cambiar de lista o pulsar Detener avance automático cancela el avance. Al final de la lista se detiene. En Fondos, la selección aleatoria viene activada y excluye el fondo anterior. También puedes elegir manualmente. Los cinco videos de naturaleza están en src-tauri/fondos. Se incluyen dos bucles adicionales y la imagen de pentagrama.

En Windows selecciona Extender pantalla. Pulsa Proyectar, arrastra la ventana a la segunda pantalla y haz doble clic para ampliar. Permite ventanas emergentes en el navegador. Las flechas cambian la letra manualmente. Retomar sigue el audio. En Personalizar letra puedes corregir el desfase de cada himno. Los tiempos del catálogo anterior siguen siendo aproximados.

## Control por wifi

Conecta la laptop y el celular a la misma red privada de confianza. En Herramientas → Control desde el celular, elige la IPv4 de la laptop en esa red y pulsa Activar control. Si Windows pide acceso de red para Node.js, selecciona la red privada. Escanea el código QR o escribe la dirección mostrada y luego ingresa el PIN de seis dígitos. El PIN cambia al iniciar otra sesión. Hay un límite de seis intentos erróneos por minuto. Desconectar todos invalida los accesos. La conexión HTTP es local y sin cifrado. Evita redes públicas o redes de invitados que aíslan dispositivos.

El teléfono permite buscar, reproducir, pausar, cambiar la letra, retomar el avance automático, ajustar volumen y fondo, ocultar la letra y gestionar la lista. El sonido sale de la laptop. Si el navegador restringe el primer inicio de audio, pulsa reproducir una vez en la laptop.

## Cantados e instrumentales

En el proyecto, los cantados están en `src-tauri/audio` y las pistas en `src-tauri/Instrumentales`. En la aplicación instalada, ambas carpetas están junto a `seven7him.exe`. Guarda un MP3 por número del 001 al 613 en cada una. Solo se usa el número al comienzo del nombre, como en `088 Oh, aldehuela de Belén.mp3` y `002 - Da gloria al Senor.mp3`. El campo histórico `audio` del catálogo no determina qué archivo se reproduce.

Reinicia o pulsa Multimedia → Actualizar biblioteca e instrumentales. En Herramientas → Modo de audio o Cantado ▾ elige la versión y pulsa Confirmar cambio. Se utiliza la versión cantada cuando falta la pista. Las pistas con introducciones o arreglos diferentes pueden requerir avance manual.

## Biblioteca multimedia

En Multimedia pulsa Agregar carpeta para abrir el selector de Windows. También puedes desplegar Vincular por ruta y pegar la ruta local. Puedes añadir varias ubicaciones. Se guardan en %LOCALAPPDATA%/Seven7Him/biblioteca.json. Desvincular conserva los archivos originales. Vuelve a vincular la misma ubicación para recuperar las entradas de listas. Para tocar un karaoke pulsa el nombre. Para añadirlo a la lista seleccionada pulsa +. Usa Proyectar para enviarlo a la segunda pantalla.

También puedes crear subcarpetas por ministerio dentro de src-tauri/Biblioteca. Para vincular carpetas que ya tienes, abre src-tauri/carpetas.txt y escribe una ruta absoluta por línea, sin comillas. Ejemplo:

    D:\Karaokes\Conquistadores
    D:\Musica\Maranatha Adoracion

En Multimedia pulsa Actualizar. Se recorren también las subcarpetas y se muestran 40 resultados por página. Se conservan rutas y nombres en memoria. Solo se transmite el archivo elegido al reproductor. Se admiten MP4, M4V, WebM, MP3, M4A, WAV y OGG según los códecs del equipo. Para video abre la proyección y selecciona el karaoke. La ventana de proyección se reproduce silenciada para evitar ecos.

## Proyecto para VS Code

Abre la raíz del proyecto. Usa `npm ci` y `npm run tauri dev` con Node.js, Rust MSVC x64, las herramientas C++ y WebView2 instalados. El motor local para Windows x64 ya se incluye en `src-tauri/motor`. Cierra la versión del navegador y espera un minuto antes de cambiar de edición. La primera descarga de dependencias de desarrollo requiere internet.

### Generar el instalador único

1. Instala Inno Setup 7 con el idioma español. El generador busca `ISCC.exe` en las carpetas habituales y en PATH. Si lo instalaste en otra carpeta puedes definir `ISCC` con la ruta completa del compilador.
2. Haz doble clic en `Generar-Instalador.cmd` en la raíz. Espera a que aparezca **LISTO**. Para esta versión el resultado es `Instalador-Seven7Him-4.0.1\Seven7Him-4.0.1-x64.exe`.
3. Distribuye únicamente el EXE. Una nueva compilación de la misma versión sustituye el instalador anterior una vez verificada la salida. Reserva espacio para ambos durante la generación.

El comando compila con `tauri build --no-bundle`, actualiza las páginas locales y comprueba los recursos. Inno Setup lee los originales desde `src-tauri`. Los MP3 y fondos se almacenan sin compresión. El generador comprueba el [límite de 4.200.000.000 bytes de Inno Setup](https://jrsoftware.org/inno-setup/documentation/topic_setup_diskspanning.htm). Si la biblioteca crece demasiado, vincula las carpetas adicionales desde Multimedia en el equipo de destino.

Para revisar las colecciones sin compilar, ejecuta `node Crear-Instalador.cjs --revisar`. Para probar las rutas y la lectura por rangos en desarrollo y producción, ejecuta `npm test`. Las pruebas nativas se ejecutan con `cargo test --locked --manifest-path src-tauri/Cargo.toml`.

Para actualizar los tiempos edita Datos/JSON y ejecuta `node actualizar.mjs`. Para regenerar la página del celular ejecuta `node mobile.mjs`. La carpeta Originales contiene las letras TXT y los JSON previos a la sincronización.

Para regenerar la versión portátil y el control móvil local después de modificar las fuentes ejecuta npm run portable.

## Instrumentales externos

En la aplicación de escritorio, abre Modo de audio y pulsa Vincular carpeta de instrumentales. Selecciona tu carpeta Instrumentales completa. Se buscan pistas también en las subcarpetas. Usa nombres con el número del himno como primer grupo de dígitos, por ejemplo 123 - Título.mp3 o Himno 0123.mp3. El panel indica cuántos números tienen pista. Selecciona Instrumental y pulsa Confirmar cambio.
