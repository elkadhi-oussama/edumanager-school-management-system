import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { DataTable } from '@/components/ui/DataTable';
import { Badge, Button, Input, Modal, Select } from '@/components/ui/primitives';
import { apiRequest } from '@/lib/api';

export function ParentsPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'ar' ? 'AR' : 'FR';
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ email: '', password: '', firstNameAr: '', lastNameAr: '', firstNameFr: '', lastNameFr: '', phone: '' });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['parents'],
    queryFn: () => apiRequest<{ items: Array<{ id: string; firstNameFr: string; lastNameFr: string; firstNameAr: string; lastNameAr: string; phone: string; studentParents: Array<{ student: { firstNameFr: string; lastNameFr: string } }> }> }>('/parents'),
  });

  const createMut = useMutation({
    mutationFn: () => apiRequest('/parents', { method: 'POST', body: JSON.stringify(form) }),
    onSuccess: () => { setOpen(false); void qc.invalidateQueries({ queryKey: ['parents'] }); },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-900">{t('nav.parents')}</h1>
        <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />{t('app.create')}</Button>
      </div>
      <DataTable
        data={data?.items ?? []}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        columns={[
          { key: 'name', header: t('nav.parents'), render: (r) => (lang === 'AR' ? `${r.firstNameAr} ${r.lastNameAr}` : `${r.firstNameFr} ${r.lastNameFr}`) },
          { key: 'phone', header: 'Téléphone', render: (r) => r.phone },
          { key: 'children', header: t('dashboard.myChildren'), render: (r) => r.studentParents.map((sp) => `${sp.student.firstNameFr} ${sp.student.lastNameFr}`).join(', ') || '—' },
        ]}
      />
      <Modal open={open} onClose={() => setOpen(false)} title={t('nav.parents')}>
        <div className="space-y-3">
          <Input placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input type="password" placeholder="Password (min 8)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <Input placeholder={t('modules.firstNameFr')} value={form.firstNameFr} onChange={(e) => setForm({ ...form, firstNameFr: e.target.value })} />
            <Input placeholder={t('modules.lastNameFr')} value={form.lastNameFr} onChange={(e) => setForm({ ...form, lastNameFr: e.target.value })} />
            <Input placeholder={t('modules.firstNameAr')} value={form.firstNameAr} onChange={(e) => setForm({ ...form, firstNameAr: e.target.value })} />
            <Input placeholder={t('modules.lastNameAr')} value={form.lastNameAr} onChange={(e) => setForm({ ...form, lastNameAr: e.target.value })} />
          </div>
          <Input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>{t('app.cancel')}</Button>
            <Button onClick={() => createMut.mutate()}>{t('app.save')}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export function TeachersPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'ar' ? 'AR' : 'FR';
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ email: '', password: '', employeeCode: '', firstNameAr: '', lastNameAr: '', firstNameFr: '', lastNameFr: '', specialization: '' });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['teachers'],
    queryFn: () => apiRequest<{ items: Array<{ id: string; employeeCode: string; firstNameFr: string; lastNameFr: string; firstNameAr: string; lastNameAr: string; specialization?: string }> }>('/teachers'),
  });

  const createMut = useMutation({
    mutationFn: () => apiRequest('/teachers', { method: 'POST', body: JSON.stringify(form) }),
    onSuccess: () => { setOpen(false); void qc.invalidateQueries({ queryKey: ['teachers'] }); },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-900">{t('nav.teachers')}</h1>
        <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />{t('app.create')}</Button>
      </div>
      <DataTable
        data={data?.items ?? []}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        columns={[
          { key: 'code', header: 'Code', render: (r) => <span className="font-mono text-xs">{r.employeeCode}</span> },
          { key: 'name', header: t('nav.teachers'), render: (r) => (lang === 'AR' ? `${r.firstNameAr} ${r.lastNameAr}` : `${r.firstNameFr} ${r.lastNameFr}`) },
          { key: 'spec', header: 'Spécialité', render: (r) => r.specialization ?? '—' },
        ]}
      />
      <Modal open={open} onClose={() => setOpen(false)} title={t('nav.teachers')}>
        <div className="space-y-3">
          <Input placeholder="Code (TCH-2026-002)" value={form.employeeCode} onChange={(e) => setForm({ ...form, employeeCode: e.target.value })} />
          <Input placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input type="password" placeholder="Password (min 10)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <Input placeholder={t('modules.firstNameFr')} value={form.firstNameFr} onChange={(e) => setForm({ ...form, firstNameFr: e.target.value })} />
            <Input placeholder={t('modules.lastNameFr')} value={form.lastNameFr} onChange={(e) => setForm({ ...form, lastNameFr: e.target.value })} />
            <Input placeholder={t('modules.firstNameAr')} value={form.firstNameAr} onChange={(e) => setForm({ ...form, firstNameAr: e.target.value })} />
            <Input placeholder={t('modules.lastNameAr')} value={form.lastNameAr} onChange={(e) => setForm({ ...form, lastNameAr: e.target.value })} />
          </div>
          <Input placeholder="Spécialité" value={form.specialization} onChange={(e) => setForm({ ...form, specialization: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>{t('app.cancel')}</Button>
            <Button onClick={() => createMut.mutate()}>{t('app.save')}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export function StaffPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'ar' ? 'AR' : 'FR';
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ email: '', password: '', employeeCode: '', firstNameAr: '', lastNameAr: '', firstNameFr: '', lastNameFr: '', department: 'SECRETARY', jobTitle: '' });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['staff'],
    queryFn: () => apiRequest<{ items: Array<{ id: string; employeeCode: string; firstNameFr: string; lastNameFr: string; firstNameAr: string; lastNameAr: string; department: string; jobTitle: string }> }>('/staff'),
  });

  const createMut = useMutation({
    mutationFn: () => apiRequest('/staff', { method: 'POST', body: JSON.stringify(form) }),
    onSuccess: () => { setOpen(false); void qc.invalidateQueries({ queryKey: ['staff'] }); },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-900">{t('nav.staff')}</h1>
        <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />{t('app.create')}</Button>
      </div>
      <DataTable
        data={data?.items ?? []}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        columns={[
          { key: 'code', header: 'Code', render: (r) => <span className="font-mono text-xs">{r.employeeCode}</span> },
          { key: 'name', header: t('nav.staff'), render: (r) => (lang === 'AR' ? `${r.firstNameAr} ${r.lastNameAr}` : `${r.firstNameFr} ${r.lastNameFr}`) },
          { key: 'dept', header: 'Département', render: (r) => <Badge tone="info">{r.department}</Badge> },
          { key: 'job', header: 'Poste', render: (r) => r.jobTitle },
        ]}
      />
      <Modal open={open} onClose={() => setOpen(false)} title={t('nav.staff')}>
        <div className="space-y-3">
          <Input placeholder="Code (STF-2026-010)" value={form.employeeCode} onChange={(e) => setForm({ ...form, employeeCode: e.target.value })} />
          <Input placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input type="password" placeholder="Password (min 10)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <Select value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })}>
            <option value="SECRETARY">SECRETARY</option>
            <option value="ACCOUNTANT">ACCOUNTANT</option>
            <option value="LIBRARIAN">LIBRARIAN</option>
            <option value="TRANSPORT_MANAGER">TRANSPORT_MANAGER</option>
            <option value="BUS_DRIVER">BUS_DRIVER</option>
            <option value="CAFETERIA_MANAGER">CAFETERIA_MANAGER</option>
            <option value="DISCIPLINE_OFFICER">DISCIPLINE_OFFICER</option>
          </Select>
          <Input placeholder="Job Title" value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <Input placeholder={t('modules.firstNameFr')} value={form.firstNameFr} onChange={(e) => setForm({ ...form, firstNameFr: e.target.value })} />
            <Input placeholder={t('modules.lastNameFr')} value={form.lastNameFr} onChange={(e) => setForm({ ...form, lastNameFr: e.target.value })} />
            <Input placeholder={t('modules.firstNameAr')} value={form.firstNameAr} onChange={(e) => setForm({ ...form, firstNameAr: e.target.value })} />
            <Input placeholder={t('modules.lastNameAr')} value={form.lastNameAr} onChange={(e) => setForm({ ...form, lastNameAr: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>{t('app.cancel')}</Button>
            <Button onClick={() => createMut.mutate()}>{t('app.save')}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export function UsersPage() {
  const { t } = useTranslation();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['users'],
    queryFn: () => apiRequest<{ items: Array<{ id: string; email: string; firstName: string; lastName: string; status: string; userRoles: Array<{ role: { name: string } }> }> }>('/users'),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-slate-900">{t('nav.users')}</h1>
      <DataTable
        data={data?.items ?? []}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        columns={[
          { key: 'email', header: t('auth.email'), render: (r) => r.email },
          { key: 'name', header: 'Nom', render: (r) => `${r.firstName} ${r.lastName}` },
          { key: 'role', header: 'Rôle', render: (r) => <Badge tone="info">{r.userRoles.map((ur) => ur.role.name).join(', ')}</Badge> },
          { key: 'status', header: 'Statut', render: (r) => <Badge tone={r.status === 'ACTIVE' ? 'success' : 'danger'}>{r.status}</Badge> },
        ]}
      />
    </div>
  );
}
