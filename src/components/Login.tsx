import { useEffect, useState } from "react";
import {
  Card,
  Input,
  Button,
  Form,
  message,
  Typography,
  Space,
  Divider,
  ConfigProvider,
} from "antd";
import { Lock, Mail, User, Rocket, Box, X } from "lucide-react";
import { useAuth } from "../stores/auth";
import { useSettings } from "../stores/settings";
import { listAccounts, forgetAccount, type KnownAccount } from "../services/accounts";
import { antdThemeFor, lagoon } from "../theme/tokens";
import esES from "antd/locale/es_ES";

export default function Login() {
  const login = useAuth((s) => s.login);
  const register = useAuth((s) => s.register);
  const remoteLogin = useAuth((s) => s.remoteLogin);
  const remoteRegister = useAuth((s) => s.remoteRegister);
  const quickLogin = useAuth((s) => s.quickLogin);
  const theme = useSettings((s) => s.theme);
  const [form] = Form.useForm();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [loading, setLoading] = useState(false);
  const [accounts, setAccounts] = useState<KnownAccount[]>([]);
  const [view, setView] = useState<"cards" | "form">("form");
  const [busyId, setBusyId] = useState<string | null>(null);
  const showCards = view === "cards" && accounts.length > 0;

  useEffect(() => {
    listAccounts().then((l) => {
      setAccounts(l);
      setView(l.length ? "cards" : "form");
    });
  }, []);

  const enter = async (a: KnownAccount) => {
    setBusyId(a.userId);
    const res = await quickLogin(a.userId);
    setBusyId(null);
    if (res === "expired") {
      setAccounts(await listAccounts());
      form.setFieldsValue({ username: a.email });
      setView("form");
      message.warning("La sesión de esta cuenta venció. Ingresá la contraseña.");
    } else if (res === "error") {
      message.error("No se pudo conectar con el servidor");
    }
  };

  const forget = async (a: KnownAccount) => {
    await forgetAccount(a.userId);
    const left = await listAccounts();
    setAccounts(left);
    if (!left.length) setView("form");
  };

  const dark = theme === "dark";
  const pal = lagoon(dark ? 'dark' : 'light');
  const bg = `radial-gradient(1200px 600px at 20% 10%, ${pal.primarySubtle} 0%, ${pal.background} 52%, ${pal.background} 100%)`;

  const onFinish = async (vals: any) => {
    setLoading(true);
    try {
      if (mode === "login") {
        let ok = await remoteLogin(vals.username, vals.password);
        if (!ok) ok = await login(vals.username, vals.password);
        if (!ok) message.error("Credenciales inválidas");
      } else {
        let ok = await remoteRegister(
          vals.username,
          vals.password,
          vals.displayName,
        );
        if (!ok) {
          const u = await register(
            vals.username,
            vals.password,
            "editor",
            vals.displayName,
          );
          if (!u) message.error("El usuario ya existe");
          else {
            message.success("Cuenta creada. Iniciá sesión.");
            setMode("login");
          }
        } else {
          message.success("Account created");
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <ConfigProvider locale={esES} theme={antdThemeFor(dark ? 'dark' : 'light')}>
      <div
        style={{
          height: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: bg,
          padding: 24,
        }}
      >
        <Card
          style={{
            width: 400,
            borderRadius: 16,
            boxShadow: "0 20px 60px rgba(0,0,0,0.35)",
            background: pal.surfaceElevated,
            backdropFilter: "blur(12px)",
            border: `1px solid ${pal.border}`,
          }}
          bodyStyle={{ padding: 32 }}
        >
          <Space
            direction="vertical"
            size={4}
            style={{ width: "100%", textAlign: "center", marginBottom: 20 }}
          >
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: 56,
                height: 56,
                borderRadius: 14,
                background: pal.primary,
                margin: "0 auto 8px",
              }}
            >
              <Box size={28} color={pal.primaryText} />
            </div>
            <Typography.Title
              level={2}
              style={{ margin: 0, color: pal.text }}
            >
              RESTbox
            </Typography.Title>
            <Typography.Text style={{ color: pal.textSecondary }}>
              {mode === "login"
                ? "Iniciá sesión en tu espacio de trabajo"
                : "Creá tu cuenta"}
            </Typography.Text>
          </Space>

          {showCards && (
            <Space direction="vertical" size={8} style={{ width: "100%" }}>
              {accounts.map((a) => (
                <div
                  key={a.userId}
                  onClick={() => !busyId && enter(a)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    padding: 12,
                    borderRadius: 12,
                    cursor: busyId ? "wait" : "pointer",
                    border: `1px solid ${pal.border}`,
                    background: pal.surfaceHover,
                  }}
                >
                  <div
                    style={{
                      width: 40,
                      height: 40,
                      flexShrink: 0,
                      borderRadius: "50%",
                      background: pal.primary,
                      color: pal.primaryText,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontWeight: 600,
                    }}
                  >
                    {(a.name || a.email)[0]?.toUpperCase()}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, color: pal.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {a.name}
                    </div>
                    <div style={{ fontSize: 12, color: pal.textSecondary, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {a.email}
                    </div>
                  </div>
                  <Button
                    type="primary"
                    size="small"
                    icon={<Rocket size={14} />}
                    loading={busyId === a.userId}
                    onClick={(e) => { e.stopPropagation(); enter(a); }}
                  >
                    Ingresar
                  </Button>
                  <Button
                    type="text"
                    size="small"
                    title="Quitar esta cuenta de la lista"
                    icon={<X size={14} />}
                    onClick={(e) => { e.stopPropagation(); forget(a); }}
                  />
                </div>
              ))}
              <Button type="link" block onClick={() => setView("form")} style={{ color: pal.primaryActive }}>
                Usar otra cuenta
              </Button>
            </Space>
          )}

          {!showCards && (
          <>
          <Form form={form} layout="vertical" onFinish={onFinish} requiredMark={false}>
            <Form.Item
              name="username"
              rules={[{ required: true, message: "Email o usuario requerido" }]}
            >
              <Input
                size="large"
                autoComplete="off"
                prefix={<span style={{display:"inline-flex",alignItems:"center",height:"100%"}}><Mail size={16} color={pal.textMuted} /></span>}
                placeholder="Email o usuario"
                autoFocus
                style={{ borderRadius: 8, height: 44 }}
                styles={{ input: { lineHeight: "44px" } }}
              />
            </Form.Item>
            {mode === "register" && (
              <Form.Item name="displayName">
                <Input
                  size="large"
                  autoComplete="off"
                    prefix={<span style={{display:"inline-flex",alignItems:"center"}}><User size={16} color={pal.textMuted} /></span>}
                  placeholder="Nombre visible (opcional)"
                  style={{ borderRadius: 8, height: 44 }}
                styles={{ input: { lineHeight: "44px" } }}
                />
              </Form.Item>
            )}
            <Form.Item
              name="password"
              rules={[{ required: true, message: "Contraseña requerida" }]}
            >
              <Input.Password
                size="large"
                autoComplete="new-password"
                prefix={<span style={{display:"inline-flex",alignItems:"center",height:"100%"}}><Lock size={16} color={pal.textMuted} /></span>}
                placeholder="Contraseña"
                style={{ borderRadius: 8, height: 44 }}
                styles={{ input: { lineHeight: "44px" } }}
              />
            </Form.Item>
            <Form.Item style={{ marginBottom: 8 }}>
              <Button
                type="primary"
                size="large"
                htmlType="submit"
                loading={loading}
                block
                icon={<Rocket size={16} />}
                style={{ height: 44 }}
              >
                {mode === "login" ? "Iniciar sesión" : "Crear cuenta"}
              </Button>
            </Form.Item>
          </Form>

          <Divider
            plain
            style={{ color: pal.textMuted, margin: "8px 0" }}
          />

          <Button
            type="link"
            block
            onClick={() => setMode(mode === "login" ? "register" : "login")}
            style={{ color: pal.primaryActive }}
          >
            {mode === "login"
              ? "¿No tenés cuenta? Registrate"
              : "¿Ya tenés cuenta? Iniciá sesión"}
          </Button>
          {accounts.length > 0 && (
            <Button type="link" block onClick={() => setView("cards")} style={{ color: pal.primaryActive }}>
              Volver a las cuentas guardadas
            </Button>
          )}
          </>
          )}
        </Card>
      </div>
    </ConfigProvider>
  );
}
