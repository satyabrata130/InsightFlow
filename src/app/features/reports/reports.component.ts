import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { firstValueFrom } from 'rxjs';
import type { ReportItem } from '../../core/models/insightflow.models';
import { AuthService } from '../../core/services/auth.service';
import { ReportService } from '../../core/services/report.service';
import { WorkspaceStateService } from '../../core/services/workspace-state.service';

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, MatIconModule],
  template: `
    @if (!activeId()) {
      <div class="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
        Upload or select a dataset first to generate analytical reports.
      </div>
    } @else {
      <div class="space-y-6">
        <!-- Generator Form -->
        <div class="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div>
            <h2 class="font-display text-base font-semibold text-slate-900 dark:text-white">
              Generate Analytical Report
            </h2>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Compiles dataset profiling, summary statistics, grounded AI insights, and saved ML evaluations into a downloadable PDF or CSV dossier.
            </p>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Dataset
              </label>
              <select
                [ngModel]="activeId()"
                (ngModelChange)="workspace.selectDataset($event)"
                class="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                @for (d of workspace.datasets(); track d.id) {
                  <option [ngValue]="d.id">{{ d.name }}</option>
                }
              </select>
            </div>

            <div>
              <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Report Title (optional)
              </label>
              <input
                type="text"
                [ngModel]="title()"
                (ngModelChange)="title.set($event)"
                placeholder="Executive Summary Report"
                class="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Export Format
              </label>
              <select
                [ngModel]="format()"
                (ngModelChange)="format.set($event)"
                class="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="pdf">PDF Dossier (.pdf)</option>
                <option value="csv">Summary Statistics Table (.csv)</option>
              </select>
            </div>
          </div>

          <div class="flex items-center gap-3">
            <button
              type="button"
              (click)="generateReport()"
              [disabled]="generating()"
              class="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-60"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">description</mat-icon>
              <span>{{ generating() ? 'Generating report...' : 'Generate & Download Report' }}</span>
            </button>
          </div>

          @if (errorMessage()) {
            <p class="text-xs text-red-600 dark:text-red-400">{{ errorMessage() }}</p>
          }
        </div>

        <!-- Saved Reports Archive -->
        <div class="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h3 class="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Saved Report Archive ({{ reports().length }})
          </h3>

          @if (loading()) {
            <div class="h-24 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse"></div>
          } @else if (reports().length === 0) {
            <p class="text-xs text-slate-500 dark:text-slate-400">
              No reports generated yet.
            </p>
          } @else {
            <div class="divide-y divide-slate-100 dark:divide-slate-800">
              @for (rep of reports(); track rep.id) {
                <div class="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p class="text-sm font-semibold text-slate-900 dark:text-white">
                      {{ rep.title }}
                    </p>
                    <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {{ rep.summaryJson.datasetName }} ·
                      {{ rep.summaryJson.overview.rows.toLocaleString() }} rows ·
                      Quality {{ rep.summaryJson.overview.qualityScore }}% ·
                      {{ rep.createdAt | date: 'medium' }}
                    </p>
                  </div>

                  <div class="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      (click)="downloadPdf(rep)"
                      class="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">picture_as_pdf</mat-icon>
                      <span>PDF</span>
                    </button>
                    <button
                      type="button"
                      (click)="downloadCsv(rep)"
                      class="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">table_view</mat-icon>
                      <span>CSV</span>
                    </button>
                  </div>
                </div>
              }
            </div>
          }
        </div>
      </div>
    }
  `,
})
export class ReportsComponent implements OnInit {
  private readonly reportService = inject(ReportService);
  private readonly auth = inject(AuthService);
  readonly workspace = inject(WorkspaceStateService);

  readonly activeId = computed(() => this.workspace.activeDatasetId());
  readonly reports = signal<ReportItem[]>([]);
  readonly title = signal('');
  readonly format = signal<'pdf' | 'csv'>('pdf');
  readonly loading = signal(true);
  readonly generating = signal(false);
  readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    void this.initReports();
  }

  async initReports(): Promise<void> {
    this.loading.set(true);
    try {
      if (this.workspace.datasets().length === 0) {
        await this.workspace.refreshWorkspace();
      }
      const res = await firstValueFrom(this.reportService.listReports());
      this.reports.set(res.reports);
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to load reports.'));
    } finally {
      this.loading.set(false);
    }
  }

  async generateReport(): Promise<void> {
    const id = this.activeId();
    if (!id) return;
    this.generating.set(true);
    this.errorMessage.set(null);
    try {
      const res = await firstValueFrom(
        this.reportService.generateReport({
          datasetId: id,
          title: this.title().trim() || undefined,
          format: this.format(),
        })
      );
      this.reports.update((list) => [res.report, ...list]);
      this.title.set('');
      if (this.format() === 'pdf') {
        this.downloadPdf(res.report);
      } else {
        this.downloadCsv(res.report);
      }
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to generate report.'));
    } finally {
      this.generating.set(false);
    }
  }

  downloadPdf(rep: ReportItem): void {
    const s = rep.summaryJson;
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text(rep.title, 14, 18);
    doc.setFontSize(10);
    doc.text(
      `Dataset: ${s.datasetName} (${s.category}) · Rows: ${s.overview.rows} · Columns: ${s.overview.columns} · Quality: ${s.overview.qualityScore}%`,
      14,
      26
    );

    autoTable(doc, {
      startY: 32,
      head: [['Column', 'Type', 'Missing', 'Unique', 'Mean', 'Median', 'Outliers']],
      body: s.columns.map((c) => [
        c.name,
        c.dataType,
        String(c.missingCount),
        String(c.uniqueCount),
        c.mean !== null ? String(c.mean) : '-',
        c.median !== null ? String(c.median) : '-',
        String(c.outlierCount),
      ]),
      styles: { fontSize: 8 },
    });

    if (s.insights.length > 0) {
      const afterTable = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
      let y = (afterTable?.finalY ?? 120) + 10;
      if (y > 260) {
        doc.addPage();
        y = 18;
      }
      doc.setFontSize(12);
      doc.text('Grounded Analytical Insights', 14, y);
      y += 6;
      doc.setFontSize(9);
      s.insights.slice(0, 6).forEach((ins) => {
        if (y > 270) {
          doc.addPage();
          y = 18;
        }
        doc.text(`• ${ins.title} (${ins.category}): ${ins.evidenceText}`, 14, y, {
          maxWidth: 180,
        });
        y += 10;
      });
    }

    const slug = rep.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    doc.save(`${slug || 'insightflow-report'}.pdf`);
  }

  downloadCsv(rep: ReportItem): void {
    const s = rep.summaryJson;
    const header = ['Column', 'Type', 'Missing', 'Unique', 'Mean', 'Median', 'StdDev', 'Min', 'Max', 'Outliers'];
    const rows = s.columns.map((c) => [
      `"${c.name.replace(/"/g, '""')}"`,
      c.dataType,
      c.missingCount,
      c.uniqueCount,
      c.mean ?? '',
      c.median ?? '',
      c.stdDev ?? '',
      c.min ?? '',
      c.max ?? '',
      c.outlierCount,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = rep.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.download = `${slug || 'insightflow-summary'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
