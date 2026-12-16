const { app, BrowserWindow, Menu, ipcMain, dialog, shell, safeStorage } = require("electron");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const axios = require("axios");
const { buildRequest } = require("./requestBuilder");

const isDev = !app.isPackaged;

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: "RESTbox",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (isDev) {
    mainWindow.loadURL("http://localhost:5173");
    mainWindow.webContents.openDevTools({ mode: "detach" });
  } else {
    mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  // En Windows/Linux la barra de menú (File, Edit, View…) se dibuja dentro del
  // marco de la ventana: la quitamos. En macOS el menú vive en la barra del sistema.
  if (process.platform !== "darwin") Menu.setApplicationMenu(null);
  createWindow();
});
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// ---------- Storage ----------
function userDataDir() {
  return app.getPath("userData");
}
function sanitizeStorageName(name) {
  // Windows forbids characters like : < > " / \\ | ? * in file names
  return String(name).replace(/[^a-zA-Z0-9._-]/g, "_");
}
function storagePath(name) {
  const dir = path.join(userDataDir(), "storage");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, sanitizeStorageName(name) + ".json");
}
function readStorage(name) {
  try {
    const p = storagePath(name);
    if (!fs.existsSync(p)) return null;
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch (e) {
    return null;
  }
}
function writeStorage(name, data) {
  const p = storagePath(name);
  const tmp = p + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, p);
  return true;
}

ipcMain.handle("storage:get", (_e, name) => readStorage(name));
ipcMain.handle("storage:set", (_e, name, data) => writeStorage(name, data));
ipcMain.handle("storage:delete", (_e, name) => {
  const p = storagePath(name);
  if (fs.existsSync(p)) fs.unlinkSync(p);
  return true;
});

// ---------- Crypto ----------
ipcMain.handle("secret:seal", (_e, text) => {
  if (!safeStorage.isEncryptionAvailable()) return null;
  return safeStorage.encryptString(text).toString("base64");
});
ipcMain.handle("secret:open", (_e, sealed) => {
  try { return safeStorage.decryptString(Buffer.from(sealed, "base64")); } catch { return null; }
});
ipcMain.handle("crypto:hashPassword", async (_e, password) => {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { hash, salt };
});
ipcMain.handle("crypto:verifyPassword", async (_e, password, hash, salt) => {
  try {
    const h = crypto.scryptSync(password, salt, 64).toString("hex");
    return crypto.timingSafeEqual(
      Buffer.from(h, "hex"),
      Buffer.from(hash, "hex"),
    );
  } catch (e) {
    return false;
  }
});

// ---------- HTTP Engine ----------
ipcMain.handle("http:send", async (_e, req) => {
  const start = Date.now();
  try {
    const built = buildRequest(req);
    const config = built.config;

    // body handling
    if (built.bodyType === "multipart") {
      try {
        const FormData = require("form-data");
        const fd = new FormData();
        (
          built.body.data.multipart ||
          built.body.data?.multipart ||
          (req.body && req.body.multipart) ||
          []
        )
          .filter((b) => b.enabled !== false && b.key)
          .forEach((b) => {
            if (b.type === "file") {
              if (b.filePath && fs.existsSync(b.filePath)) {
                fd.append(
                  b.key,
                  fs.createReadStream(b.filePath),
                  path.basename(b.filePath),
                );
              } else if (b.value && fs.existsSync(b.value)) {
                fd.append(
                  b.key,
                  fs.createReadStream(b.value),
                  path.basename(b.value),
                );
              }
            } else {
              fd.append(b.key, b.value ?? "");
            }
          });
        config.data = fd;
        Object.assign(config.headers, fd.getHeaders());
      } catch (e) {
        // fallback: no body
      }
    } else if (built.bodyType === "binary") {
      const fp =
        (req.body && (req.body.binary?.filePath || req.body.binary)) ||
        (built.body.data && built.body.data.binary?.filePath);
      if (fp && typeof fp === "string" && fs.existsSync(fp)) {
        config.data = fs.readFileSync(fp);
        if (
          !config.headers["Content-Type"] &&
          !config.headers["content-type"]
        ) {
          config.headers["Content-Type"] = "application/octet-stream";
        }
      } else if (
        built.body &&
        built.body.data &&
        built.body.data.filePath &&
        fs.existsSync(built.body.data.filePath)
      ) {
        config.data = fs.readFileSync(built.body.data.filePath);
      }
    } else if (built.body && built.body.data !== undefined) {
      config.data = built.body.data;
    }

    const res = await axios(config);
    const duration = Date.now() - start;
    const bodyBuffer = Buffer.from(res.data);
    const size = bodyBuffer.length;
    const contentType = res.headers?.["content-type"] || "";
    const sentRequest = {
      method: (req.method || "GET").toUpperCase(),
      url: built.finalUrl,
      headers: config.headers,
      body:
        config.data && typeof config.data === "string"
          ? config.data
          : config.data
            ? "[binary/multipart]"
            : "",
      autoHeaders: built.autoHeaders,
      transportHeaders: built.transportHeaders,
    };
    return {
      ok: true,
      status: res.status,
      statusText: res.statusText,
      headers: normalizeHeaders(res.headers || {}),
      cookies: res.headers?.["set-cookie"] || [],
      body: bodyBuffer.toString("base64"),
      bodyText: tryDecode(bodyBuffer, contentType),
      contentType,
      duration,
      size,
      timestamp: new Date().toISOString(),
      finalUrl: res.request?.res?.responseUrl || built.finalUrl,
      sentRequest,
    };
  } catch (err) {
    const duration = Date.now() - start;
    if (err.response) {
      const bodyBuffer = Buffer.from(err.response.data || "");
      const contentType = err.response.headers?.["content-type"] || "";
      return {
        ok: false,
        status: err.response.status,
        statusText: err.response.statusText,
        headers: normalizeHeaders(err.response.headers || {}),
        cookies: err.response.headers?.["set-cookie"] || [],
        body: bodyBuffer.toString("base64"),
        bodyText: tryDecode(bodyBuffer, contentType),
        contentType,
        duration,
        size: bodyBuffer.length,
        timestamp: new Date().toISOString(),
        error: err.message,
      };
    }
    return {
      ok: false,
      status: 0,
      statusText: "Network Error",
      headers: [],
      cookies: [],
      body: "",
      bodyText: "",
      contentType: "",
      duration,
      size: 0,
      timestamp: new Date().toISOString(),
      error: err.message || String(err),
    };
  }
});

