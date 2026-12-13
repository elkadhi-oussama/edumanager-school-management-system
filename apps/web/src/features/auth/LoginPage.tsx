import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { GraduationCap, Languages, Lock, Mail } from 'lucide-react';
import { Button, Card, CardContent, CardHeader, CardTitle, Input } from '@/components/ui/primitives';
import { apiRequest } from '@/lib/api';
import { useAuth } from './AuthContext';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  mfaCode: z.string().optional(),
});

type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const [mfaRequired, setMfaRequired] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const toggleLanguage = () => {
    void i18n.changeLanguage(i18n.language === 'ar' ? 'fr' : 'ar');
  };

  const onSubmit = async (values: LoginForm) => {
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ mfaRequired: boolean }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      if (res.mfaRequired) {
        setMfaRequired(true);
        return;
      }
      await refreshUser();
      navigate('/dashboard');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('auth.invalidCredentials'));
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-slate-50 via-blue-50/40 to-slate-100 p-4">
      <div className="mb-6 flex w-full max-w-md items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <GraduationCap className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">{t('app.name')}</h1>
            <p className="text-xs text-slate-500">{t('app.subtitle')}</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={toggleLanguage}>
          <Languages className="h-4 w-4" />
          {i18n.language === 'ar' ? t('app.french') : t('app.arabic')}
        </Button>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{t('auth.title')}</CardTitle>
          <p className="text-xs text-slate-500">{t('auth.subtitle')}</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {errorMsg}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">{t('auth.email')}</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-2.5 start-3 h-4 w-4 text-slate-400" />
                <Input type="email" className="ps-9" placeholder="admin@edumanager.tn" {...register('email')} />
              </div>
              {errors.email && <p className="text-xs text-red-600">{errors.email.message}</p>}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">{t('auth.password')}</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-2.5 start-3 h-4 w-4 text-slate-400" />
                <Input type="password" className="ps-9" {...register('password')} />
              </div>
              {errors.password && <p className="text-xs text-red-600">{errors.password.message}</p>}
            </div>

            {mfaRequired && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700">{t('auth.mfaCode')}</label>
                <Input maxLength={6} placeholder="123456" {...register('mfaCode')} />
              </div>
            )}

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? t('auth.signingIn') : t('auth.signIn')}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
