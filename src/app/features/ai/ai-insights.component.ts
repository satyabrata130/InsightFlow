import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import type { AiInsightItem } from '../../core/models/insightflow.models';
import { AiService } from '../../core/services/ai.service';
import { AuthService } from '../../core/services/auth.service';
import { WorkspaceStateService } from '../../core/services/workspace-state.service';

@Component({
  selector: 'app-ai-insights',
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, MatIconModule],
  template: `
    @if (!activeId()) {
      <div class="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
        Upload or select a dataset first to generate AI analytical insights.
      </div>
    } @else {
      <div class="space-y-6">
        <div class="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <label class="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Dataset
            </label>
            <select
              [ngModel]="activeId()"
              (ngModelChange)="onDatasetSwitch($event)"
              class="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              @for (d of workspace.datasets(); track d.id) {
                <option [ngValue]="d.id">{{ d.name }}</option>
              }
            </select>
          </div>

          <button
            type="button"
            (click)="generateInsights()"
            [disabled]="generating()"
            class="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">auto_awesome</mat-icon>
            <span>{{ generating() ? 'Analysing dataset...' : 'Generate AI Insights' }}</span>
          </button>
        </div>

        @if (providerNote()) {
          <div class="px-4 py-2.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] text-indigo-600 dark:text-indigo-400">
              verified_user
            </mat-icon>
            <span>{{ providerNote() }}</span>
          </div>
        }

        @if (errorMessage()) {
          <div class="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {{ errorMessage() }}
          </div>
        }

        @if (loading()) {
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            @for (n of [1, 2, 3, 4]; track n) {
              <div class="h-44 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"></div>
            }
          </div>
        } @else if (insights().length === 0) {
          <div class="p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
            <mat-icon class="text-indigo-500 !text-[32px] !w-[32px] !h-[32px]">auto_awesome</mat-icon>
            <p class="text-sm font-medium text-slate-900 dark:text-white">
              No grounded insights generated for this dataset yet
            </p>
            <p class="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Click Generate AI Insights to run statistical correlation, outlier, and distribution checks followed by plain-language explanation.
            </p>
          </div>
        } @else {
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            @for (ins of insights(); track ins.id) {
              <article class="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-4">
                <div class="space-y-2.5">
                  <div class="flex items-center justify-between gap-2">
                    <span class="px-2 py-0.5 text-[11px] font-medium rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                      {{ ins.category }}
                    </span>
                    <span class="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                      Grounded Evidence
                    </span>
                  </div>

                  <h3 class="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {{ ins.title }}
                  </h3>
                  <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {{ ins.explanation }}
                  </p>
                </div>

                <div class="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <p class="font-mono text-[11px] text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-800">
                    Evidence: {{ ins.evidenceText }}
                  </p>
                  @if (ins.significance) {
                    <p class="text-slate-500 dark:text-slate-400">
                      <span class="font-medium text-slate-700 dark:text-slate-200">Why it matters:</span>
                      {{ ins.significance }}
                    </p>
                  }
                  @if (ins.nextAction) {
                    <p class="text-cyan-700 dark:text-cyan-400 font-medium">
                      Next action: {{ ins.nextAction }}
                    </p>
                  }
                </div>
              </article>
            }
          </div>
        }
      </div>
    }
  `,
})
export class AiInsightsComponent implements OnInit {
  private readonly aiService = inject(AiService);
  private readonly auth = inject(AuthService);
  readonly workspace = inject(WorkspaceStateService);

  readonly activeId = computed(() => this.workspace.activeDatasetId());
  readonly insights = signal<AiInsightItem[]>([]);
  readonly loading = signal(false);
  readonly generating = signal(false);
  readonly providerNote = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    void this.initView();
  }

  async initView(): Promise<void> {
    if (this.workspace.datasets().length === 0) {
      await this.workspace.refreshWorkspace();
    }
    await this.loadInsights();
  }

  async onDatasetSwitch(id: number): Promise<void> {
    this.workspace.selectDataset(Number(id));
    this.providerNote.set(null);
    await this.loadInsights();
  }

  async loadInsights(): Promise<void> {
    const id = this.activeId();
    if (!id) return;
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      const res = await firstValueFrom(this.aiService.listInsights(id));
      this.insights.set(res.insights);
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to load insights.'));
    } finally {
      this.loading.set(false);
    }
  }

  async generateInsights(): Promise<void> {
    const id = this.activeId();
    if (!id) return;
    this.generating.set(true);
    this.errorMessage.set(null);
    try {
      const res = await firstValueFrom(this.aiService.generateInsights(id));
      this.insights.set(res.insights);
      this.providerNote.set(res.providerNote);
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to generate insights.'));
    } finally {
      this.generating.set(false);
    }
  }
}
