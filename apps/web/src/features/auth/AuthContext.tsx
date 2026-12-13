import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';

export type RoleType = 'ADMIN' | 'TEACHER' | 'STUDENT' | 'PARENT' | 'STAFF';
export type StaffDepartment =
  | 'SECRETARY'
  | 'ACCOUNTANT'
  | 'LIBRARIAN'
  | 'TRANSPORT_MANAGER'
  | 'BUS_DRIVER'
  | 'CAFETERIA_MANAGER'
  | 'DISCIPLINE_OFFICER';

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  preferredLanguage: 'AR' | 'FR';
  roles: RoleType[];
  permissions: string[];
  staffDepartment?: StaffDepartment | null;
  teacherId?: string | null;
  studentId?: string | null;
  parentId?: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  hasPermission: (code: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = async () => {
    try {
      const me = await apiRequest<AuthUser>('/auth/me');
      setUser(me);
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void refreshUser();
  }, []);

  const logout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
    }
  };

  const hasPermission = (code: string) => {
    if (!user) return false;
    if (user.roles.includes('ADMIN')) return true;
    return user.permissions.includes(code);
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, refreshUser, logout, hasPermission }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
