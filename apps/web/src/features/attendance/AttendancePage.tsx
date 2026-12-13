import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/ui/DataTable';
import { Badge, Button, Card, CardContent, Input, Modal, Select } from '@/components/ui/primitives';
import { useAuth } from '@/features/auth/AuthContext';
import { apiRequest } from '@/lib/api';
import { formatDate } from '@/lib/utils';

interface AttendanceRow {
  id: string;
  date: string;
  status: string;
  remarks?: string;
  student: { id: string; studentCode: string; firstNameAr: string; lastNameAr: string; firstNameFr: string; lastNameFr: string };
  schoolClass: { id: string; name: string };
  justification?: { id: string; reason: string; status: string } | null;
}

export function AttendancePage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'ar' ? 'AR' : 'FR';
  const { hasPermission } = useAuth();
  const qc = useQueryClient();
  const [justifyTarget, setJustifyTarget] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [dateInput, setDateInput] = useState(new Date().toISOString().slice(0, 10));

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['attendance'],
    queryFn: () => apiRequest<AttendanceRow[]>('/attendance'),
  });

  const { data: classes } = useQuery({
    queryKey: ['academic-classes'],
    queryFn: () => apiRequest<Array<{ id: string; name: string }>>('/academics/classes'),
    enabled: hasPermission('attendance.record'),
  });

  const { data: students } = useQuery({
    queryKey: ['students-for-att', selectedClass],
    queryFn: () =>
      apiRequest<{ items: Array<{ id: string; firstNameFr: string; lastNameFr: string; firstNameAr: string; lastNameAr: string }> }>(
        `/students?classId=${selectedClass}`,
      ),
    enabled: Boolean(selectedClass) && hasPermission('attendance.record'),
  });

  const [statuses, setStatuses] = useState<Record<string, string>>({});

  const batchMut = useMutation({
    mutationFn: () =>
      apiRequest('/attendance/batch', {
        method: 'POST',
        body: JSON.stringify({
          classId: selectedClass,
          date: dateInput,
          records: (students?.items ?? []).map((s) => ({
            studentId: s.id,
            status: statuses[s.id] ?? 'PRESENT',
          })),
        }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['attendance'] }),
  });

  const justifyMut = useMutation({
    mutationFn: () =>
      apiRequest(`/attendance/${justifyTarget}/justify`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    onSuccess: () => {
      setJustifyTarget(null);
      setReason('');
      void qc.invalidateQueries({ queryKey: ['attendance'] });
    },
  });

  const reviewMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'APPROVED' | 'REJECTED' }) =>
      apiRequest(`/attendance/justifications/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['attendance'] }),
  });

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-slate-900">{t('nav.attendance')}</h1>

      {hasPermission('attendance.record') && (
        <Card>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <Select className="w-56" value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)}>
                <option value="">-- Classe / القسم --</option>
                {(classes ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
              <Input type="date" className="w-44" value={dateInput} onChange={(e) => setDateInput(e.target.value)} />
              {selectedClass && (students?.items.length ?? 0) > 0 && (
                <Button onClick={() => batchMut.mutate()} disabled={batchMut.isPending}>
                  {t('app.save')}
                </Button>
              )}
            </div>

            {selectedClass && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {(students?.items ?? []).map((s) => (
                  <div key={s.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-sm">
                    <span>{lang === 'AR' ? `${s.firstNameAr} ${s.lastNameAr}` : `${s.firstNameFr} ${s.lastNameFr}`}</span>
                    <Select
                      className="w-32"
                      value={statuses[s.id] ?? 'PRESENT'}
                      onChange={(e) => setStatuses({ ...statuses, [s.id]: e.target.value })}
                    >
                      <option value="PRESENT">{t('statuses.PRESENT')}</option>
                      <option value="ABSENT">{t('statuses.ABSENT')}</option>
                      <option value="LATE">{t('statuses.LATE')}</option>
                    </Select>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <DataTable
        data={data ?? []}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        columns={[
          { key: 'date', header: 'Date', render: (r) => formatDate(r.date, lang) },
          {
            key: 'student',
            header: t('nav.students'),
            render: (r) =>
              lang === 'AR'
                ? `${r.student.firstNameAr} ${r.student.lastNameAr}`
                : `${r.student.firstNameFr} ${r.student.lastNameFr}`,
          },
          { key: 'class', header: 'Classe', render: (r) => r.schoolClass.name },
          {
            key: 'status',
            header: 'Statut',
            render: (r) => (
              <Badge tone={r.status === 'PRESENT' ? 'success' : r.status === 'EXCUSED' ? 'info' : 'danger'}>
                {t(`statuses.${r.status}`)}
              </Badge>
            ),
          },
          {
            key: 'justification',
            header: 'Justification',
            render: (r) => {
              if (r.justification) {
                return (
                  <div className="flex items-center gap-2 text-xs">
                    <span>{r.justification.reason} ({r.justification.status})</span>
                    {hasPermission('attendance.review') && r.justification.status === 'PENDING' && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => reviewMut.mutate({ id: r.justification!.id, status: 'APPROVED' })}>✓</Button>
                        <Button size="sm" variant="outline" onClick={() => reviewMut.mutate({ id: r.justification!.id, status: 'REJECTED' })}>✕</Button>
                      </>
                    )}
                  </div>
                );
              }
              if (hasPermission('attendance.justify') && (r.status === 'ABSENT' || r.status === 'LATE')) {
                return (
                  <Button size="sm" variant="outline" onClick={() => setJustifyTarget(r.id)}>
                    Justifier
                  </Button>
                );
              }
              return '—';
            },
          },
        ]}
      />

      <Modal open={Boolean(justifyTarget)} onClose={() => setJustifyTarget(null)} title="Justifier l'absence / تبرير الغياب">
        <div className="space-y-3">
          <Input placeholder="Motif / السبب" value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setJustifyTarget(null)}>{t('app.cancel')}</Button>
            <Button onClick={() => justifyMut.mutate()} disabled={!reason.trim()}>{t('app.save')}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
