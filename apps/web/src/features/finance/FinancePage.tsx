import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CreditCard, Printer } from 'lucide-react';
import { DataTable } from '@/components/ui/DataTable';
import { Badge, Button, Input, Modal, Select } from '@/components/ui/primitives';
import { useAuth } from '@/features/auth/AuthContext';
import { apiRequest } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/utils';

interface InvoiceRow {
  id: string;
  invoiceNumber: string;
  dueDate: string;
  totalAmount: string;
  paidAmount: string;
  balanceDue: string;
  status: string;
  student: { id: string; studentCode: string; firstNameAr: string; lastNameAr: string; firstNameFr: string; lastNameFr: string };
  payments: Array<{ id: string; amount: string; method: string; receipt?: { receiptNumber: string } }>;
}

export function FinancePage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'ar' ? 'AR' : 'FR';
  const { hasPermission } = useAuth();
  const qc = useQueryClient();

  const [payTarget, setPayTarget] = useState<InvoiceRow | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('CASH');
  const [reference, setReference] = useState('');
  const [onlineMsg, setOnlineMsg] = useState<string | null>(null);

  const { data: invoices, isLoading, isError, refetch } = useQuery({
    queryKey: ['invoices'],
    queryFn: () => apiRequest<InvoiceRow[]>('/invoices'),
  });

  const recordPaymentMut = useMutation({
    mutationFn: () =>
      apiRequest('/payments', {
        method: 'POST',
        body: JSON.stringify({
          invoiceId: payTarget!.id,
          amount: Number(amount),
          method,
          reference: reference || undefined,
        }),
      }),
    onSuccess: () => {
      setPayTarget(null);
      setAmount('');
      setReference('');
      void qc.invalidateQueries({ queryKey: ['invoices'] });
    },
  });

  const onlinePayMut = useMutation({
    mutationFn: (invoiceId: string) =>
      apiRequest<{ checkoutUrl: string }>(`/invoices/${invoiceId}/pay-online`, { method: 'POST' }),
    onSuccess: (res) => {
      window.location.href = res.checkoutUrl;
    },
    onError: (err) => {
      setOnlineMsg(err instanceof Error ? err.message : t('app.error'));
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900">{t('modules.financeTitle')}</h1>
        <Button variant="outline" className="no-print" onClick={() => window.print()}>
          <Printer className="h-4 w-4" />
          {t('app.print')}
        </Button>
      </div>

      {onlineMsg && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {onlineMsg}
        </div>
      )}

      <DataTable
        data={invoices ?? []}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        searchFilter={(r, q) =>
          `${r.invoiceNumber} ${r.student.firstNameFr} ${r.student.lastNameFr}`.toLowerCase().includes(q)
        }
        columns={[
          { key: 'num', header: 'N°', render: (r) => <span className="font-mono text-xs font-semibold">{r.invoiceNumber}</span> },
          {
            key: 'student',
            header: t('nav.students'),
            render: (r) =>
              lang === 'AR'
                ? `${r.student.firstNameAr} ${r.student.lastNameAr}`
                : `${r.student.firstNameFr} ${r.student.lastNameFr}`,
          },
          { key: 'total', header: 'Total', render: (r) => formatCurrency(r.totalAmount, lang) },
          { key: 'balance', header: t('modules.balanceDue'), render: (r) => <span className="font-semibold">{formatCurrency(r.balanceDue, lang)}</span> },
          { key: 'due', header: 'Échéance', render: (r) => formatDate(r.dueDate, lang) },
          {
            key: 'status',
            header: 'Statut',
            render: (r) => (
              <Badge tone={r.status === 'PAID' ? 'success' : r.status === 'PARTIALLY_PAID' ? 'warning' : 'danger'}>
                {t(`statuses.${r.status}`)}
              </Badge>
            ),
          },
          {
            key: 'actions',
            header: t('app.actions'),
            render: (r) => (
              <div className="flex flex-wrap items-center gap-2">
                {hasPermission('finance.record_payment') && Number(r.balanceDue) > 0 && (
                  <Button size="sm" onClick={() => { setPayTarget(r); setAmount(String(r.balanceDue)); }}>
                    {t('modules.recordPayment')}
                  </Button>
                )}
                {hasPermission('finance.pay_online') && Number(r.balanceDue) > 0 && (
                  <Button size="sm" variant="outline" onClick={() => onlinePayMut.mutate(r.id)}>
                    <CreditCard className="h-3.5 w-3.5" />
                    {t('modules.payOnline')}
                  </Button>
                )}
                {r.payments[0]?.receipt && (
                  <Badge tone="neutral">{r.payments[0].receipt.receiptNumber}</Badge>
                )}
              </div>
            ),
          },
        ]}
      />

      <Modal open={Boolean(payTarget)} onClose={() => setPayTarget(null)} title={t('modules.recordPayment')}>
        <div className="space-y-3">
          <div className="text-sm text-slate-600">
            {payTarget?.invoiceNumber} — {t('modules.balanceDue')}: {formatCurrency(payTarget?.balanceDue ?? 0, lang)}
          </div>
          <Input type="number" step="0.001" placeholder={t('modules.amountTnd')} value={amount} onChange={(e) => setAmount(e.target.value)} />
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="CASH">CASH</option>
            <option value="BANK_TRANSFER">BANK_TRANSFER</option>
            <option value="BANK_CHECK">BANK_CHECK</option>
            <option value="OTHER">OTHER</option>
          </Select>
          <Input placeholder="Référence" value={reference} onChange={(e) => setReference(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPayTarget(null)}>{t('app.cancel')}</Button>
            <Button onClick={() => recordPaymentMut.mutate()} disabled={recordPaymentMut.isPending}>{t('app.confirm')}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
