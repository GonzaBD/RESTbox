import { useEffect, useRef, useState } from "react";
import {
  Layout,
  ConfigProvider,
  Select,
  Button,
  Tooltip,
  Dropdown,
  message,
  Modal,
  Spin,
  Progress,
} from "antd";
import {
  Settings as SettingsIcon,
  Building2,
  User,
  LogOut,
  Download,
  RefreshCw,
  PanelLeft,
  Plus,
  Box,
  FolderOpen,
  Variable,
} from "lucide-react";
import {
  Panel,
  Group as PanelGroup,
  Separator as PanelResizeHandle,
} from "react-resizable-panels";
import { useCollections } from "./stores/collections";
import { useEnvironments } from "./stores/environments";
import { useHistory } from "./stores/history";
import { useTabs } from "./stores/tabs";
import { useAuth } from "./stores/auth";
import { useSettings } from "./stores/settings";
import { io } from "socket.io-client";
import Sidebar from "./components/Sidebar";
import MainPane from "./components/MainPane";
import Login from "./components/Login";
import CommandPalette from "./components/CommandPalette";
import Settings from "./components/Settings";
import { antdThemeFor, applyCssVars } from "./theme/tokens";
import esES from "antd/locale/es_ES";

function SidebarColumn({ children }: { children: any }) {
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem("restbox:sidebarCollapsed") === "1"; } catch { return false; }
  });
  const panelRef = useRef<any>(null);
  useEffect(() => {
    try { localStorage.setItem("restbox:sidebarCollapsed", collapsed ? "1" : "0"); } catch {}
    const panel = panelRef.current;
    if (panel) { if (collapsed) panel.collapse(); else panel.expand(); }
  }, [collapsed]);
  useEffect(() => {
    const toggle = () => setCollapsed(v => !v);
    window.addEventListener("restbox:toggle-sidebar", toggle);
    return () => window.removeEventListener("restbox:toggle-sidebar", toggle);
  }, []);
  return (
    <Panel
      panelRef={panelRef}
      collapsible
      collapsedSize={0}
      defaultSize="20%"
      minSize="12%"
      maxSize="40%"
      style={{ overflow: "hidden", visibility: collapsed ? "hidden" : "visible" }}
    >
      {children}
    </Panel>
  );
}

