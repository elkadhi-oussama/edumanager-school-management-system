import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BookOpen, CheckCircle2 } from 'lucide-react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input } from '@/components/ui/primitives';
import { useAuth } from '@/features/auth/AuthContext';
import { apiRequest } from '@/lib/api';
import { formatDate } from '@/lib/utils';

export function ElearningPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'ar' ? 'AR' : 'FR';
  const { hasPermission } = useAuth();
  const qc = useQueryClient();
  const [submissionText, setSubmissionText] = useState<Record<string, string>>({});

  const { data: courses } = useQuery({
    queryKey: ['elearning-courses'],
    queryFn: () =>
      apiRequest<Array<{
        id: string;
        titleAr: string;
        titleFr: string;
        subject: { nameAr: string; nameFr: string };
        sections: Array<{ id: string; titleAr: string; titleFr: string; lessons: Array<{ id: string; titleAr: string; titleFr: string }> }>;
      }>>('/elearning/courses'),
  });

  const { data: assignments } = useQuery({
    queryKey: ['elearning-assignments'],
    queryFn: () =>
      apiRequest<Array<{
        id: string;
        titleAr: string;
        titleFr: string;
        instructions: string;
        dueDate: string;
        subject: { nameAr: string; nameFr: string };
        submissions: Array<{ id: string; status: string; score?: string }>;
      }>>('/elearning/assignments'),
  });

  const submitMut = useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) =>
      apiRequest(`/elearning/assignments/${id}/submit`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['elearning-assignments'] }),
  });

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-slate-900">{t('modules.elearningTitle')}</h1>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {(courses ?? []).map((c) => (
          <Card key={c.id}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-blue-600" />
                {lang === 'AR' ? c.titleAr : c.titleFr}
              </CardTitle>
              <p className="text-xs text-slate-500">{lang === 'AR' ? c.subject.nameAr : c.subject.nameFr}</p>
            </CardHeader>
            <CardContent className="space-y-2">
              {c.sections.map((sec) => (
                <div key={sec.id} className="rounded-lg bg-slate-50 p-3">
                  <div className="text-sm font-medium">{lang === 'AR' ? sec.titleAr : sec.titleFr}</div>
                  <ul className="mt-1 space-y-1 text-xs text-slate-600">
                    {sec.lessons.map((l) => (
                      <li key={l.id} className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                        <span>{lang === 'AR' ? l.titleAr : l.titleFr}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader><CardTitle>Devoirs / الواجبات</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {(assignments ?? []).length === 0 ? (
            <p className="text-sm text-slate-400">{t('app.empty')}</p>
          ) : (
            (assignments ?? []).map((a) => (
              <div key={a.id} className="rounded-lg border border-slate-200 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-semibold text-slate-900">{lang === 'AR' ? a.titleAr : a.titleFr}</h4>
                    <p className="text-xs text-slate-500">
                      {lang === 'AR' ? a.subject.nameAr : a.subject.nameFr} · {formatDate(a.dueDate, lang)}
                    </p>
                  </div>
                  {a.submissions[0] && <Badge tone="info">{a.submissions[0].status}</Badge>}
                </div>
                <p className="text-sm text-slate-600">{a.instructions}</p>
                {hasPermission('elearning.submit') && (
                  <div className="flex gap-2 pt-1">
                    <Input
                      placeholder="Réponse / الإجابة"
                      value={submissionText[a.id] ?? ''}
                      onChange={(e) => setSubmissionText({ ...submissionText, [a.id]: e.target.value })}
                    />
                    <Button onClick={() => submitMut.mutate({ id: a.id, content: submissionText[a.id] ?? '' })}>
                      {t('modules.submitAssignment')}
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
