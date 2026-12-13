import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../i18n';
import { AuthProvider } from '../features/auth/AuthContext';
import { LoginPage } from '../features/auth/LoginPage';

describe('Bilingual Arabic RTL and French LTR Localization', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        json: async () => ({ message: 'Unauthorized' }),
      }),
    );
  });

  it('renders French LTR by default and switches cleanly to Arabic RTL', async () => {
    await i18n.changeLanguage('fr');

    await act(async () => {
      render(
        <MemoryRouter>
          <AuthProvider>
            <LoginPage />
          </AuthProvider>
        </MemoryRouter>,
      );
    });

    expect(document.documentElement.dir).toBe('ltr');
    expect(screen.getByText('Connexion à EduManager')).toBeInTheDocument();

    const langBtn = screen.getByRole('button', { name: /العربية/i });
    await act(async () => {
      fireEvent.click(langBtn);
    });

    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');
    expect(screen.getByText('تسجيل الدخول إلى إديومانيجر')).toBeInTheDocument();
  });
});
