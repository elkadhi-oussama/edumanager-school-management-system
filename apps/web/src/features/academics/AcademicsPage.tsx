import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Badge, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives';
import { apiRequest } from '@/lib/api';

export function AcademicsPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'ar' ? 'AR' : 'FR';

  const { data: years } = useQuery({
    queryKey: ['academic-years'],
    queryFn: () => apiRequest<Array<{ id: string; name: string; status: string; isCurrent: boolean }>>('/academics/years'),
  });
  const { data: cycles } = useQuery({
    queryKey: ['academic-cycles'],
    queryFn: () => apiRequest<Array<{ id: string; code: string; nameAr: string; nameFr: string; gradeLevels: Array<{ id: string; nameAr: string; nameFr: string }> }>>('/academics/cycles'),
  });
  const { data: classes } = useQuery({
    queryKey: ['academic-classes'],
    queryFn: () => apiRequest<Array<{ id: string; name: string; capacity: number; _count: { enrollments: number }; gradeLevel: { nameFr: string; nameAr: string } }>>('/academics/classes'),
  });
  const { data: subjects } = useQuery({
    queryKey: ['academic-subjects'],
    queryFn: () => apiRequest<Array<{ id: string; code: string; nameAr: string; nameFr: string; defaultCoefficient: string }>>('/academics/subjects'),
  });

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-slate-900">{t('nav.academics')}</h1>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Années Scolaires / السنوات الدراسية</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {(years ?? []).map((y) => (
              <div key={y.id} className="flex items-center justify-between rounded-lg border border-slate-100 p-3 text-sm">
                <span className="font-semibold">{y.name}</span>
                <Badge tone={y.isCurrent ? 'success' : 'neutral'}>{y.status}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Cycles & Niveaux / المراحل والمستويات</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {(cycles ?? []).map((c) => (
              <div key={c.id} className="rounded-lg border border-slate-100 p-3">
                <div className="font-semibold text-slate-900">{lang === 'AR' ? c.nameAr : c.nameFr}</div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {c.gradeLevels.map((gl) => (
                    <Badge key={gl.id} tone="info">{lang === 'AR' ? gl.nameAr : gl.nameFr}</Badge>
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Classes / الأقسام</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {(classes ?? []).map((cls) => (
              <div key={cls.id} className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-sm">
                <div>
                  <span className="font-semibold">{cls.name}</span>
                  <span className="mx-2 text-slate-400">·</span>
                  <span className="text-slate-600">{lang === 'AR' ? cls.gradeLevel.nameAr : cls.gradeLevel.nameFr}</span>
                </div>
                <Badge>{cls._count.enrollments} / {cls.capacity}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Matières / المواد</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {(subjects ?? []).map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-sm">
                <span>{lang === 'AR' ? s.nameAr : s.nameFr}</span>
                <Badge tone="neutral">Coef: {s.defaultCoefficient}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
