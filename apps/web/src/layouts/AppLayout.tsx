import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  Bell,
  BookOpen,
  Building2,
  Bus,
  Calendar,
  CheckSquare,
  CreditCard,
  GraduationCap,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  Utensils,
  X,
  Laptop,
} from 'lucide-react';
import { Badge, Button } from '@/components/ui/primitives';
import { useAuth } from '@/features/auth/AuthContext';
import { cn } from '@/lib/utils';

interface NavItem {
  to: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard },
  { to: '/students', labelKey: 'nav.students', icon: GraduationCap, permission: 'students.read' },
  { to: '/parents', labelKey: 'nav.parents', icon: Users, permission: 'parents.read' },
  { to: '/teachers', labelKey: 'nav.teachers', icon: UserCheck, permission: 'teachers.read' },
  { to: '/staff', labelKey: 'nav.staff', icon: Building2, permission: 'staff.read' },
  { to: '/academics', labelKey: 'nav.academics', icon: BookOpen, permission: 'academics.read' },
  { to: '/attendance', labelKey: 'nav.attendance', icon: CheckSquare, permission: 'attendance.read' },
  { to: '/grading', labelKey: 'nav.grading', icon: Award, permission: 'grades.read' },
  { to: '/timetable', labelKey: 'nav.timetable', icon: Calendar, permission: 'timetable.read' },
  { to: '/elearning', labelKey: 'nav.elearning', icon: Laptop, permission: 'elearning.read' },
  { to: '/finance', labelKey: 'nav.finance', icon: CreditCard, permission: 'finance.read' },
  { to: '/transport', labelKey: 'nav.transport', icon: Bus, permission: 'transport.read' },
  { to: '/library', labelKey: 'nav.library', icon: BookOpen, permission: 'library.read' },
  { to: '/cafeteria', labelKey: 'nav.cafeteria', icon: Utensils, permission: 'cafeteria.read' },
  { to: '/discipline', labelKey: 'nav.discipline', icon: ShieldAlert, permission: 'discipline.read' },
  { to: '/communication', labelKey: 'nav.communication', icon: MessageSquare, permission: 'communication.read' },
  { to: '/users', labelKey: 'nav.users', icon: ShieldCheck, permission: 'users.read' },
  { to: '/audit', labelKey: 'nav.audit', icon: ShieldCheck, permission: 'audit.read' },
  { to: '/settings', labelKey: 'nav.settings', icon: Settings, permission: 'settings.manage' },
];

export function AppLayout() {
  const { t, i18n } = useTranslation();
  const { user, logout, hasPermission } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleItems = NAV_ITEMS.filter((item) => !item.permission || hasPermission(item.permission));

  const toggleLanguage = () => {
    void i18n.changeLanguage(i18n.language === 'ar' ? 'fr' : 'ar');
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-white">{t('app.name')}</div>
            <div className="text-[11px] text-slate-400">Tunisia · Single Branch</div>
          </div>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = location.pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                active
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white',
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{t(item.labelKey)}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-white">
              {user?.firstName} {user?.lastName}
            </p>
            <p className="truncate text-xs text-slate-400">{user?.email}</p>
          </div>
          <Badge tone="info" className="shrink-0">
            {user?.roles[0] ? t(`roles.${user.roles[0]}`) : ''}
          </Badge>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleLogout}
          className="w-full border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
        >
          <LogOut className="h-4 w-4" />
          {t('app.logout')}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64">{sidebarContent}</div>
          <div className="flex-1 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h2 className="text-base font-semibold text-slate-800">
              {t('app.welcome')}, {user?.firstName}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={toggleLanguage} data-testid="lang-toggle">
              <Languages className="h-4 w-4" />
              {i18n.language === 'ar' ? t('app.french') : t('app.arabic')}
            </Button>
            <Link
              to="/communication"
              className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Notifications"
            >
              <Bell className="h-5 w-5" />
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