export default function App() {
  const loaded = useAuth((s) => s.loaded);
  const currentUser = useAuth((s) => s.currentUser);
  const remote = useAuth((s) => s.remote);
  const organizations = useAuth((s) => s.organizations);
  const workspaces = useAuth((s) => s.workspaces);
  const currentOrgId = useAuth((s) => s.currentOrgId);
  const currentWorkspaceId = useAuth((s) => s.currentWorkspaceId);
  const setOrg = useAuth((s) => s.setOrg);
  const setWorkspace = useAuth((s) => s.setWorkspace);
  const loadAuth = useAuth((s) => s.load);
  const loadColl = useCollections((s) => s.load);
  const loadEnv = useEnvironments((s) => s.load);
  const loadCollRemote = useCollections((s) => s.loadRemote);
  const loadEnvRemote = useEnvironments((s) => s.loadRemote);
  const loadHist = useHistory((s) => s.load);
  const loadSettings = useSettings((s) => s.load);
  const settingsTheme = useSettings((s) => s.theme);
  useEffect(() => { applyCssVars(settingsTheme === 'dark' ? 'dark' : 'light'); }, [settingsTheme]);
  const setTheme = useSettings((s) => s.setTheme);
  const openNew = useTabs((s) => s.openNew);
  const environments = useEnvironments((s) => s.environments);
  const activeEnvId = useEnvironments((s) => s.activeId);
  const setActiveEnv = useEnvironments((s) => s.setActive);
  const [cpOpen, setCpOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const serverUrl = useSettings((s) => s.serverUrl);
  const [apiLive, setApiLive] = useState<boolean | null>(null);
  const [updateInfo, setUpdateInfo] = useState<any>(null);
  const [updateDownloaded, setUpdateDownloaded] = useState<any>(null);
  const [updateProgress, setUpdateProgress] = useState<any>(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateNoNews, setUpdateNoNews] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      try {
        const r = await fetch(serverUrl.replace(/\/$/, "") + "/health");
        if (!cancelled) setApiLive(r.ok);
      } catch {
        if (!cancelled) setApiLive(false);
      }
    };
    check();
    const id = setInterval(check, 15000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [serverUrl]);
  useEffect(() => {
    const api = (window as any)?.api?.updater;
    if (!api) return;
    api.onUpdateAvailable?.((info: any) => { console.log('[updater] Disponible:', info); setUpdateInfo(info); setUpdateChecking(false); setUpdateNoNews(false); setUpdateError(null); setUpdateModalOpen(true); });
    api.onProgress?.((p: any) => { console.log('[updater] Progreso:', p); setUpdateProgress(p); });
    api.onUpdateDownloaded?.((info: any) => { console.log('[updater] Descargada:', info); setUpdateDownloaded(info || true); setUpdateInfo((prev: any) => prev || info); setUpdateProgress(null); setUpdateChecking(false); setUpdateModalOpen(true); });
    api.onUpdateNotAvailable?.(() => { setUpdateChecking(false); setUpdateNoNews(true); });
    api.onError?.((msg: any) => { console.log('[updater] Error:', msg); setUpdateChecking(false); setUpdateError(String(msg || 'Error')); setUpdateProgress(null); });
  }, []);
  useEffect(() => {
    if (!remote || !currentWorkspaceId) return;
    loadCollRemote(currentWorkspaceId);
    loadEnvRemote(currentWorkspaceId);
  }, [remote, currentWorkspaceId]);

  useEffect(() => {
    if (!remote || !currentWorkspaceId) return;
    const token = localStorage.getItem('accessToken');
    if (!token) return;
    const socket = io(serverUrl.replace(/\/$/, ''), { auth: { token }, transports: ['websocket', 'polling'] });
    socket.on('connect', () => {
      socket.emit('subscribe:workspace', currentWorkspaceId);
    });
    const refresh = () => {
      loadCollRemote(currentWorkspaceId);
      loadEnvRemote(currentWorkspaceId);
    };
    socket.on('collection.created', refresh);
    socket.on('collection.updated', refresh);
    socket.on('collection.deleted', refresh);
    socket.on('environment.created', () => loadEnvRemote(currentWorkspaceId));
    socket.on('environment.updated', () => loadEnvRemote(currentWorkspaceId));
    socket.on('environment.deleted', () => loadEnvRemote(currentWorkspaceId));
    socket.on('globals.updated', () => loadEnvRemote(currentWorkspaceId));
    return () => {
      socket.emit('unsubscribe:workspace', currentWorkspaceId);
      socket.disconnect();
    };
  }, [remote, currentWorkspaceId, serverUrl]);

  const [runnerOpen, setRunnerOpen] = useState(false);
  const [wsOpen, setWsOpen] = useState(false);
  const close = useTabs((s) => s.requestClose);
  const activeId = useTabs((s) => s.activeId);

  useEffect(() => {
    (async () => {
      await loadSettings();
      await loadAuth();
      const u = useAuth.getState().currentUser;
      if (u) {
        await loadColl();
        await loadEnv();
        await loadHist();
        if (useTabs.getState().tabs.length === 0) openNew();
      }
    })();
  }, []);

  useEffect(() => {
    // El refresh token ya no vale: volver al login en vez de quedar "logueado" sin poder guardar.
    const onExpired = () => {
      useAuth.getState().remoteLogout();
      message.warning('Tu sesión expiró. Iniciá sesión de nuevo.');
    };
    window.addEventListener("restbox:session-expired", onExpired);
    return () => window.removeEventListener("restbox:session-expired", onExpired);
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "n") {
        e.preventDefault();
        openNew();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "w") {
        e.preventDefault();
        if (activeId) close(activeId);
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === "p"
      ) {
        e.preventDefault();
        setCpOpen(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [activeId]);

  useEffect(() => {
    if (!currentUser) return;
    (async () => {
      await loadColl();
      await loadEnv();
      await loadHist();
      if (useTabs.getState().tabs.length === 0) openNew();
    })();
  }, [currentUser?.id]);

  if (!loaded) return null;
  if (!currentUser) return <Login />;

  const isDark = settingsTheme === "dark";

  const commands = [
    {
      id: "new-req",
      label: "Nueva petición",
      shortcut: "Ctrl+N",
      run: () => openNew(),
    },
    {
      id: "close-tab",
      label: "Cerrar pestaña",
      shortcut: "Ctrl+W",
      run: () => {
        if (activeId) close(activeId);
      },
    },
    {
      id: "toggle-theme",
      label: "Cambiar tema",
      run: () => setTheme(isDark ? "light" : "dark"),
    },
    {
      id: "runner",
      label: "Abrir ejecutor de colecciones",
      run: () => setRunnerOpen(true),
    },
    {
      id: "websocket",
      label: "Abrir cliente WebSocket",
      run: () => setWsOpen(true),
    },
    { id: "users", label: "Gestión de usuarios", run: () => setSettingsOpen(true) },
    { id: "orgs", label: "Gestión de organizaciones", run: () => setSettingsOpen(true) },
  ];

  const checkUpdatesManual = () => {
    setUpdateNoNews(false);
    setUpdateError(null);
    setUpdateChecking(true);
    (window as any)?.api?.updater?.checkForUpdates?.();
  };
  const openUpdater = () => {
    setUpdateModalOpen(true);
    if (!updateInfo && !updateDownloaded && !updateProgress) checkUpdatesManual();
  };
  const startUpdateDownload = () => {
    setUpdateError(null);
    (window as any)?.api?.updater?.downloadUpdate?.();
  };

  const handleSync = async () => {
    if (!remote || !currentWorkspaceId || syncing) return;
    setSyncing(true);
    try {
      await loadCollRemote(currentWorkspaceId);
      await loadEnvRemote(currentWorkspaceId);
      setLastSync(Date.now());
      message.success('Sincronizado');
    } catch (e: any) {
      message.error(e?.message || 'Error al sincronizar');
    } finally {
      setSyncing(false);
    }
  };

  const profileMenu = [
    { key: "user", label: currentUser?.username || "Invitado", disabled: true },
    { type: "divider" as const },
    {
      key: "logout",
      label: "Cerrar sesión",
      icon: <LogOut size={14} />,
      danger: true,
      onClick: () => {
        const a = useAuth.getState();
        if (a.remote) a.remoteLogout();
        else a.logout();
      },
    },
  ];

  return (
    <ConfigProvider locale={esES} theme={antdThemeFor(isDark ? 'dark' : 'light')}>
      <Layout
        style={{
          height: "100vh",
          overflow: "hidden",
          background: 'var(--rb-bg)',
        }}
      >
        {/* Header */}
        <Layout.Header
          style={{
            height: 52,
            lineHeight: "52px",
            padding: "0 16px",
            background: 'var(--rb-surface)',
            borderBottom: '1px solid var(--rb-border-subtle)',
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <Tooltip title="Mostrar / ocultar barra lateral">
            <Button size="small" icon={<PanelLeft size={14} />} onClick={() => window.dispatchEvent(new Event("restbox:toggle-sidebar"))} style={{ marginRight: 8 }} />
          </Tooltip>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9, marginRight: 2 }}>
            <span style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--rb-primary)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Box size={17} color="var(--rb-primary-text)" />
            </span>
            <span style={{ fontSize: 17, fontWeight: 700, letterSpacing: 0.2, color: 'var(--rb-text)', lineHeight: 1 }}>RESTbox</span>
          </span>
          <Button type="primary" icon={<Plus size={14} />} onClick={() => openNew()} title="Nueva petición (Ctrl+N)" style={{ height: 34, padding: '4px 14px', borderRadius: 8, fontWeight: 600, marginLeft: 4 }}>Nueva petición</Button>
          <div style={{ flex: 1 }} />
          {remote && (
            <>
              <Select
                value={currentOrgId || undefined}
                onChange={setOrg}
                placeholder="Organización"
                prefix={<Building2 size={14} color="var(--rb-primary)" />}
                style={{ width: 172 }}
                options={organizations.map((o: any) => ({
                  value: o.id,
                  label: o.name,
                }))}
              />
              <Select
                value={currentWorkspaceId || undefined}
                onChange={setWorkspace}
                placeholder="Espacio de trabajo"
                prefix={<FolderOpen size={14} color="var(--rb-secondary)" />}
                style={{ width: 184 }}
                options={workspaces.map((w: any) => ({
                  value: w.id,
                  label: w.name,
                }))}
              />
              <span style={{ width: 1, height: 22, background: 'var(--rb-border)', margin: '0 2px' }} />
            </>
          )}
          <Select
            value={activeEnvId || undefined}
            onChange={setActiveEnv}
            placeholder="Entorno"
            prefix={<Variable size={14} color="var(--rb-secondary)" />}
            style={{ width: 172 }}
            options={environments.map((e) => ({ value: e.id, label: e.name }))}
            allowClear
          />
          <Button
            size="small"
            icon={<SettingsIcon size={14} />}
            onClick={() => setSettingsOpen(true)}
          />
          {remote && (
            <Tooltip title={lastSync ? `Última sync: ${new Date(lastSync).toLocaleTimeString()}` : 'Sincronizar ahora'}>
              <Button size="small" icon={<RefreshCw size={14} className={syncing ? 'spin' : ''} />} onClick={handleSync} loading={syncing} />
            </Tooltip>
          )}
          <Tooltip
            title={
              apiLive
                ? "API en línea"
                : apiLive === false
                  ? "API fuera de línea"
                  : "Verificando API..."
            }
          >
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 12,
                color: "#aaa",
                marginRight: 8,
              }}
            >
              <span
                className={apiLive ? "rb-live-dot" : undefined}
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background:
                    apiLive === null ? "var(--rb-text-muted)" : apiLive ? "var(--rb-success)" : "var(--rb-error)",
                  boxShadow: apiLive ? "0 0 6px var(--rb-success)" : "none",
                  display: "inline-block",
                }}
              />
              {apiLive === null
                ? "Verificando"
                : apiLive
                  ? "API en línea"
                  : "API fuera de línea"}
            </span>
          </Tooltip>
          {(updateInfo || updateDownloaded) && (
            <Tooltip title={updateDownloaded ? "Actualización lista para instalar" : updateInfo?.version ? `Nueva versión ${updateInfo.version} disponible` : "Actualización disponible"}>
              <Button
                size="small"
                icon={<Download size={14} />}
                type={updateDownloaded ? "primary" : "default"}
                style={!updateDownloaded ? { color: 'var(--rb-warning)' } : undefined}
                onClick={openUpdater}
              />
            </Tooltip>
          )}
          <Dropdown
            menu={{ items: profileMenu }}
            trigger={["click"]}
            placement="bottomRight"
          >
            <Button size="small" icon={<User size={14} />}>
              {currentUser?.username || "Profile"}
            </Button>
          </Dropdown>
        </Layout.Header>
        {/* Body */}
        <Layout style={{ overflow: "hidden", flex: 1 }}>
          <PanelGroup orientation="horizontal" style={{ height: "100%" }}>
            <SidebarColumn>
              <Sidebar
                runnerOpen={runnerOpen}
                setRunnerOpen={setRunnerOpen}
                wsOpen={wsOpen}
                setWsOpen={setWsOpen}
              />
            </SidebarColumn>
            <PanelResizeHandle
              style={{
                width: 4,
                background: 'var(--rb-border)',
                cursor: "col-resize",
              }}
            />
            <Panel defaultSize={80} minSize={40} style={{ overflow: "hidden" }}>
              <MainPane />
            </Panel>
          </PanelGroup>
        </Layout>
      </Layout>
      <CommandPalette
        open={cpOpen}
        onClose={() => setCpOpen(false)}
        commands={commands}
      />
      <Settings open={settingsOpen} onClose={() => setSettingsOpen(false)} onCheckUpdates={() => { setSettingsOpen(false); openUpdater(); }} />
      <Modal title="Actualizaciones" open={updateModalOpen} onCancel={() => setUpdateModalOpen(false)} footer={null} width={440}>
        {updateDownloaded ? (
          <div>
            <p style={{ marginTop: 0 }}>La actualización{updateInfo?.version ? ` a la versión ${updateInfo.version}` : ''} ya está descargada.</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <Button onClick={() => setUpdateModalOpen(false)}>Más tarde</Button>
              <Button type="primary" onClick={() => (window as any)?.api?.updater?.quitAndInstall?.()}>Instalar y reiniciar</Button>
            </div>
          </div>
        ) : updateProgress ? (
          <div>
            <div style={{ marginBottom: 8 }}>Descargando actualización…</div>
            <Progress percent={Math.round(updateProgress.percent || 0)} />
            <div style={{ fontSize: 12, color: 'var(--rb-text-muted)', marginTop: 4 }}>
              {(updateProgress.transferred / 1024 / 1024).toFixed(1)} / {(updateProgress.total / 1024 / 1024).toFixed(1)} MB
              {updateProgress.bytesPerSecond ? ` · ${(updateProgress.bytesPerSecond / 1024 / 1024).toFixed(1)} MB/s` : ''}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
              <Button onClick={() => setUpdateModalOpen(false)}>Cerrar (sigue descargando)</Button>
            </div>
          </div>
        ) : updateChecking ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0' }}>
            <Spin size="small" /><span>Buscando actualizaciones…</span>
          </div>
        ) : updateError ? (
          <div>
            <p style={{ marginTop: 0, color: 'var(--rb-error)' }}>No se pudo completar la actualización: {updateError}</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <Button onClick={() => setUpdateModalOpen(false)}>Cerrar</Button>
              <Button type="primary" onClick={checkUpdatesManual}>Reintentar</Button>
            </div>
          </div>
        ) : updateInfo ? (
          <div>
            <p style={{ marginTop: 0 }}>Hay una nueva versión disponible{updateInfo.version ? ` (${updateInfo.version})` : ''}.</p>
            <p style={{ color: 'var(--rb-text-muted)', fontSize: 12 }}>Se descarga solo si confirmás. Podés seguir trabajando mientras tanto.</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <Button onClick={() => setUpdateModalOpen(false)}>Más tarde</Button>
              <Button type="primary" onClick={startUpdateDownload}>Descargar ahora</Button>
            </div>
          </div>
        ) : updateNoNews ? (
          <div>
            <p style={{ marginTop: 0 }}>Estás al día. No hay actualizaciones para descargar.</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button onClick={() => setUpdateModalOpen(false)}>Cerrar</Button>
            </div>
          </div>
        ) : (
          <div>
            <p style={{ marginTop: 0 }}>Todavía no se buscó.</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <Button onClick={() => setUpdateModalOpen(false)}>Cerrar</Button>
              <Button type="primary" onClick={checkUpdatesManual}>Buscar ahora</Button>
            </div>
          </div>
        )}
      </Modal>
    </ConfigProvider>
  );
}
