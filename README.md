# RESTbox

Cliente HTTP colaborativo de escritorio para crear, ejecutar, organizar y probar APIs. Construido con Electron, React y TypeScript, con sincronización en tiempo real por espacio de trabajo contra el backend `restbox-api`.

## Stack

| Capa | Tecnología |
| --- | --- |
| Shell de escritorio | Electron 45 |
| UI | React 19, Ant Design 6, Lucide React |
| Estado | Zustand |
| Editores | Monaco (`@monaco-editor/react`) |
| Motor HTTP | axios (proceso main) |
| Tiempo real | Socket.IO client |
| Build | Vite 8, TypeScript 7 |
| Empaquetado | electron-builder (NSIS en Windows, DMG/ZIP en macOS) |

## Requisitos

- Node.js 22+
- npm
- Windows para generar el instalador NSIS distribuido; macOS solo para builds locales

## Instalación y desarrollo

```bash
npm install
npm run dev          # solo renderer (Vite, sin Electron)
npm run dev:electron # Vite + Electron con DevTools
```

## Build y empaquetado

```bash
npm run build          # tsc -b && vite build
npm run electron:build # build + electron-builder
npm run lint           # oxlint
```

Los artefactos quedan en `release/`.

## Releases y actualizaciones

- El workflow `.github/workflows/build.yml` se dispara con tags `v*`: compila en `windows-latest`, genera `Restbox-Setup-*.exe` + `latest.yml` y publica el Release en GitHub.
- Actualización automática vía `electron-updater` contra GitHub Releases (solo Windows). La descarga no es automática: la app detecta la actualización, la confirma el usuario y se instala al reiniciar.
- La build de macOS es local y sin firma: no soporta auto-actualización.

## Estructura

```
electron/
  main.js             proceso main: ventana, IPC, motor HTTP, diálogos, storage, updater
  preload.js          puente IPC tipado (window.api)
  requestBuilder.js   construcción de la request (headers, auth, body, query)
src/
  components/         Sidebar, MainPane, RequestEditor, ResponseViewer, KVEditor,
                      VarInput, CollectionRunner, WebSocketClient, Settings, Login, ...
  services/           remoteApi, storage, importExport, codegen, scripting, accounts
  stores/             auth, collections, environments, history, tabs, settings
  theme/              tokens de diseño (Deep Lagoon) y temas de Monaco
  types/              modelos de dominio y tipos de Electron
  utils/              id, variables
```

## Modelo de datos

Entidades principales: `Collection`, `Folder`, `ApiRequest`, `Environment`, `HistoryEntry`, `Tab`.

- Las colecciones pueden anidarse (`parentId`) y contienen carpetas (también anidadas) y peticiones.
- Variables (`KV[]`) con ámbitos global, colección, entorno, local y temporal; interpolación `{{clave}}` con prioridad local > temporal > entorno > colección > global.
- Cada petición, carpeta y colección tiene `order` para el orden manual por drag & drop.

## Persistencia

- **Local**: archivos JSON en `userData/storage` vía IPC (colecciones, entornos, historial, configuración, sesión).
- **Remoto**: al iniciar sesión en un workspace, colecciones, carpetas, peticiones, entornos y globales se leen y escriben contra la API; los cambios llegan al resto de los miembros por Socket.IO.
- Datos personales (tokens, pestañas abiertas, historial, entorno activo, orden manual de colecciones) quedan solo en la máquina.
- Refresh tokens de las tarjetas de acceso rápido se guardan cifrados con `safeStorage`.

## Backend

`restbox-api` (Express + PostgreSQL + Socket.IO) en un directorio hermano, no incluido en este repo.

- URL configurable en **Configuración → General** (por defecto `http://149.50.144.215:3022`).
- Autenticación JWT: access token de 15 minutos con renovación automática y refresh token rotativo de 7 días.
- Roles por organización/workspace: `admin`, `editor`, `viewer`.
- Migraciones SQL en `restbox-api/migrations` (`npm run migrate`).

## Funcionalidades

- Peticiones HTTP completas: métodos, query params, cabeceras, auth (Basic, Bearer, API Key), bodies (JSON, XML, form, multipart, binario).
- Colecciones, subcolecciones, carpetas y peticiones con CRUD compartido.
- Variables con autocompletado `{{…}}` y edición inline del valor desde el popover.
- Scripts pre-request y post-response (`pm`, `postman` y `pw` como compatibilidad), tests y consola.
- Collection Runner con iteraciones y datos.
- Cliente WebSocket.
- Importación/exportación Postman v2.1 y Hoppscotch; importación de cURL; generación de código (cURL, Axios, Python, C#, Java).
- Historial de ejecuciones, pestañas, ingreso rápido con cuentas recordadas.
- Verificación SSL global configurable.
- Timeout global de peticiones configurable en Configuración → General (local por máquina, default 30 s; aplica también al Collection Runner).

## Limitaciones conocidas

- La ejecución de scripts usa `new Function` en el renderer (sin aislamiento fuerte ni timeout duro).
- OAuth 1/2, Digest y AWS Signature son placeholders de UI.
- Certificados de cliente SSL y CA personalizada no están soportados; solo se puede desactivar la verificación.
- Sin tests automatizados.
- macOS no tiene auto-actualización (build local sin firma).
