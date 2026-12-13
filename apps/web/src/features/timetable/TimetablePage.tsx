import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/primitives';
import { apiRequest } from '@/lib/api';

interface TimetableEntryRow {
  id: string;
  schoolClass: { name: string };
  subject: { nameAr: string; nameFr: string };
  teacher: { firstNameFr: string; lastNameFr: string };
  classroom: { name: string };
  slot: { dayOfWeek: string; startTime: string; endTime: string };
}

export function TimetablePage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'ar' ? 'AR' : 'FR';

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['timetable'],
    queryFn: () => apiRequest<TimetableEntryRow[]>('/timetable'),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-slate-900">{t('nav.timetable')}</h1>
      <DataTable
        data={data ?? []}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        columns={[
          { key: 'day', header: 'Jour', render: (r) => <Badge tone="info">{r.slot.dayOfWeek}</Badge> },
          { key: 'time', header: 'Horaire', render: (r) => `${r.slot.startTime} - ${r.slot.endTime}` },
          { key: 'class', header: 'Classe', render: (r) => r.schoolClass.name },
          { key: 'subject', header: 'Matière', render: (r) => (lang === 'AR' ? r.subject.nameAr : r.subject.nameFr) },
          { key: 'teacher', header: t('nav.teachers'), render: (r) => `${r.teacher.firstNameFr} ${r.teacher.lastNameFr}` },
          { key: 'room', header: 'Salle', render: (r) => r.classroom.name },
        ]}
      />
    </div>
  );
}
