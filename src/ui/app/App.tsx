import { APP_NAME, AppRoute } from '@/shared/constants/app';
import { useHashLocation, navigate } from '../lib/navigation';
import { DashboardPage } from './dashboard/DashboardPage';
import { ProfilePage } from './profile/ProfilePage';
import { SettingsPage } from './settings/SettingsPage';

const NAV: ReadonlyArray<{ route: AppRoute; label: string }> = [
  { route: AppRoute.Dashboard, label: 'Tracker' },
  { route: AppRoute.Profile, label: 'Profile' },
  { route: AppRoute.Settings, label: 'Settings' },
];

export const App = () => {
  const location = useHashLocation();
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-3">
          <span className="text-lg font-bold text-brand-700">{APP_NAME}</span>
          <nav className="flex gap-1">
            {NAV.map((item) => (
              <button
                key={item.route}
                type="button"
                onClick={() => navigate(item.route)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                  location.route === item.route
                    ? 'bg-brand-50 text-brand-700'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-6">
        {location.route === AppRoute.Dashboard && <DashboardPage params={location.params} />}
        {location.route === AppRoute.Profile && <ProfilePage params={location.params} />}
        {location.route === AppRoute.Settings && <SettingsPage />}
      </main>
    </div>
  );
};
