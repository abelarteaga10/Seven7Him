# Seven7Him 4 · Windows x64

Extrae todo el archivo en una carpeta nueva con permiso de escritura. Abre Abrir.cmd. Se inicia un servicio local y se abre el navegador en http://127.0.0.1:41734/ . Mantén abierta una sola ventana de operador. Al cerrar la aplicación, el servicio termina tras un minuto de inactividad. Los archivos y la reproducción funcionan sin internet.

## Inicio y proyección

Busca por número, fragmento de letra o título. Enter reproduce el primer resultado. El catálogo permite filtrar por 18 temas asignados con palabras clave. Para corregir una categoría abre el himno y entra en Herramientas → Personalizar letra → Tema. Los favoritos, listas, preferencias y correcciones se guardan en el perfil local de la aplicación.

En Mis listas escribe un nombre y pulsa Crear lista. Selecciona una para editarla. El botón + de Catálogo o Multimedia añade a esa lista. Puedes mezclar himnos, karaokes y audios. Usa las flechas para ordenar. La antigua Mi lista se importa al primer inicio en el mismo perfil. Solo Reproducir lista inicia el avance automático. Elegir una pista suelta, cambiar de lista o pulsar Detener avance automático cancela el avance. Al final de la lista se detiene. En Fondos, la selección aleatoria viene activada y excluye el fondo anterior. También puedes elegir manualmente. Los cinco videos de naturaleza están en src-tauri/fondos. Se incluyen dos bucles adicionales y la imagen de pentagrama.

En Windows selecciona Extender pantalla. Pulsa Proyectar, arrastra la ventana a la segunda pantalla y haz doble clic para ampliar. Permite ventanas emergentes en el navegador. Las flechas cambian la letra manualmente. Retomar sigue el audio. En Personalizar letra puedes corregir el desfase de cada himno. Los tiempos del catálogo anterior siguen siendo aproximados.

## Control por wifi

Conecta la laptop y el celular a la misma red privada de confianza. En Herramientas → Control desde el celular, elige la IPv4 de la laptop en esa red y pulsa Activar control. Si Windows pide acceso de red para Node.js, selecciona la red privada. Escanea el código QR o escribe la dirección mostrada y luego ingresa el PIN de seis dígitos. El PIN cambia al iniciar otra sesión. Hay un límite de seis intentos erróneos por minuto. Desconectar todos invalida los accesos. La conexión HTTP es local y sin cifrado. Evita redes públicas o redes de invitados que aíslan dispositivos.

El teléfono permite buscar, reproducir, pausar, cambiar la letra, retomar el avance automático, ajustar volumen y fondo, ocultar la letra y gestionar la lista. El sonido sale de la laptop. Si el navegador restringe el primer inicio de audio, pulsa reproducir una vez en la laptop.

## Instrumentales

Coloca tus pistas en src-tauri/Instrumentales. Ejemplo válido: 001 - Cantad alegres al Senor.mp3. El programa utiliza el número inicial de uno a tres dígitos. Guarda una pista por número. Reinicia o pulsa Multimedia → Actualizar biblioteca e instrumentales. En Herramientas → Modo de audio o Cantado ▾ elige la versión y pulsa Confirmar cambio. Se utiliza la versión cantada cuando falta la pista. Las pistas con introducciones o arreglos diferentes pueden requerir avance manual.

## Biblioteca multimedia

En Multimedia pulsa Agregar carpeta para abrir el selector de Windows. También puedes desplegar Vincular por ruta y pegar la ruta local. Puedes añadir varias ubicaciones. Se guardan en %LOCALAPPDATA%/Seven7Him/biblioteca.json. Desvincular conserva los archivos originales. Vuelve a vincular la misma ubicación para recuperar las entradas de listas. Para tocar un karaoke pulsa el nombre. Para añadirlo a la lista seleccionada pulsa +. Usa Proyectar para enviarlo a la segunda pantalla.

También puedes crear subcarpetas por ministerio dentro de src-tauri/Biblioteca. Para vincular carpetas que ya tienes, abre src-tauri/carpetas.txt y escribe una ruta absoluta por línea, sin comillas. Ejemplo:

    D:\Karaokes\Conquistadores
    D:\Musica\Maranatha Adoracion

En Multimedia pulsa Actualizar. Se recorren también las subcarpetas y se muestran 40 resultados por página. Se conservan rutas y nombres en memoria. Solo se transmite el archivo elegido al reproductor. Se admiten MP4, M4V, WebM, MP3, M4A, WAV y OGG según los códecs del equipo. Para video abre la proyección y selecciona el karaoke. La ventana de proyección se reproduce silenciada para evitar ecos.

## Proyecto para VS Code

Abre la carpeta Seven7Him. Usa npm ci y npm run tauri dev con Rust MSVC, las herramientas C++ y WebView2 instalados. El motor local para Windows x64 ya se incluye en src-tauri/motor. Para generar un instalador usa npm run tauri build. Cierra la versión del navegador y espera un minuto antes de cambiar de edición. La primera descarga de dependencias de desarrollo requiere internet.

Para actualizar los tiempos edita Datos/JSON y ejecuta node actualizar.mjs. Para regenerar la página del celular ejecuta node mobile.mjs. Para la edición portátil ejecuta npm run build y después node portable.mjs. La carpeta Originales contiene las letras TXT y los JSON previos a la sincronización.

Para regenerar la versión portátil y el control móvil local después de modificar las fuentes ejecuta npm run portable.

## Instrumentales externos

En la aplicación de escritorio, abre Modo de audio y pulsa Vincular carpeta de instrumentales. Selecciona tu carpeta Instrumentales completa. Se buscan pistas también en las subcarpetas. Usa nombres con el número del himno como primer grupo de dígitos, por ejemplo 123 - Título.mp3 o Himno 0123.mp3. El panel indica cuántos números tienen pista. Selecciona Instrumental y pulsa Confirmar cambio.
