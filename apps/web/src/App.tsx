import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/features/auth/AuthContext';
import { LoginPage } from '@/features/auth/LoginPage';
import { AppLayout } from '@/layouts/AppLayout';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { StudentsPage } from '@/features/students/StudentsPage';
import { ParentsPage, StaffPage, TeachersPage, UsersPage } from '@/features/people/PeoplePages';
import { AcademicsPage } from '@/features/academics/AcademicsPage';
import { AttendancePage } from '@/features/attendance/AttendancePage';
import { GradingPage } from '@/features/grading/GradingPage';
import { TimetablePage } from '@/features/timetable/TimetablePage';
import { FinancePage } from '@/features/finance/FinancePage';
import { CafeteriaPage, DisciplinePage, LibraryPage, TransportPage } from '@/features/services/ServicesPages';
import { ElearningPage } from '@/features/elearning/ElearningPage';
import { CommunicationPage } from '@/features/communication/CommunicationPage';
import { AuditPage, SettingsPage } from '@/features/admin/AdminExtraPages';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000 },
  },
});

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">EduManager...</div>;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard" element={<DashboardPage />} />
              <Route path="students" element={<StudentsPage />} />
              <Route path="parents" element={<ParentsPage />} />
              <Route path="teachers" element={<TeachersPage />} />
              <Route path="staff" element={<StaffPage />} />
              <Route path="users" element={<UsersPage />} />
              <Route path="academics" element={<AcademicsPage />} />
              <Route path="attendance" element={<AttendancePage />} />
              <Route path="grading" element={<GradingPage />} />
              <Route path="timetable" element={<TimetablePage />} />
              <Route path="finance" element={<FinancePage />} />
              <Route path="transport" element={<TransportPage />} />
              <Route path="library" element={<LibraryPage />} />
              <Route path="cafeteria" element={<CafeteriaPage />} />
              <Route path="discipline" element={<DisciplinePage />} />
              <Route path="elearning" element={<ElearningPage />} />
              <Route path="communication" element={<CommunicationPage />} />
              <Route path="audit" element={<AuditPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
