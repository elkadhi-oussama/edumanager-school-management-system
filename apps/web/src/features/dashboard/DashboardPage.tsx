import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  BookOpen,
  Bus,
  CheckSquare,
  CreditCard,
  GraduationCap,
  Users,
  Wallet,
} from 'lucide-react';
import { Badge, Card, CardContent, CardHeader, CardTitle, Select } from '@/components/ui/primitives';
import { useAuth } from '@/features/auth/AuthContext';
import { apiRequest } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/utils';

interface AdminDashboardData {
  role: string;
  kpis: {
    totalStudents: number;
    totalTeachers: number;
    totalStaff: number;
    activeClasses: number;
    unpaidInvoices: number;
    totalRevenueCollected: number;
    totalOutstanding: number;
  };
  attendanceBreakdown: Array<{ status: string; _count: { id: number } }>;
  recentActivity: Array<{
    id: string;
    action: string;
    entity: string;
    createdAt: string;
    actor?: { firstName: string; lastName: string; email: string } | null;
  }>;
}

const PIE_COLORS = ['#10b981', '#ef4444', '#f59e0b', '#3b82f6'];

export function DashboardPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const lang = i18n.language === 'ar' ? 'AR' : 'FR';
  const primaryRole = user?.roles[0] ?? 'STUDENT';

  const { data: adminData } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => apiRequest<AdminDashboardData>('/reports/dashboard'),
    enabled: primaryRole === 'ADMIN',
  });

  const { data: parentChildren } = useQuery({
    queryKey: ['parent-children'],
    queryFn: () =>
      apiRequest<Array<{ student: { id: string; firstNameFr: string; lastNameFr: string; firstNameAr: string; lastNameAr: string; studentCode: string } }>>(
        '/parents/me/children',
      ),
    enabled: primaryRole === 'PARENT',
  });

  const [selectedChildId, setSelectedChildId] = useState<string>('');
  const activeChildId = selectedChildId || parentChildren?.[0]?.student.id || '';

  const { data: childOverview } = useQuery({
    queryKey: ['parent-child-overview', activeChildId],
    queryFn: () =>
      apiRequest<{
        grades: Array<{ id: string; numericScore?: string; descriptiveGrade?: string; exam: { title: string; subject: { nameFr: string; nameAr: string } } }>;
        attendances: Array<{ id: string; date: string; status: string }>;
        invoices: Array<{ id: string; invoiceNumber: string; totalAmount: string; balanceDue: string; status: string }>;
      }>(`/parents/me/children/${activeChildId}/overview`),
    enabled: primaryRole === 'PARENT' && Boolean(activeChildId),
  });

  const { data: teacherAssignments } = useQuery({
    queryKey: ['teacher-assignments'],
    queryFn: () =>
      apiRequest<Array<{ id: string; schoolClass: { id: string; name: string }; subject: { nameFr: string; nameAr: string } }>>(
        '/teachers/me/assignments',
      ),
    enabled: primaryRole === 'TEACHER',
  });

  const { data: studentGrades } = useQuery({
    queryKey: ['student-grades-dash'],
    queryFn: () =>
      apiRequest<Array<{ id: string; numericScore?: string; descriptiveGrade?: string; exam: { title: string; subject: { nameFr: string; nameAr: string } } }>>(
        '/grades',
      ),
    enabled: primaryRole === 'STUDENT',
  });

  const { data: announcements } = useQuery({
    queryKey: ['announcements-dash'],
    queryFn: () =>
      apiRequest<Array<{ id: string; titleAr: string; titleFr: string; contentAr: string; contentFr: string; publishedAt: string }>>(
        '/communication/announcements',
      ),
  });

  if (primaryRole === 'ADMIN') {
    const kpis = adminData?.kpis;
    const pieData = (adminData?.attendanceBreakdown ?? []).map((item) => ({
      name: t(`statuses.${item.status}`),
      value: item._count.id,
    }));

    const financeChartData = [
      { name: t('dashboard.collectedRevenue'), amount: kpis?.totalRevenueCollected ?? 0 },
      { name: t('dashboard.outstandingBalance'), amount: kpis?.totalOutstanding ?? 0 },
    ];

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard icon={GraduationCap} label={t('dashboard.totalStudents')} value={kpis?.totalStudents ?? 0} tone="blue" />
          <KpiCard icon={Users} label={t('dashboard.totalTeachers')} value={kpis?.totalTeachers ?? 0} tone="emerald" />
          <KpiCard icon={BookOpen} label={t('dashboard.activeClasses')} value={kpis?.activeClasses ?? 0} tone="indigo" />
          <KpiCard icon={Wallet} label={t('dashboard.collectedRevenue')} value={formatCurrency(kpis?.totalRevenueCollected ?? 0, lang)} tone="amber" />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{t('dashboard.attendanceOverview')}</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              {pieData.length === 0 ? (
                <div className="flex h-full items-center justify-center text-sm text-slate-400">{t('app.empty')}</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85} paddingAngle={4}>
                      {pieData.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t('nav.finance')}</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={financeChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="amount" fill="#2563eb" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>{t('dashboard.recentActivity')}</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100">
              {(adminData?.recentActivity ?? []).map((log) => (
                <div key={log.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <span className="font-medium text-slate-900">{log.action}</span>
                    <span className="mx-2 text-slate-400">·</span>
                    <span className="text-slate-600">{log.entity}</span>
                  </div>
                  <span className="text-xs text-slate-400">{formatDate(log.createdAt, lang)}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t('dashboard.quickActions')}</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-2">
              <QuickLink to="/students" icon={GraduationCap} label={t('modules.addStudent')} />
              <QuickLink to="/attendance" icon={CheckSquare} label={t('nav.attendance')} />
              <QuickLink to="/finance" icon={CreditCard} label={t('modules.createInvoice')} />
              <QuickLink to="/transport" icon={Bus} label={t('nav.transport')} />
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (primaryRole === 'PARENT') {
    return (
      <div className="space-y-6">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>{t('dashboard.myChildren')}</CardTitle>
            <div className="w-64">
              <Select value={activeChildId} onChange={(e) => setSelectedChildId(e.target.value)}>
                {(parentChildren ?? []).map((item) => (
                  <option key={item.student.id} value={item.student.id}>
                    {lang === 'AR'
                      ? `${item.student.firstNameAr} ${item.student.lastNameAr}`
                      : `${item.student.firstNameFr} ${item.student.lastNameFr}`}
                  </option>
                ))}
              </Select>
            </div>
          </CardHeader>
        </Card>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader><CardTitle>{t('nav.grading')}</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {(childOverview?.grades ?? []).slice(0, 5).map((g) => (
                <div key={g.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
                  <span>{lang === 'AR' ? g.exam.subject.nameAr : g.exam.subject.nameFr}</span>
                  <Badge tone="info">{g.numericScore ?? g.descriptiveGrade}</Badge>
                </div>
              ))}
              {(childOverview?.grades ?? []).length === 0 && <p className="text-sm text-slate-400">{t('app.empty')}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>{t('nav.attendance')}</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {(childOverview?.attendances ?? []).slice(0, 5).map((a) => (
                <div key={a.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
                  <span>{formatDate(a.date, lang)}</span>
                  <Badge tone={a.status === 'PRESENT' ? 'success' : 'warning'}>{t(`statuses.${a.status}`)}</Badge>
                </div>
              ))}
              {(childOverview?.attendances ?? []).length === 0 && <p className="text-sm text-slate-400">{t('app.empty')}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>{t('nav.finance')}</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {(childOverview?.invoices ?? []).map((inv) => (
                <div key={inv.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
                  <div>
                    <div className="font-medium">{inv.invoiceNumber}</div>
                    <div className="text-xs text-slate-500">{formatCurrency(inv.balanceDue, lang)}</div>
                  </div>
                  <Badge tone={inv.status === 'PAID' ? 'success' : 'warning'}>{t(`statuses.${inv.status}`)}</Badge>
                </div>
              ))}
              {(childOverview?.invoices ?? []).length === 0 && <p className="text-sm text-slate-400">{t('app.empty')}</p>}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {primaryRole === 'TEACHER' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {(teacherAssignments ?? []).map((a) => (
            <Card key={a.id}>
              <CardContent className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{a.schoolClass.name}</div>
                  <div className="text-xs text-slate-500">{lang === 'AR' ? a.subject.nameAr : a.subject.nameFr}</div>
                </div>
                <Award className="h-5 w-5 text-blue-600" />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {primaryRole === 'STUDENT' && (
        <Card>
          <CardHeader><CardTitle>{t('nav.grading')}</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(studentGrades ?? []).map((g) => (
              <div key={g.id} className="flex items-center justify-between rounded-lg border border-slate-100 p-3">
                <div>
                  <div className="text-sm font-medium">{lang === 'AR' ? g.exam.subject.nameAr : g.exam.subject.nameFr}</div>
                  <div className="text-xs text-slate-500">{g.exam.title}</div>
                </div>
                <Badge tone="info">{g.numericScore ?? g.descriptiveGrade}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>{t('nav.communication')}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {(announcements ?? []).map((ann) => (
            <div key={ann.id} className="rounded-lg border border-slate-100 bg-slate-50 p-4">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-slate-900">{lang === 'AR' ? ann.titleAr : ann.titleFr}</h4>
                <span className="text-xs text-slate-400">{formatDate(ann.publishedAt, lang)}</span>
              </div>
              <p className="mt-1 text-sm text-slate-600">{lang === 'AR' ? ann.contentAr : ann.contentFr}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function KpiCard({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | number;
  tone: 'blue' | 'emerald' | 'indigo' | 'amber';
}) {
  const tones = {
    blue: 'bg-blue-50 text-blue-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    indigo: 'bg-indigo-50 text-indigo-600',
    amber: 'bg-amber-50 text-amber-600',
  };
  return (
    <Card>
      <CardContent className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
        </div>
        <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${tones[tone]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </CardContent>
    </Card>
  );
}

function QuickLink({
  to,
  icon: Icon,
  label,
}: {
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}) {
  return (
    <Link
      to={to}
      className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
    >
      <Icon className="h-4 w-4 text-blue-600" />
      <span>{label}</span>
    </Link>
  );
}
