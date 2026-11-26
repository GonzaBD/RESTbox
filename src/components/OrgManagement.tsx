import { useEffect, useState } from 'react';
import { Modal, Input, Select, Button, Space, message, List, Tag, Popconfirm } from 'antd';
import { useAuth } from '../stores/auth';
import { remoteApi } from '../services/remoteApi';

export default function OrgManagement({ open, onClose }: { open: boolean; onClose: () => void }) {
  const auth = useAuth();
  const [orgs, setOrgs] = useState<any[]>(auth.organizations);
  const [members, setMembers] = useState<any[]>([]);
  const [newOrgName, setNewOrgName] = useState('');
  const [newOrgSlug, setNewOrgSlug] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('editor');
  const [newWsName, setNewWsName] = useState('');
  const [loading, setLoading] = useState(false);

  const currentOrgId = auth.currentOrgId;

  const refreshOrgs = async () => {
    await auth.loadOrgs();
    setOrgs(useAuth.getState().organizations);
  };

  const refreshMembers = async () => {
    if (!currentOrgId) return;
    try {
      const m = await remoteApi.listOrgMembers(currentOrgId);
      setMembers(m);
    } catch (e: any) { message.error(e.message); }
  };

  useEffect(() => {
    if (open) {
      refreshOrgs();
      refreshMembers();
    }
  }, [open, currentOrgId]);

  const createOrg = async () => {
    if (!newOrgName || !newOrgSlug) { message.error('Nombre y slug requeridos'); return; }
    setLoading(true);
    try {
      await remoteApi.createOrg({ name: newOrgName, slug: newOrgSlug });
      message.success('Organización creada');
      setNewOrgName(''); setNewOrgSlug('');
      await refreshOrgs();
    } catch (e: any) { message.error(e.message); }
    finally { setLoading(false); }
  };

  const createWorkspace = async () => {
    if (!currentOrgId || !newWsName) { message.error('Nombre de workspace requerido'); return; }
    setLoading(true);
    try {
      await remoteApi.createWorkspace({ organizationId: currentOrgId, name: newWsName });
      message.success('Workspace creado');
      setNewWsName('');
      await auth.loadWorkspaces(currentOrgId);
    } catch (e: any) { message.error(e.message); }
    finally { setLoading(false); }
  };

  const invite = async () => {
    if (!currentOrgId || !inviteEmail) { message.error('Email requerido'); return; }
    setLoading(true);
    try {
      await remoteApi.inviteOrgMember(currentOrgId, { email: inviteEmail, role: inviteRole });
      message.success('Miembro invitado');
      setInviteEmail('');
      await refreshMembers();
    } catch (e: any) { message.error(e.message); }
    finally { setLoading(false); }
  };

  const removeMember = async (userId: string) => {
    if (!currentOrgId) return;
    try {
      await remoteApi.removeOrgMember(currentOrgId, userId);
      message.success('Miembro eliminado');
      await refreshMembers();
    } catch (e: any) { message.error(e.message); }
  };

  return (
    <Modal title="Gestión de organizaciones" open={open} onCancel={onClose} footer={null} width={720}>
      {!auth.remote && (
        <div style={{ color: '#faad14', marginBottom: 12 }}>
          Iniciá sesión con una cuenta del servidor para gestionar organizaciones.
        </div>
      )}
      <Space direction="vertical" style={{ width: '100%' }} size="middle">
        <div>
          <h4>Crear organización</h4>
          <Space>
            <Input placeholder="Nombre" value={newOrgName} onChange={e => setNewOrgName(e.target.value)} />
            <Input placeholder="Slug" value={newOrgSlug} onChange={e => setNewOrgSlug(e.target.value)} />
            <Button type="primary" loading={loading} onClick={createOrg}>Crear</Button>
          </Space>
        </div>

        <div>
          <h4>Organización actual</h4>
          <Select
            style={{ width: 240 }}
            value={currentOrgId || undefined}
            onChange={(v) => auth.setOrg(v)}
            options={orgs.map((o: any) => ({ value: o.id, label: o.name }))}
            placeholder="Seleccionar organización"
          />
        </div>

        {currentOrgId && (
          <>
            <div>
              <h4>Crear workspace</h4>
              <Space>
                <Input placeholder="Nombre del workspace" value={newWsName} onChange={e => setNewWsName(e.target.value)} />
                <Button loading={loading} onClick={createWorkspace}>Crear</Button>
              </Space>
            </div>

            <div>
              <h4>Invitar miembro</h4>
              <Space>
                <Input placeholder="Email" value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} />
                <Select value={inviteRole} onChange={setInviteRole} style={{ width: 120 }}
                  options={[{ value: 'admin', label: 'Admin' }, { value: 'editor', label: 'Editor' }, { value: 'viewer', label: 'Lector' }]} />
                <Button type="primary" loading={loading} onClick={invite}>Invitar</Button>
              </Space>
              <div style={{ fontSize: 11, color: '#888', marginTop: 4 }}>El usuario debe estar registrado primero.</div>
            </div>

            <div>
              <h4>Miembros</h4>
              <List
                dataSource={members}
                renderItem={(m: any) => (
                  <List.Item actions={
                    m.user_id !== auth.currentUser?.id ? [
                      <Popconfirm title="¿Eliminar miembro?" onConfirm={() => removeMember(m.user_id)}>
                        <Button size="small" danger>Eliminar</Button>
                      </Popconfirm>
                    ] : []
                  }>
                    <List.Item.Meta title={m.name || m.email} description={<><Tag>{m.role}</Tag> {m.email}</>} />
                  </List.Item>
                )}
              />
            </div>
          </>
        )}
      </Space>
    </Modal>
  );
}