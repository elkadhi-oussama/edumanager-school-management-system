import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Printer } from 'lucide-react';
import { DataTable } from '@/components/ui/DataTable';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Select } from '@/components/ui/primitives';
import { useAuth } from '@/features/auth/AuthContext';
import { apiRequest } from '@/lib/api';

interface GradeRow {
  id: string;
  numericScore?: string | null;
  descriptiveGrade?: string | null;
  status: 'DRAFT' | 'PUBLISHED';
  comments?: string;
  student: { id: string; studentCode: string; firstNameAr: string; lastNameAr: string; firstNameFr: string; lastNameFr: string };
  exam: {
    id: string;
    title: string;
    subject: { nameAr: string; nameFr: string };
    schoolClass: { name: string };
  };
}

export function GradingPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'ar' ? 'AR' : 'FR';
  const { hasPermission } = useAuth();
  const qc = useQueryClient();

  const [examId, setExamId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [numericScore, setNumericScore] = useState('');

  const { data: schemes } = useQuery({
    queryKey: ['grading-schemes'],
    queryFn: () => apiRequest<Array<{ id: string; name: string; mode: string; maximumScore?: string; passingScore?: string }>>('/grading-schemes'),
  });

  const { data: exams } = useQuery({
    queryKey: ['exams'],
    queryFn: () => apiRequest<Array<{ id: string; title: string; schoolClass: { name: string }; subject: { nameFr: string; nameAr: string } }>>('/exams'),
  });

  const { data: grades, isLoading, isError, refetch } = useQuery({
    queryKey: ['grades'],
    queryFn: () => apiRequest<GradeRow[]>('/grades'),
  });

  const { data: students } = useQuery({
    queryKey: ['students-grading'],
    queryFn: () => apiRequest<{ items: Array<{ id: string; studentCode: string; firstNameFr: string; lastNameFr: string }> }>('/students?limit=100'),
    enabled: hasPermission('grades.create'),
  });

  const saveGradeMut = useMutation({
    mutationFn: () =>
      apiRequest('/grades', {
        method: 'POST',
        body: JSON.stringify({ examId, studentId, numericScore: Number(numericScore) }),
      }),
    onSuccess: () => {
      setNumericScore('');
      void qc.invalidateQueries({ queryKey: ['grades'] });
    },
  });

  const publishMut = useMutation({
    mutationFn: (targetExamId: string) =>
      apiRequest(`/exams/${targetExamId}/publish-grades`, { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['grades'] }),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900">{t('modules.gradingTitle')}</h1>
        <Button variant="outline" className="no-print" onClick={() => window.print()}>
          <Printer className="h-4 w-4" />
          {t('app.print')}
        </Button>
      </div>

      <Card>
        <CardHeader><CardTitle>Systèmes d'évaluation / أنظمة التقييم</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {(schemes ?? []).map((s) => (
            <Badge key={s.id} tone="info">
              {s.name} — {s.mode === 'NUMERIC' ? `/${s.maximumScore}` : 'Descriptif'}
            </Badge>
          ))}
        </CardContent>
      </Card>

      {hasPermission('grades.create') && (
        <Card className="no-print">
          <CardContent className="flex flex-wrap items-center gap-3">
            <Select className="w-64" value={examId} onChange={(e) => setExamId(e.target.value)}>
              <option value="">-- Examen / الامتحان --</option>
              {(exams ?? []).map((ex) => (
                <option key={ex.id} value={ex.id}>{ex.title} ({ex.schoolClass.name})</option>
              ))}
            </Select>
            <Select className="w-56" value={studentId} onChange={(e) => setStudentId(e.target.value)}>
              <option value="">-- Élève / التلميذ --</option>
              {(students?.items ?? []).map((st) => (
                <option key={st.id} value={st.id}>{st.studentCode} - {st.firstNameFr} {st.lastNameFr}</option>
              ))}
            </Select>
            <Input type="number" step="0.25" className="w-28" placeholder="Note" value={numericScore} onChange={(e) => setNumericScore(e.target.value)} />
            <Button onClick={() => saveGradeMut.mutate()} disabled={!examId || !studentId || !numericScore}>
              {t('app.save')}
            </Button>
            {hasPermission('grades.publish') && examId && (
              <Button variant="secondary" onClick={() => publishMut.mutate(examId)}>
                {t('modules.publishGrades')}
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <DataTable
        data={grades ?? []}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        columns={[
          {
            key: 'student',
            header: t('nav.students'),
            render: (r) =>
              lang === 'AR'
                ? `${r.student.firstNameAr} ${r.student.lastNameAr}`
                : `${r.student.firstNameFr} ${r.student.lastNameFr}`,
          },
          { key: 'subject', header: 'Matière', render: (r) => (lang === 'AR' ? r.exam.subject.nameAr : r.exam.subject.nameFr) },
          { key: 'exam', header: 'Examen', render: (r) => r.exam.title },
          { key: 'score', header: 'Note', render: (r) => <span className="font-semibold">{r.numericScore ?? r.descriptiveGrade}</span> },
          {
            key: 'status',
            header: 'Statut',
            render: (r) => (
              <Badge tone={r.status === 'PUBLISHED' ? 'success' : 'warning'}>
                {t(`statuses.${r.status}`)}
              </Badge>
            ),
          },
        ]}
      />
    </div>
  );
}
