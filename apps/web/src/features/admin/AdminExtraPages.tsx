import React, { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/ui/DataTable';
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Select } from '@/components/ui/primitives';
import { apiRequest } from '@/lib/api';
import { formatDate } from '@/lib/utils';

export function AuditPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'ar' ? 'AR' : 'FR';

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: () =>
      apiRequest<{
        items: Array<{
          id: string;
          action: string;
          entity: string;
          entityId?: string;
          createdAt: string;
          actor?: { email: string } | null;
        }>;
      }>('/audit?limit=50'),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-slate-900">{t('modules.auditTitle')}</h1>
      <DataTable
        data={data?.items ?? []}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        columns={[
          { key: 'time', header: 'Date', render: (r) => formatDate(r.createdAt, lang) },
          { key: 'actor', header: 'Acteur', render: (r) => r.actor?.email ?? 'SYSTEM' },
          { key: 'action', header: 'Action', render: (r) => <span className="font-mono text-xs font-semibold">{r.action}</span> },
          { key: 'entity', header: 'Entité', render: (r) => r.entity },
        ]}
      />
    </div>
  );
}

export function SettingsPage() {
  const { t } = useTranslation();
  const { data } = useQuery({
    queryKey: ['school-settings'],
    queryFn: () =>
      apiRequest<{
        schoolNameAr: string;
        schoolNameFr: string;
        addressAr?: string;
        addressFr?: string;
        phone?: string;
        email?: string;
        defaultLanguage: 'AR' | 'FR';
        currency: string;
      }>('/school-settings'),
  });

  const [form, setForm] = useState({
    schoolNameAr: '',
    schoolNameFr: '',
    phone: '',
    email: '',
    defaultLanguage: 'FR',
    currency: 'TND',
  });
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (data) {
      setForm({
        schoolNameAr: data.schoolNameAr ?? '',
        schoolNameFr: data.schoolNameFr ?? '',
        phone: data.phone ?? '',
        email: data.email ?? '',
        defaultLanguage: data.defaultLanguage ?? 'FR',
        currency: data.currency ?? 'TND',
      });
    }
  }, [data]);

  const updateMut = useMutation({
    mutationFn: () =>
      apiRequest('/school-settings', { method: 'PATCH', body: JSON.stringify(form) }),
    onSuccess: () => setSaved(true),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-slate-900">{t('modules.settingsTitle')}</h1>
      <Card className="max-w-2xl">
        <CardHeader><CardTitle>{t('modules.settingsTitle')}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {saved && <div className="rounded bg-emerald-50 p-2 text-xs text-emerald-700">Enregistré / تم الحفظ</div>}
          <Input placeholder="Nom FR" value={form.schoolNameFr} onChange={(e) => setForm({ ...form, schoolNameFr: e.target.value })} />
          <Input placeholder="الاسم بالعربية" value={form.schoolNameAr} onChange={(e) => setForm({ ...form, schoolNameAr: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input placeholder="Téléphone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <Input placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <Select value={form.defaultLanguage} onChange={(e) => setForm({ ...form, defaultLanguage: e.target.value })}>
            <option value="FR">Français (LTR)</option>
            <option value="AR">العربية (RTL)</option>
          </Select>
          <Button onClick={() => updateMut.mutate()} disabled={updateMut.isPending}>{t('app.save')}</Button>
        </CardContent>
      </Card>
    </div>
  );
}
