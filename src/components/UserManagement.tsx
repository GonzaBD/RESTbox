import { useState } from 'react';
import { Modal, Table, Button, Input, Select, Space, Tag, message, Form } from 'antd';
import { useAuth } from '../stores/auth';
import type { User } from '../types/models';

export default function UserManagement({ open, onClose, embedded }: { open: boolean; onClose: () => void; embedded?: boolean }) {
  const users = useAuth(s => s.users);
  const currentUser = useAuth(s => s.currentUser);
  const register = useAuth(s => s.register);
  const updateUser = useAuth(s => s.updateUser);
  const deleteUser = useAuth(s => s.deleteUser);

  const [creating, setCreating] = useState(false);
  const [form] = Form.useForm();

  const handleCreate = async () => {
    const vals = await form.validateFields();
    const u = await register(vals.username, vals.password, vals.role, vals.displayName);
    if (!u) { message.error('El usuario ya existe'); return; }
    message.success('Usuario creado');
    form.resetFields();
    setCreating(false);
  };

  const columns = [
    { title: 'Usuario', dataIndex: 'username' },
    { title: 'Nombre', dataIndex: 'displayName' },
    { title: 'Rol', dataIndex: 'role', render: (r: string) => <Tag color={r === 'admin' ? 'red' : r === 'editor' ? 'blue' : 'default'}>{r}</Tag> },
    { title: 'Acciones', render: (_: any, u: User) => (
      <Space>
        <Button size="small" onClick={async () => {
          const newRole = u.role === 'admin' ? 'editor' : 'admin';
          await updateUser(u.id, { role: newRole });
          message.success('Rol actualizado');
        }} disabled={u.id === currentUser?.id}>Cambiar rol</Button>
        <Button size="small" danger onClick={async () => { await deleteUser(u.id); message.success('Eliminado'); }} disabled={u.id === currentUser?.id}>Eliminar</Button>
      </Space>
    )},
  ];

  const content = (
    <>
      <Button type="primary" onClick={() => setCreating(!creating)} style={{ marginBottom: 12 }}>{creating ? 'Cancelar' : 'Nuevo usuario'}</Button>
      {creating && (
        <Form form={form} layout="vertical" onFinish={handleCreate} style={{ marginBottom: 12 }}>
          <Form.Item name="username" rules={[{ required: true }]}><Input placeholder="Usuario" /></Form.Item>
          <Form.Item name="displayName"><Input placeholder="Nombre visible" /></Form.Item>
          <Form.Item name="password" rules={[{ required: true }]}><Input.Password placeholder="Contraseña" /></Form.Item>
          <Form.Item name="role" initialValue="editor"><Select options={[{value:'admin',label:'Admin'},{value:'editor',label:'Editor'},{value:'viewer',label:'Lector'}]} /></Form.Item>
          <Button htmlType="submit" type="primary">Crear</Button>
        </Form>
      )}
      <Table size="small" locale={{ emptyText: 'Sin usuarios registrados' }} dataSource={users} columns={columns} rowKey="id" pagination={false} />
    </>
  );
  return embedded ? content : (<Modal title="Gestión de usuarios" open={open} onCancel={onClose} width={700} footer={null}>{content}</Modal>);
}