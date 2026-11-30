import { useState } from "react";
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
  theme as antdTheme,
} from "antd";
import { Lock, Mail, User, Rocket, Box } from "lucide-react";
import { useAuth } from "../stores/auth";
import { useSettings } from "../stores/settings";

export default function Login() {
  const login = useAuth((s) => s.login);
  const register = useAuth((s) => s.register);
  const remoteLogin = useAuth((s) => s.remoteLogin);
  const remoteRegister = useAuth((s) => s.remoteRegister);
  const theme = useSettings((s) => s.theme);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [loading, setLoading] = useState(false);

  const dark = theme === "dark";
  const bg = dark
    ? "radial-gradient(1200px 600px at 20% 10%, #1f3a5f 0%, #0f172a 45%, #020617 100%)"
    : "radial-gradient(1200px 600px at 20% 10%, #dbeafe 0%, #f1f5f9 45%, #e2e8f0 100%)";

  const onFinish = async (vals: any) => {
    setLoading(true);
    try {
      if (mode === "login") {
        let ok = await remoteLogin(vals.username, vals.password);
        if (!ok) {
          // ensure a remote account exists for this user (best-effort)
          await remoteRegister(vals.username, vals.password, vals.username);
          ok = await remoteLogin(vals.username, vals.password);
        }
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
    <ConfigProvider
      theme={{
        algorithm: dark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
        token: { colorPrimary: "#3b82f6", borderRadius: 8 },
      }}
    >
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
            background: dark ? "rgba(15,23,42,0.85)" : "rgba(255,255,255,0.9)",
            backdropFilter: "blur(12px)",
            border: "1px solid " + (dark ? "#1e293b" : "#e2e8f0"),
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
                background: "linear-gradient(135deg,#3b82f6,#8b5cf6)",
                margin: "0 auto 8px",
              }}
            >
              <Box size={28} color="#fff" />
            </div>
            <Typography.Title
              level={2}
              style={{ margin: 0, color: dark ? "#f1f5f9" : "#0f172a" }}
            >
              RESTbox
            </Typography.Title>
            <Typography.Text style={{ color: dark ? "#94a3b8" : "#64748b" }}>
              {mode === "login"
                ? "Iniciá sesión en tu espacio de trabajo"
                : "Creá tu cuenta"}
            </Typography.Text>
          </Space>

          <Form layout="vertical" onFinish={onFinish} requiredMark={false}>
            <Form.Item
              name="username"
              rules={[{ required: true, message: "Email o usuario requerido" }]}
            >
              <Input
                size="large"
                autoComplete="off"
                prefix={<span style={{display:"inline-flex",alignItems:"center",height:"100%"}}><Mail size={16} color="#94a3b8" /></span>}
                placeholder="Email o usuario"
                style={{ borderRadius: 8, height: 44 }}
                styles={{ input: { lineHeight: "44px" } }}
              />
            </Form.Item>
            {mode === "register" && (
              <Form.Item name="displayName">
                <Input
                  size="large"
                  autoComplete="off"
                    prefix={<span style={{display:"inline-flex",alignItems:"center"}}><User size={16} color="#94a3b8" /></span>}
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
                prefix={<span style={{display:"inline-flex",alignItems:"center",height:"100%"}}><Lock size={16} color="#94a3b8" /></span>}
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
            style={{ color: dark ? "#475569" : "#cbd5e1", margin: "8px 0" }}
          />

          <Button
            type="link"
            block
            onClick={() => setMode(mode === "login" ? "register" : "login")}
            style={{ color: "#3b82f6" }}
          >
            {mode === "login"
              ? "¿No tenés cuenta? Registrate"
              : "¿Ya tenés cuenta? Iniciá sesión"}
          </Button>
        </Card>
      </div>
    </ConfigProvider>
  );
}
