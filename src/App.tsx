import { useEffect, useState } from "react";
import {
  Layout,
  theme,
  ConfigProvider,
  Input,
  Select,
  Button,
  Tooltip,
  Typography,
  Dropdown,
  message,
  Popover,
  Progress,
} from "antd";
import {
  Search,
  Settings as SettingsIcon,
  Users,
  Building2,
  User,
  LogOut,
  Download,
  CheckCircle,
  RefreshCw,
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
import UserManagement from "./components/UserManagement";
import OrgManagement from "./components/OrgManagement";
import CommandPalette from "./components/CommandPalette";
import Settings from "./components/Settings";

export default function App() {
  const loaded = useAuth((s) => s.loaded);
  const currentUser = useAuth((s) => s.currentUser);
  const remote = useAuth((s) => s.remote);
  const organizations = useAuth((s) => s.organizations);
  const workspaces = useAuth((s) => s.workspaces);
  const currentOrgId = useAuth((s) => s.currentOrgId);
  const currentWorkspaceId = useAuth((s) => s.currentWorkspaceId);
  const currentOrgRole = useAuth((s) => s.currentOrgRole);
  const currentWorkspaceRole = useAuth((s) => s.currentWorkspaceRole);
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
  const setTheme = useSettings((s) => s.setTheme);
  const openNew = useTabs((s) => s.openNew);
  const environments = useEnvironments((s) => s.environments);
  const activeEnvId = useEnvironments((s) => s.activeId);
  const setActiveEnv = useEnvironments((s) => s.setActive);
  const [umOpen, setUmOpen] = useState(false);
  const [orgOpen, setOrgOpen] = useState(false);
  const [cpOpen, setCpOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const serverUrl = useSettings((s) => s.serverUrl);
  const [apiLive, setApiLive] = useState<boolean | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState<any>(null);
  const [updateDownloaded, setUpdateDownloaded] = useState<any>(null);
  const [updateProgress, setUpdateProgress] = useState<any>(null);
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
    api.onUpdateAvailable?.((info: any) => { console.log('[updater] Disponible:', info); setUpdateAvailable(info); });
    api.onProgress?.((p: any) => { console.log('[updater] Progreso:', p); setUpdateProgress(p); });
    api.onUpdateDownloaded?.((info: any) => { console.log('[updater] Descargada:', info); setUpdateDownloaded(info); setUpdateProgress(null); });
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
  const close = useTabs((s) => s.close);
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
  const antdTheme = isDark ? theme.darkAlgorithm : theme.defaultAlgorithm;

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
    { id: "users", label: "Gestión de usuarios", run: () => setUmOpen(true) },
    { id: "orgs", label: "Gestión de organizaciones", run: () => setOrgOpen(true) },
  ];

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
    <ConfigProvider
      theme={{
        algorithm: antdTheme,
        token: { colorPrimary: "#ff6c37", borderRadius: 6, fontSize: 13 },
      }}
    >
      <Layout
        style={{
          height: "100vh",
          overflow: "hidden",
          background: isDark ? "#1e1e1e" : "#f5f5f5",
        }}
      >
        {/* Header */}
        <Layout.Header
          style={{
            height: 40,
            lineHeight: "40px",
            padding: "0 12px",
            background: isDark ? "#252526" : "#ffffff",
            borderBottom: `1px solid ${isDark ? "#3c3c3c" : "#e0e0e0"}`,
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <Typography.Text
            strong
            style={{ color: isDark ? "#fff" : "#000", marginRight: 8 }}
          >
            RESTbox
          </Typography.Text>
          <Input
            size="small"
            prefix={<Search size={14} />}
            placeholder="Buscar..."
            style={{ width: 220 }}
          />
          <div style={{ flex: 1 }} />
          <Select
            size="small"
            value={activeEnvId || undefined}
            onChange={setActiveEnv}
            placeholder="Entorno"
            style={{ width: 160 }}
            options={environments.map((e) => ({ value: e.id, label: e.name }))}
            allowClear
          />
          {remote && (
            <>
              <Select
                size="small"
                value={currentOrgId || undefined}
                onChange={setOrg}
                placeholder="Organization"
                style={{ width: 160 }}
                options={organizations.map((o: any) => ({
                  value: o.id,
                  label: o.name,
                }))}
              />
              <Select
                size="small"
                value={currentWorkspaceId || undefined}
                onChange={setWorkspace}
                placeholder="Workspace"
                style={{ width: 160 }}
                options={workspaces.map((w: any) => ({
                  value: w.id,
                  label: w.name,
                }))}
              />
            </>
          )}
          <Tooltip title="Organizaciones">
            <Button
              size="small"
              icon={<Building2 size={14} />}
              onClick={async () => {
                if (!remote) {
                  let ok = await useAuth.getState().remoteLogin('admin', 'admin');
                  if (!ok) {
                    await useAuth.getState().remoteRegister('admin', 'admin', 'Admin');
                    ok = await useAuth.getState().remoteLogin('admin', 'admin');
                  }
                  if (!ok) { message.warning('Iniciá sesión en el servidor para gestionar organizaciones'); return; }
                }
                setOrgOpen(true);
              }}
            />
          </Tooltip>
          {(!remote || currentOrgRole === 'admin' || currentOrgRole === 'owner' || currentWorkspaceRole === 'admin' || currentWorkspaceRole === 'owner') && (
            <Tooltip title="Usuarios">
              <Button
                size="small"
                icon={<Users size={14} />}
                onClick={() => setUmOpen(true)}
              />
            </Tooltip>
          )}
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
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background:
                    apiLive === null ? "#888" : apiLive ? "#52c41a" : "#ff4d4f",
                  boxShadow: apiLive ? "0 0 6px #52c41a" : "none",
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
          {updateDownloaded && (
            <Button size="small" type="primary" icon={<CheckCircle size={14} />} onClick={() => (window as any).api.updater.quitAndInstall()}>
              Instalar y reiniciar
            </Button>
          )}
          {updateAvailable && !updateDownloaded && (
            <Popover
              trigger="hover"
              placement="bottomRight"
              content={
                <div style={{ width: 220 }}>
                  <div style={{ fontSize: 12, marginBottom: 6 }}>Descargando actualización...</div>
                  <Progress percent={Math.round(updateProgress?.percent || 0)} size="small" />
                  {updateProgress && (
                    <div style={{ fontSize: 11, color: '#888', marginTop: 4 }}>
                      {(updateProgress.transferred / 1024 / 1024).toFixed(1)} / {(updateProgress.total / 1024 / 1024).toFixed(1)} MB
                      {updateProgress.bytesPerSecond ? ` · ${(updateProgress.bytesPerSecond / 1024 / 1024).toFixed(1)} MB/s` : ''}
                    </div>
                  )}
                </div>
              }
            >
              <Button size="small" icon={<Download size={14} />} style={{ color: '#faad14' }}>
                {updateProgress ? `${Math.round(updateProgress.percent || 0)}%` : 'Actualizando'}
              </Button>
            </Popover>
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
            <Panel
              defaultSize="20%"
              minSize="12%"
              maxSize="40%"
              style={{ overflow: "hidden" }}
            >
              <Sidebar
                runnerOpen={runnerOpen}
                setRunnerOpen={setRunnerOpen}
                wsOpen={wsOpen}
                setWsOpen={setWsOpen}
              />
            </Panel>
            <PanelResizeHandle
              style={{
                width: 4,
                background: isDark ? "#3c3c3c" : "#e0e0e0",
                cursor: "col-resize",
              }}
            />
            <Panel defaultSize={80} minSize={40} style={{ overflow: "hidden" }}>
              <MainPane />
            </Panel>
          </PanelGroup>
        </Layout>
      </Layout>
      <UserManagement open={umOpen} onClose={() => setUmOpen(false)} />
      <CommandPalette
        open={cpOpen}
        onClose={() => setCpOpen(false)}
        commands={commands}
      />
      <Settings open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <OrgManagement open={orgOpen} onClose={() => setOrgOpen(false)} />
    </ConfigProvider>
  );
}
