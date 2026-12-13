import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Bus, MapPin, ShieldAlert } from 'lucide-react';
import { DataTable } from '@/components/ui/DataTable';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input } from '@/components/ui/primitives';
import { useAuth } from '@/features/auth/AuthContext';
import { apiRequest } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/utils';

export function TransportPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'ar' ? 'AR' : 'FR';
  const [trackingInfo, setTrackingInfo] = useState<{
    liveTrackingAvailable: boolean;
    message?: string;
    lastKnownLocation?: { latitude: string; longitude: string; recordedAt: string } | null;
  } | null>(null);

  const { data: routes } = useQuery({
    queryKey: ['transport-routes'],
    queryFn: () =>
      apiRequest<Array<{ id: string; code: string; nameAr: string; nameFr: string; vehicle?: { plateNumber: string; model: string }; stops: Array<{ id: string; nameAr: string; nameFr: string; pickupTime: string }> }>>(
        '/transport/routes',
      ),
  });

  const { data: trips } = useQuery({
    queryKey: ['transport-trips'],
    queryFn: () =>
      apiRequest<Array<{ id: string; tripDate: string; direction: string; status: string; route: { nameFr: string; nameAr: string } }>>(
        '/transport/trips',
      ),
  });

  const checkTracking = async (tripId: string) => {
    try {
      const res = await apiRequest<{
        liveTrackingAvailable: boolean;
        message?: string;
        lastKnownLocation?: { latitude: string; longitude: string; recordedAt: string } | null;
      }>(`/transport/trips/${tripId}/tracking`);
      setTrackingInfo(res);
    } catch {
      setTrackingInfo({ liveTrackingAvailable: false, message: t('modules.gpsUnavailable') });
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-slate-900">{t('modules.transportTitle')}</h1>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 flex items-start gap-3">
        <MapPin className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
        <div>
          {trackingInfo
            ? trackingInfo.liveTrackingAvailable && trackingInfo.lastKnownLocation
              ? `GPS: ${trackingInfo.lastKnownLocation.latitude}, ${trackingInfo.lastKnownLocation.longitude} (${formatDate(trackingInfo.lastKnownLocation.recordedAt, lang)})`
              : trackingInfo.message || t('modules.gpsUnavailable')
            : t('modules.gpsUnavailable')}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {(routes ?? []).map((r) => (
          <Card key={r.id}>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Bus className="h-4 w-4 text-blue-600" />
                {lang === 'AR' ? r.nameAr : r.nameFr}
              </CardTitle>
              <Badge tone="info">{r.vehicle?.plateNumber ?? r.code}</Badge>
            </CardHeader>
            <CardContent className="space-y-1.5 text-sm">
              {r.stops.map((s) => (
                <div key={s.id} className="flex justify-between rounded bg-slate-50 px-3 py-1.5">
                  <span>{lang === 'AR' ? s.nameAr : s.nameFr}</span>
                  <span className="font-mono text-xs text-slate-500">{s.pickupTime}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>

      <DataTable
        data={trips ?? []}
        columns={[
          { key: 'date', header: 'Date', render: (r) => formatDate(r.tripDate, lang) },
          { key: 'route', header: 'Ligne', render: (r) => (lang === 'AR' ? r.route.nameAr : r.route.nameFr) },
          { key: 'dir', header: 'Direction', render: (r) => r.direction },
          { key: 'status', header: 'Statut', render: (r) => <Badge tone={r.status === 'IN_PROGRESS' ? 'info' : 'neutral'}>{t(`statuses.${r.status}`)}</Badge> },
          {
            key: 'gps',
            header: 'GPS',
            render: (r) => (
              <Button size="sm" variant="outline" onClick={() => void checkTracking(r.id)}>
                GPS
              </Button>
            ),
          },
        ]}
      />
    </div>
  );
}

export function LibraryPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'ar' ? 'AR' : 'FR';

  const { data: books, isLoading, isError, refetch } = useQuery({
    queryKey: ['library-books'],
    queryFn: () =>
      apiRequest<Array<{ id: string; isbn?: string; titleAr: string; titleFr: string; author: string; copies: Array<{ id: string; status: string }> }>>(
        '/library/books',
      ),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-slate-900">{t('modules.libraryTitle')}</h1>
      <DataTable
        data={books ?? []}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        searchFilter={(r, q) => `${r.titleFr} ${r.titleAr} ${r.author} ${r.isbn ?? ''}`.toLowerCase().includes(q)}
        columns={[
          { key: 'title', header: 'Livre', render: (r) => (lang === 'AR' ? r.titleAr : r.titleFr) },
          { key: 'author', header: 'Auteur', render: (r) => r.author },
          { key: 'isbn', header: 'ISBN', render: (r) => <span className="font-mono text-xs">{r.isbn ?? '—'}</span> },
          {
            key: 'copies',
            header: 'Disponibilité',
            render: (r) => {
              const avail = r.copies.filter((c) => c.status === 'AVAILABLE').length;
              return <Badge tone={avail > 0 ? 'success' : 'warning'}>{avail} / {r.copies.length}</Badge>;
            },
          },
        ]}
      />
    </div>
  );
}

export function CafeteriaPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'ar' ? 'AR' : 'FR';

  const { data: meals, isLoading, isError, refetch } = useQuery({
    queryKey: ['cafeteria-meals'],
    queryFn: () =>
      apiRequest<Array<{ id: string; nameAr: string; nameFr: string; mealType: string; price: string; allergens: string[] }>>(
        '/cafeteria/meals',
      ),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-slate-900">{t('modules.cafeteriaTitle')}</h1>
      <DataTable
        data={meals ?? []}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        columns={[
          { key: 'meal', header: 'Repas', render: (r) => (lang === 'AR' ? r.nameAr : r.nameFr) },
          { key: 'type', header: 'Type', render: (r) => <Badge tone="info">{r.mealType}</Badge> },
          { key: 'price', header: 'Prix', render: (r) => formatCurrency(r.price, lang) },
          { key: 'allergens', header: 'Allergènes', render: (r) => r.allergens.join(', ') || '—' },
        ]}
      />
    </div>
  );
}

export function DisciplinePage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'ar' ? 'AR' : 'FR';
  const { hasPermission } = useAuth();
  const qc = useQueryClient();
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});

  const { data: incidents, isLoading, isError, refetch } = useQuery({
    queryKey: ['discipline-incidents'],
    queryFn: () =>
      apiRequest<Array<{
        id: string;
        incidentDate: string;
        severity: string;
        status: string;
        description: string;
        category: { nameAr: string; nameFr: string };
        student?: { firstNameFr: string; lastNameFr: string; firstNameAr: string };
      }>>('/discipline/incidents'),
  });

  const respondMut = useMutation({
    mutationFn: ({ id, message }: { id: string; message: string }) =>
      apiRequest(`/discipline/incidents/${id}/respond`, {
        method: 'POST',
        body: JSON.stringify({ message }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['discipline-incidents'] }),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <ShieldAlert className="h-5 w-5 text-red-600" />
        <h1 className="text-xl font-bold text-slate-900">{t('modules.disciplineTitle')}</h1>
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-100 p-3 text-xs text-slate-700 flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 text-slate-500" />
        <span>Accès strictement confidentiel — Contrôle au niveau des ressources activé.</span>
      </div>

      <DataTable
        data={incidents ?? []}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        columns={[
          { key: 'date', header: 'Date', render: (r) => formatDate(r.incidentDate, lang) },
          { key: 'cat', header: 'Catégorie', render: (r) => (lang === 'AR' ? r.category.nameAr : r.category.nameFr) },
          { key: 'sev', header: 'Gravité', render: (r) => <Badge tone={r.severity === 'HIGH' || r.severity === 'CRITICAL' ? 'danger' : 'warning'}>{r.severity}</Badge> },
          { key: 'desc', header: 'Description', render: (r) => r.description },
          { key: 'status', header: 'Statut', render: (r) => <Badge>{t(`statuses.${r.status}`)}</Badge> },
          ...(hasPermission('discipline.respond')
            ? [
                {
                  key: 'resp',
                  header: 'Réponse Parent',
                  render: (r: { id: string }) => (
                    <div className="flex items-center gap-1.5">
                      <Input
                        className="h-8 w-40"
                        value={replyMap[r.id] ?? ''}
                        onChange={(e) => setReplyMap({ ...replyMap, [r.id]: e.target.value })}
                      />
                      <Button size="sm" onClick={() => respondMut.mutate({ id: r.id, message: replyMap[r.id] ?? '' })}>
                        OK
                      </Button>
                    </div>
                  ),
                },
              ]
            : []),
        ]}
      />
    </div>
  );
}
