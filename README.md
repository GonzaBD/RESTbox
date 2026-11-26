# API Client – Postman Alternative

Desktop application (Electron + React + TypeScript) to create, run, organize and test HTTP APIs.

## Architecture

- **Renderer (React + TypeScript + Vite)**: UI, state management (Zustand), editors (Monaco).
- **Main process (Electron/Node)**: HTTP engine (axios), file system, dialogs, storage, script execution helpers.
- **IPC bridge (preload)**: typed `window.api`.
- **Persistence**: JSON files under Electron `userData/storage` (collections, environments, history).
- **State**: Zustand stores per domain (collections, environments, history, tabs).

## Folder structure

```
electron/          main.js, preload.js
src/
  components/      Sidebar, MainPane, RequestEditor, ResponseViewer, KVEditor, CollectionRunner, WebSocketClient
  services/        storage, importExport, scripting, codegen
  stores/          collections, environments, history, tabs
  types/           models, electron
  utils/           id, variables
```

## Data model

Core entities: `ApiRequest`, `Collection`, `Folder`, `Environment`, `HistoryEntry`, `Tab`. Variables are `KV[]` with scopes: global, collection, environment, local, temp. Variable interpolation uses `{{key}}` with priority local > temp > environment > collection > global.

## Implementation stages

1. **Core HTTP engine + UI** (done): methods, headers, params, body types, auth, response viewer, persistence.
2. **Collections & environments** (done): CRUD, folders, environments, globals, history.
3. **Variables & scripts** (done): interpolation, pre/post scripts, pm API, tests.
4. **Runner & import/export** (done): collection runner with iterations/data, Postman v2.1 import/export, cURL import/export, code generation.
5. **Additional tools** (partial): WebSocket client, SSE via EventSource (browser), GraphQL via request editor. Cookie/certificate managers pending.

## Limitations

- Script execution uses `new Function` in renderer (not fully isolated; no hard timeout). For production, move to sandboxed iframe/worker.
- OAuth 1/2, Digest, AWS Signature auth types are placeholders (basic fields only).
- SSL client certificates and proxy auth partially supported.
- Multipart file upload uses `form-data` in main process.
- No automated unit/integration tests yet.

## Recent additions

- Environments import/export (Postman Environment/Globals JSON).
- User management: local self-hosted accounts (admin/editor/viewer), scrypt password hashing, per-user data scoping, session persistence. Default admin: `admin` / `admin`.

## Run

```
npm install
npm run dev:electron
```

Build:

```
npm run build
npm run electron:build
```# RESTbox
