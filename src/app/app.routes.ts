import type { Routes } from '@angular/router';
import { adminGuard } from './core/guards/admin.guard';
import { authGuard } from './core/guards/auth.guard';
import { guestGuard } from './core/guards/guest.guard';
import { WorkspaceLayoutComponent } from './layouts/workspace-layout/workspace-layout.component';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./features/landing/landing.component').then((m) => m.LandingComponent),
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    data: { mode: 'login' },
    loadComponent: () =>
      import('./features/auth/auth-page.component').then((m) => m.AuthPageComponent),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    data: { mode: 'register' },
    loadComponent: () =>
      import('./features/auth/auth-page.component').then((m) => m.AuthPageComponent),
  },
  {
    path: 'workspace',
    component: WorkspaceLayoutComponent,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'overview', pathMatch: 'full' },
      {
        path: 'overview',
        data: { title: 'Analytics Overview', breadcrumb: ['Workspace', 'Overview'] },
        loadComponent: () =>
          import('./features/overview/overview.component').then((m) => m.OverviewComponent),
      },
      {
        path: 'datasets',
        data: { title: 'My Datasets', breadcrumb: ['Workspace', 'My Datasets'] },
        loadComponent: () =>
          import('./features/datasets/datasets.component').then((m) => m.DatasetsComponent),
      },
      {
        path: 'datasets/:id',
        data: { title: 'Exploratory Data Analysis', breadcrumb: ['Workspace', 'Datasets', 'EDA'] },
        loadComponent: () =>
          import('./features/datasets/dataset-eda.component').then((m) => m.DatasetEdaComponent),
      },
      {
        path: 'cleaning',
        data: { title: 'Data Cleaning Studio', breadcrumb: ['Workspace', 'Data Cleaning'] },
        loadComponent: () =>
          import('./features/cleaning/data-cleaning.component').then(
            (m) => m.DataCleaningComponent
          ),
      },
      {
        path: 'visualizations',
        data: { title: 'Visualisation Studio', breadcrumb: ['Workspace', 'Visualisation Studio'] },
        loadComponent: () =>
          import('./features/visualizations/visualization-studio.component').then(
            (m) => m.VisualizationStudioComponent
          ),
      },
      {
        path: 'ai-insights',
        data: { title: 'AI Insights Engine', breadcrumb: ['Workspace', 'AI Insights'] },
        loadComponent: () =>
          import('./features/ai/ai-insights.component').then((m) => m.AiInsightsComponent),
      },
      {
        path: 'ai-assistant',
        data: { title: 'AI Analytical Assistant', breadcrumb: ['Workspace', 'AI Assistant'] },
        loadComponent: () =>
          import('./features/ai/ai-assistant.component').then((m) => m.AiAssistantComponent),
      },
      {
        path: 'ml',
        data: { title: 'Machine Learning Workspace', breadcrumb: ['Workspace', 'Machine Learning'] },
        loadComponent: () =>
          import('./features/ml/machine-learning.component').then(
            (m) => m.MachineLearningComponent
          ),
      },
      {
        path: 'dashboards',
        data: { title: 'My Dashboards', breadcrumb: ['Workspace', 'My Dashboards'] },
        loadComponent: () =>
          import('./features/dashboards/dashboard-builder.component').then(
            (m) => m.DashboardBuilderComponent
          ),
      },
      {
        path: 'reports',
        data: { title: 'Analytical Reports', breadcrumb: ['Workspace', 'Reports'] },
        loadComponent: () =>
          import('./features/reports/reports.component').then((m) => m.ReportsComponent),
      },
      {
        path: 'settings',
        data: { title: 'Workspace Settings', breadcrumb: ['Workspace', 'Settings'] },
        loadComponent: () =>
          import('./features/settings/settings.component').then((m) => m.SettingsComponent),
      },
      {
        path: 'admin',
        canActivate: [adminGuard],
        data: { title: 'Admin Console', breadcrumb: ['Workspace', 'Admin Console'] },
        loadComponent: () =>
          import('./features/admin/admin.component').then((m) => m.AdminComponent),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
