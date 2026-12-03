// apps/web/src/app/app.routes.ts — title: ключ словаря, переводит I18nTitleStrategy
import type { Routes } from '@angular/router';
import { authGuard, guestGuard } from './guards/auth.guards';

export const appRoutes: Routes = [
  {
    path: 'login',
    canMatch: [guestGuard],
    title: 'titles.login',
    loadComponent: () => import('@web/pages/login').then((m) => m.LoginPage),
  },
  // Полноэкранные — без нижнего меню: знакомство и сама тренировка
  {
    path: 'welcome',
    canMatch: [authGuard],
    title: 'titles.welcome',
    loadComponent: () => import('@web/pages/welcome').then((m) => m.WelcomePage),
  },
  {
    path: 'workout',
    canMatch: [authGuard],
    title: 'titles.workout',
    loadComponent: () => import('@web/pages/workout').then((m) => m.WorkoutPage),
  },
  {
    path: '',
    canMatch: [authGuard],
    loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'today' },
      { path: 'today', title: 'titles.today', loadComponent: () => import('@web/pages/today').then((m) => m.TodayPage) },
      { path: 'history', title: 'titles.history', loadComponent: () => import('@web/pages/history').then((m) => m.HistoryPage) },
      { path: 'progress', title: 'titles.progress', loadComponent: () => import('@web/pages/progress').then((m) => m.ProgressPage) },
      { path: 'nutrition', title: 'titles.nutrition', loadComponent: () => import('@web/pages/nutrition').then((m) => m.NutritionPage) },
      { path: 'body', title: 'titles.body', loadComponent: () => import('@web/pages/body').then((m) => m.BodyPage) },
      { path: 'program', title: 'titles.program', loadComponent: () => import('@web/pages/program').then((m) => m.ProgramPage) },
      { path: 'profile', title: 'titles.profile', loadComponent: () => import('@web/pages/profile').then((m) => m.ProfilePage) },
      { path: 'report', title: 'titles.report', loadComponent: () => import('@web/pages/report').then((m) => m.ReportPage) },
      { path: 'exercise/:id', title: 'titles.exercise', loadComponent: () => import('@web/pages/exercise').then((m) => m.ExercisePage) },
      { path: 'records', title: 'titles.records', loadComponent: () => import('@web/pages/records').then((m) => m.RecordsPage) },
      { path: 'settings', title: 'titles.settings', loadComponent: () => import('@web/pages/settings').then((m) => m.SettingsPage) },
      { path: 'more', redirectTo: 'profile' }, // старые закладки и установленные ярлыки
    ],
  },
  { path: '**', redirectTo: '' },
];
