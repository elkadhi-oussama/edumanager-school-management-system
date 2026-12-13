import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input } from '@/components/ui/primitives';
import { useAuth } from '@/features/auth/AuthContext';
import { apiRequest } from '@/lib/api';
import { formatDate } from '@/lib/utils';

export function CommunicationPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'ar' ? 'AR' : 'FR';
  const { hasPermission } = useAuth();
  const qc = useQueryClient();
  const [reqSubject, setReqSubject] = useState('');
  const [reqDesc, setReqDesc] = useState('');

  const { data: announcements } = useQuery({
    queryKey: ['announcements'],
    queryFn: () => apiRequest<Array<{ id: string; titleAr: string; titleFr: string; contentAr: string; contentFr: string; publishedAt: string }>>('/communication/announcements'),
  });

  const { data: notifications } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiRequest<Array<{ id: string; titleAr: string; titleFr: string; bodyAr: string; bodyFr: string; readAt?: string }>>('/communication/notifications'),
  });

  const { data: requests } = useQuery({
    queryKey: ['parent-requests'],
    queryFn: () => apiRequest<Array<{ id: string; subject: string; description: string; status: string; createdAt: string }>>('/communication/requests'),
  });

  const submitReqMut = useMutation({
    mutationFn: () =>
      apiRequest('/communication/requests', {
        method: 'POST',
        body: JSON.stringify({ category: 'ADMINISTRATION', subject: reqSubject, description: reqDesc }),
      }),
    onSuccess: () => {
      setReqSubject('');
      setReqDesc('');
      void qc.invalidateQueries({ queryKey: ['parent-requests'] });
    },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-slate-900">{t('modules.communicationTitle')}</h1>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Annonces / الإعلانات</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {(announcements ?? []).map((a) => (
              <div key={a.id} className="rounded-lg bg-slate-50 p-3">
                <div className="flex justify-between text-sm font-semibold">
                  <span>{lang === 'AR' ? a.titleAr : a.titleFr}</span>
                  <span className="text-xs text-slate-400">{formatDate(a.publishedAt, lang)}</span>
                </div>
                <p className="mt-1 text-xs text-slate-600">{lang === 'AR' ? a.contentAr : a.contentFr}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Notifications / الإشعارات</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {(notifications ?? []).length === 0 ? (
              <p className="text-sm text-slate-400">{t('app.empty')}</p>
            ) : (
              (notifications ?? []).map((n) => (
                <div key={n.id} className="rounded-lg border border-slate-100 p-3 text-sm">
                  <div className="font-medium">{lang === 'AR' ? n.titleAr : n.titleFr}</div>
                  <div className="text-xs text-slate-500">{lang === 'AR' ? n.bodyAr : n.bodyFr}</div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Demandes des parents / مطالب الأولياء</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {hasPermission('requests.submit') && (
            <div className="flex flex-wrap gap-2">
              <Input className="max-w-xs" placeholder="Sujet / الموضوع" value={reqSubject} onChange={(e) => setReqSubject(e.target.value)} />
              <Input className="flex-1" placeholder="Description / التفاصيل" value={reqDesc} onChange={(e) => setReqDesc(e.target.value)} />
              <Button onClick={() => submitReqMut.mutate()} disabled={!reqSubject || !reqDesc}>{t('app.save')}</Button>
            </div>
          )}
          <div className="space-y-2">
            {(requests ?? []).map((req) => (
              <div key={req.id} className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-sm">
                <div>
                  <div className="font-medium">{req.subject}</div>
                  <div className="text-xs text-slate-500">{req.description}</div>
                </div>
                <Badge tone="info">{t(`statuses.${req.status}`)}</Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
