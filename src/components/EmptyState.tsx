import { Typography } from 'antd';
import { Inbox } from 'lucide-react';

export default function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div style={{ padding: 16, textAlign: 'center', color: 'var(--rb-text-muted)' }}>
      <Inbox size={24} style={{ marginBottom: 8, opacity: 0.5 }} />
      <Typography.Text style={{ display: 'block', fontSize: 12, color: 'var(--rb-text-muted)' }}>{title}</Typography.Text>
      {description && <Typography.Text style={{ display: 'block', fontSize: 11, color: '#666', marginTop: 4 }}>{description}</Typography.Text>}
    </div>
  );
}