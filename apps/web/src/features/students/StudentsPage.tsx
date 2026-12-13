import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Plus, Trash2 } from 'lucide-react';
import { DataTable, ColumnDef } from '@/components/ui/DataTable';
import { Badge, Button, Input, Modal, Select } from '@/components/ui/primitives';
import { useAuth } from '@/features/auth/AuthContext';
import { apiRequest } from '@/lib/api';

interface StudentRow {
  id: string;
  studentCode: string;
  firstNameAr: string;
  lastNameAr: string;
  firstNameFr: string;
  lastNameFr: string;
  gender: 'MALE' | 'FEMALE';
  isActive: boolean;
  enrollments?: Array<{ schoolClass?: { name: string }; academicYear?: { name: string } }>;
}

const createStudentSchema = z.object({
  studentCode: z.string().min(3),
  firstNameAr: z.string().min(1),
  lastNameAr: z.string().min(1),
  firstNameFr: z.string().min(1),
  lastNameFr: z.string().min(1),
  birthDate: z.string().min(4),
  gender: z.enum(['MALE', 'FEMALE']),
  address: z.string().optional(),
});

type CreateStudentForm = z.infer<typeof createStudentSchema>;

export function StudentsPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'ar' ? 'AR' : 'FR';
  const { hasPermission } = useAuth();
  const qc = useQueryClient();
  const [openCreate, setOpenCreate] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['students'],
    queryFn: () => apiRequest<{ items: StudentRow[]; total: number }>('/students?limit=100'),
  });

  const createMut = useMutation({
    mutationFn: (body: CreateStudentForm) =>
      apiRequest('/students', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => {
      setOpenCreate(false);
      void qc.invalidateQueries({ queryKey: ['students'] });
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiRequest(`/students/${id}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['students'] }),
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm<CreateStudentForm>({
    resolver: zodResolver(createStudentSchema),
    defaultValues: { gender: 'MALE' },
  });

  const columns: ColumnDef<StudentRow>[] = [
    {
      key: 'code',
      header: t('modules.studentCode'),
      sortValue: (r) => r.studentCode,
      render: (r) => <span className="font-mono text-xs font-semibold">{r.studentCode}</span>,
    },
    {
      key: 'name',
      header: t('nav.students'),
      sortValue: (r) => r.lastNameFr,
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900">
            {lang === 'AR' ? `${r.firstNameAr} ${r.lastNameAr}` : `${r.firstNameFr} ${r.lastNameFr}`}
          </div>
          <div className="text-xs text-slate-400">
            {lang === 'AR' ? `${r.firstNameFr} ${r.lastNameFr}` : `${r.firstNameAr} ${r.lastNameAr}`}
          </div>
        </div>
      ),
    },
    {
      key: 'class',
      header: t('nav.academics'),
      render: (r) =>
        r.enrollments?.[0] ? (
          <Badge tone="info">
            {r.enrollments[0].schoolClass?.name} ({r.enrollments[0].academicYear?.name})
          </Badge>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
    {
      key: 'status',
      header: t('statuses.ACTIVE'),
      render: (r) => <Badge tone={r.isActive ? 'success' : 'neutral'}>{r.isActive ? t('statuses.ACTIVE') : t('statuses.INACTIVE')}</Badge>,
    },
    ...(hasPermission('students.update')
      ? [
          {
            key: 'actions',
            header: t('app.actions'),
            render: (r: StudentRow) => (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  if (window.confirm(t('app.confirm') + '?')) {
                    deleteMut.mutate(r.id);
                  }
                }}
              >
                <Trash2 className="h-4 w-4 text-red-500" />
              </Button>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900">{t('modules.studentsTitle')}</h1>
        {hasPermission('students.create') && (
          <Button onClick={() => { reset(); setOpenCreate(true); }}>
            <Plus className="h-4 w-4" />
            {t('modules.addStudent')}
          </Button>
        )}
      </div>

      <DataTable
        data={data?.items ?? []}
        columns={columns}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        searchFilter={(r, q) =>
          `${r.studentCode} ${r.firstNameFr} ${r.lastNameFr} ${r.firstNameAr} ${r.lastNameAr}`
            .toLowerCase()
            .includes(q)
        }
      />

      <Modal open={openCreate} onClose={() => setOpenCreate(false)} title={t('modules.addStudent')}>
        <form onSubmit={handleSubmit((v) => createMut.mutate(v))} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium">{t('modules.studentCode')}</label>
              <Input placeholder="STU-2026-010" {...register('studentCode')} />
              {errors.studentCode && <p className="text-xs text-red-600">{errors.studentCode.message}</p>}
            </div>
            <div>
              <label className="text-xs font-medium">{t('modules.birthDate')}</label>
              <Input type="date" {...register('birthDate')} />
            </div>
            <div>
              <label className="text-xs font-medium">{t('modules.firstNameFr')}</label>
              <Input {...register('firstNameFr')} />
            </div>
            <div>
              <label className="text-xs font-medium">{t('modules.lastNameFr')}</label>
              <Input {...register('lastNameFr')} />
            </div>
            <div>
              <label className="text-xs font-medium">{t('modules.firstNameAr')}</label>
              <Input {...register('firstNameAr')} />
            </div>
            <div>
              <label className="text-xs font-medium">{t('modules.lastNameAr')}</label>
              <Input {...register('lastNameAr')} />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium">{t('modules.gender')}</label>
            <Select {...register('gender')}>
              <option value="MALE">{t('modules.male')}</option>
              <option value="FEMALE">{t('modules.female')}</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>{t('app.cancel')}</Button>
            <Button type="submit" disabled={createMut.isPending}>{t('app.save')}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