function normalizeHeaders(h) {
  return Object.keys(h).map((k) => ({
    key: k,
    value: Array.isArray(h[k]) ? h[k].join(", ") : String(h[k]),
  }));
}

function tryDecode(buf, ct) {
  try {
    if (
      /image\/|application\/octet-stream|application\/pdf|application\/zip/i.test(
        ct,
      )
    )
      return "";
    return buf.toString("utf8");
  } catch (e) {
    return "";
  }
}

// ---------- Dialogs ----------
ipcMain.handle("dialog:openFile", async (_e, opts) => {
  const r = await dialog.showOpenDialog(mainWindow, opts || {});
  return r.canceled ? null : r.filePaths;
});
ipcMain.handle("dialog:saveFile", async (_e, opts) => {
  const r = await dialog.showSaveDialog(mainWindow, opts || {});
  return r.canceled ? null : r.filePath;
});
ipcMain.handle("file:read", async (_e, filePath) => {
  try {
    return fs.readFileSync(filePath, "utf8");
  } catch (e) {
    return null;
  }
});
ipcMain.handle("file:write", async (_e, filePath, content) => {
  try {
    fs.writeFileSync(filePath, content);
    return true;
  } catch (e) {
    return false;
  }
});

ipcMain.handle("file:writeBinary", async (_e, filePath, base64) => {
  try {
    fs.writeFileSync(filePath, Buffer.from(base64 || "", "base64"));
    return true;
  } catch (e) {
    return false;
  }
});

ipcMain.handle("request:build", (_e, req) => {
  try {
    const { buildRequest } = require("./requestBuilder");
    const b = buildRequest(req);
    return {
      bodyType: b.bodyType,
      autoHeaders: b.autoHeaders,
      transportHeaders: b.transportHeaders,
      effectiveHeaders: b.effectiveHeaders,
      finalUrl: b.finalUrl,
      userList: b.userList,
    };
  } catch (e) {
    return { error: e.message };
  }
});

ipcMain.handle("shell:openExternal", (_e, url) => shell.openExternal(url));
ipcMain.handle("updater:quitAndInstall", () => { if (autoUpdater) autoUpdater.quitAndInstall(); });
ipcMain.handle("updater:check", () => { if (autoUpdater) { autoUpdater.checkForUpdatesAndNotify().catch(e => console.warn("checkForUpdates failed:", e && e.message)); return true; } return false; });
ipcMain.handle("updater:download", () => { if (autoUpdater) { autoUpdater.downloadUpdate().catch(e => console.warn("downloadUpdate failed:", e && e.message)); return true; } return false; });

// Auto-updater (electron-updater)
let autoUpdater = null;
try {
  autoUpdater = require("electron-updater").autoUpdater;
} catch (e) {
  console.warn("electron-updater not available:", e.message);
}

if (autoUpdater) {
  autoUpdater.autoDownload = false; // descargar solo tras confirmacion del usuario
  autoUpdater.autoInstallOnAppQuit = true;
  // allow unsigned updates for now (no code signing)
  autoUpdater.verifyUpdateCodeSignature = false;

  autoUpdater.on("update-available", (info) => {
    console.log("[updater] Nueva versión disponible:", info && info.version, info && info.releaseDate);
    if (mainWindow) mainWindow.webContents.send("update-available", info);
  });
  autoUpdater.on("download-progress", (progress) => {
    console.log("[updater] Descargando:", Math.round(progress.percent || 0) + "%", (progress.bytesPerSecond / 1024 / 1024).toFixed(2) + " MB/s", (progress.transferred / 1024 / 1024).toFixed(1) + "/" + (progress.total / 1024 / 1024).toFixed(1) + " MB");
    if (mainWindow) mainWindow.webContents.send("update-progress", {
      percent: progress.percent,
      bytesPerSecond: progress.bytesPerSecond,
      total: progress.total,
      transferred: progress.transferred,
    });
  });
  autoUpdater.on("update-not-available", (info) => {
    if (mainWindow) mainWindow.webContents.send("update-not-available", info);
  });
  autoUpdater.on("update-downloaded", (info) => {
    console.log("[updater] Actualización descargada:", info && info.version);
    if (mainWindow) mainWindow.webContents.send("update-downloaded", info);
  });
  autoUpdater.on("error", (err) => {
    console.error("[updater] Error:", err == null ? err : err.message);
    if (mainWindow) mainWindow.webContents.send("update-error", err == null ? "Error" : err.message);
  });

  app.whenReady().then(() => {
    // check after window is created
    setTimeout(() => {
      autoUpdater.checkForUpdatesAndNotify().catch((e) => console.warn("checkForUpdates failed:", e && e.message));
    }, 5000);
  });
}
