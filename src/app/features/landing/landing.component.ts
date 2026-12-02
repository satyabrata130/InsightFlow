import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { ThemeService } from '../../core/services/theme.service';

@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [RouterLink, MatButtonModule, MatIconModule],
  template: `
    <div class="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <!-- 3-Zone Top Bar Contract -->
      <header class="sticky top-0 z-30 bg-white/90 dark:bg-slate-950/90 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div class="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            class="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            InsightFlow
          </a>

          <nav class="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#capabilities" class="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#datasets" class="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Datasets
            </a>
            <a
              routerLink="/login"
              class="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </a>
          </nav>

          <div class="flex items-center gap-3 shrink-0">
            <button
              type="button"
              (click)="themeService.toggleTheme()"
              aria-label="Toggle theme"
              class="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">
                {{ themeService.theme() === 'dark' ? 'light_mode' : 'dark_mode' }}
              </mat-icon>
            </button>
            <a
              routerLink="/register"
              class="px-4 py-2 text-sm font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
            >
              Create Account
            </a>
          </div>
        </div>
      </header>

      <!-- Hero Section -->
      <section id="top" class="max-w-7xl mx-auto px-6 pt-16 pb-20">
        <div class="grid lg:grid-cols-12 gap-10 items-stretch">
          <div class="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p class="text-sm font-medium text-indigo-600 dark:text-indigo-400">
              Automated Data Analytics · PostgreSQL · Grounded AI
            </p>
            <h1 class="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
              Turn raw spreadsheets into verified statistical clarity and interactive dashboards.
            </h1>
            <p class="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Upload CSV or Excel datasets, audit missing values and outliers, clean records with versioned rollback, build multi-chart dashboards, train machine learning models, and ask natural-language questions backed by deterministic computation.
            </p>
            <div class="flex flex-wrap items-center gap-3 pt-2">
              <a
                routerLink="/register"
                class="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Open Analytics Workspace</span>
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">arrow_forward</mat-icon>
              </a>
              <a
                routerLink="/login"
                class="px-5 py-2.5 text-sm font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                Sign In to Existing Account
              </a>
            </div>
          </div>

          <div class="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between space-y-6">
            <div class="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h2 class="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Live Analytical Pipeline
                </h2>
                <p class="text-xs text-slate-500 dark:text-slate-400">
                  CSV / XLSX Ingestion · EDA Profiling · Grounded Explanation
                </p>
              </div>
              <span class="text-xs font-mono text-indigo-600 dark:text-indigo-400">
                10 Core Modules
              </span>
            </div>

            <div class="grid sm:grid-cols-2 gap-4">
              <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <mat-icon class="text-indigo-600 dark:text-indigo-400">table_chart</mat-icon>
                <h3 class="text-sm font-semibold text-slate-900 dark:text-white">
                  Automated EDA &amp; Quality
                </h3>
                <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Mean, median, IQR outliers, duplicate detection, and Pearson correlation matrices computed automatically.
                </p>
              </div>
              <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <mat-icon class="text-cyan-600 dark:text-cyan-400">auto_fix_high</mat-icon>
                <h3 class="text-sm font-semibold text-slate-900 dark:text-white">
                  Versioned Data Cleaning
                </h3>
                <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Preview changes before applying, impute missing cells, handle outliers, and restore Version 1 anytime.
                </p>
              </div>
              <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <mat-icon class="text-indigo-600 dark:text-indigo-400">psychology</mat-icon>
                <h3 class="text-sm font-semibold text-slate-900 dark:text-white">
                  Grounded AI Assistant
                </h3>
                <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Natural-language questions map to validated statistical queries — zero fabricated numbers.
                </p>
              </div>
              <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <mat-icon class="text-cyan-600 dark:text-cyan-400">memory</mat-icon>
                <h3 class="text-sm font-semibold text-slate-900 dark:text-white">
                  Machine Learning Studio
                </h3>
                <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Linear &amp; Logistic Regression, Decision Trees, Random Forest, K-Means, and Anomaly Detection.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Capabilities -->
      <section id="capabilities" class="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 py-16">
        <div class="max-w-7xl mx-auto px-6 space-y-10">
          <div class="max-w-2xl">
            <h2 class="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              End-to-end intelligence without writing boilerplate scripts
            </h2>
            <p class="text-sm text-slate-600 dark:text-slate-400 mt-2">
              Every analytical figure is calculated deterministically on the server before AI summarization or chart rendering.
            </p>
          </div>

          <div class="grid md:grid-cols-3 gap-6">
            <div class="p-6 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <mat-icon class="text-indigo-600 dark:text-indigo-400">bar_chart</mat-icon>
              <h3 class="font-display text-base font-semibold text-slate-900 dark:text-white">
                01. Interactive Visualisation Studio
              </h3>
              <p class="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Generate Bar, Line, Area, Pie, Donut, Scatter, Histogram, Boxplot, Correlation Heatmap, and 3D Three.js scatter plots. Export PNGs or save widgets directly to dashboards.
              </p>
            </div>
            <div class="p-6 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <mat-icon class="text-cyan-600 dark:text-cyan-400">database</mat-icon>
              <h3 class="font-display text-base font-semibold text-slate-900 dark:text-white">
                02. Persistent PostgreSQL Storage
              </h3>
              <p class="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Datasets, version history, cleaning logs, saved visualizations, ML experiments, conversations, and reports persist cleanly across sessions.
              </p>
            </div>
            <div class="p-6 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <mat-icon class="text-indigo-600 dark:text-indigo-400">description</mat-icon>
              <h3 class="font-display text-base font-semibold text-slate-900 dark:text-white">
                03. Executive PDF &amp; CSV Reports
              </h3>
              <p class="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Compile dataset quality metrics, column distributions, AI-generated findings, and ML evaluation tables into clean downloadable reports.
              </p>
            </div>
          </div>
        </div>
      </section>

      <!-- Sample Datasets -->
      <section id="datasets" class="max-w-7xl mx-auto px-6 py-16 space-y-8">
        <div>
          <h2 class="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Supported Workflows &amp; Optional Sample Datasets
          </h2>
          <p class="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Every account starts completely fresh with zero pre-loaded files. Upload your own CSV or Excel spreadsheets, or optionally import a sample dataset anytime.
          </p>
        </div>
        <div class="grid md:grid-cols-3 gap-6">
          <div class="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <p class="text-xs font-medium text-indigo-600 dark:text-indigo-400">
              Recommended · 122 rows · 12 columns
            </p>
            <h3 class="font-display text-base font-semibold text-slate-900 dark:text-white">
              Education Analytics
            </h3>
            <p class="text-sm text-slate-600 dark:text-slate-400">
              Student attendance, subject-wise marks, project completion, internships, CGPA, and placement compensation packages.
            </p>
          </div>
          <div class="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">
              Commercial · 100 rows · 10 columns
            </p>
            <h3 class="font-display text-base font-semibold text-slate-900 dark:text-white">
              Sales Analytics
            </h3>
            <p class="text-sm text-slate-600 dark:text-slate-400">
              Regional revenue, product categories, customer segments, discount tiers, and monthly profit trends.
            </p>
          </div>
          <div class="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">
              People Ops · 90 rows · 10 columns
            </p>
            <h3 class="font-display text-base font-semibold text-slate-900 dark:text-white">
              HR Analytics
            </h3>
            <p class="text-sm text-slate-600 dark:text-slate-400">
              Department compensation, tenure, job satisfaction, work-life balance, overtime, and attrition patterns.
            </p>
          </div>
        </div>
      </section>

      <!-- Quiet Footer -->
      <footer class="border-t border-slate-200 dark:border-slate-800 py-8 px-6">
        <div class="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>InsightFlow — AI-Powered Data Analytics &amp; Business Intelligence Platform</span>
          <span>Angular Material · PostgreSQL · Grounded Statistical Computation</span>
        </div>
      </footer>
    </div>
  `,
})
export class LandingComponent {
  readonly themeService = inject(ThemeService);
}
