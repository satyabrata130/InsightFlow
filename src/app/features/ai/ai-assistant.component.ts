import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import type {
  AiConversationItem,
  AiMessageItem,
  ChartPayload,
} from '../../core/models/insightflow.models';
import { AiService } from '../../core/services/ai.service';
import { AuthService } from '../../core/services/auth.service';
import { WorkspaceStateService } from '../../core/services/workspace-state.service';
import { EChartViewComponent } from '../../shared/components/echart-view/echart-view.component';

const SUGGESTED_QUESTIONS = [
  'Which metric has the highest average across groups?',
  'Are there outliers or missing values in my numeric columns?',
  'Which columns show the strongest correlation?',
  'Give me a top-10 breakdown by primary category.',
];

@Component({
  selector: 'app-ai-assistant',
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, MatIconModule, EChartViewComponent],
  template: `
    @if (!activeId()) {
      <div class="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
        Upload or select a dataset first to ask natural-language analytical questions.
      </div>
    } @else {
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- Thread History Sidebar -->
        <aside class="lg:col-span-4 space-y-4">
          <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div>
              <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Dataset Context
              </label>
              <select
                [ngModel]="activeId()"
                (ngModelChange)="onDatasetSwitch($event)"
                class="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                @for (d of workspace.datasets(); track d.id) {
                  <option [ngValue]="d.id">{{ d.name }}</option>
                }
              </select>
            </div>

            <button
              type="button"
              (click)="startNewThread()"
              class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">add_comment</mat-icon>
              <span>New Analysis Thread</span>
            </button>
          </div>

          <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <h2 class="font-display text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Saved Conversations ({{ conversations().length }})
            </h2>
            @if (conversations().length === 0) {
              <p class="text-xs text-slate-500 py-2">No threads yet for this dataset.</p>
            } @else {
              <div class="space-y-1 max-h-80 overflow-y-auto">
                @for (c of conversations(); track c.id) {
                  <button
                    type="button"
                    (click)="selectedConversationId.set(c.id)"
                    [class]="
                      'w-full text-left px-3 py-2 rounded-lg text-xs transition-colors ' +
                      (selectedConversationId() === c.id
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-medium'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800')
                    "
                  >
                    <p class="truncate">{{ c.title }}</p>
                    <p class="text-[11px] text-slate-400 mt-0.5">
                      {{ c.messages.length }} message(s)
                    </p>
                  </button>
                }
              </div>
            }
          </div>
        </aside>

        <!-- Chat Workspace -->
        <section class="lg:col-span-8 flex flex-col rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden min-h-[560px]">
          <div class="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h2 class="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Analytical Q&amp;A Assistant
              </h2>
              <p class="text-xs text-slate-500 dark:text-slate-400">
                Server-computed statistics explained in plain language
              </p>
            </div>
          </div>

          <div class="flex-1 p-5 space-y-4 overflow-y-auto max-h-[520px]">
            @if (messages().length === 0) {
              <div class="py-8 space-y-4">
                <p class="text-xs text-slate-500 dark:text-slate-400 text-center">
                  Ask a quantitative question about your dataset or try a prompt below:
                </p>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  @for (q of suggestedQuestions; track q) {
                    <button
                      type="button"
                      (click)="askQuestion(q)"
                      class="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-left text-xs text-slate-700 dark:text-slate-300 hover:border-indigo-500 transition-colors"
                    >
                      {{ q }}
                    </button>
                  }
                </div>
              </div>
            } @else {
              @for (m of messages(); track m.id) {
                <div
                  [class]="
                    'rounded-xl p-4 space-y-3 ' +
                    (m.role === 'user'
                      ? 'bg-indigo-600 text-white ml-8'
                      : 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 mr-4')
                  "
                >
                  <p class="text-xs font-semibold uppercase tracking-wide opacity-75">
                    {{ m.role === 'user' ? 'You' : 'InsightFlow Analyst' }}
                  </p>
                  <p class="text-sm whitespace-pre-line leading-relaxed">{{ m.content }}</p>

                  @if (toChartPayload(m); as chart) {
                    <div class="pt-2 bg-white dark:bg-slate-900 rounded-lg p-3 border border-slate-200 dark:border-slate-800">
                      <app-echart-view [data]="chart" [height]="260" />
                    </div>
                  }

                  @if (m.computedResultJson) {
                    <details class="text-xs">
                      <summary class="cursor-pointer text-slate-500 dark:text-slate-400 hover:text-indigo-500">
                        View deterministic server computation
                      </summary>
                      <pre class="mt-2 p-2.5 rounded bg-slate-900 text-slate-200 overflow-x-auto text-[11px]">{{ m.computedResultJson | json }}</pre>
                    </details>
                  }
                </div>
              }
            }
          </div>

          @if (errorMessage()) {
            <div class="mx-5 mb-2 p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {{ errorMessage() }}
            </div>
          }

          <form
            (ngSubmit)="askQuestion()"
            class="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
          >
            <input
              type="text"
              [ngModel]="question()"
              (ngModelChange)="question.set($event)"
              name="question"
              placeholder="Ask a question about trends, correlations, averages, or segments..."
              [disabled]="asking()"
              class="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              [disabled]="asking() || !question().trim()"
              class="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">send</mat-icon>
              <span>{{ asking() ? 'Analysing...' : 'Ask' }}</span>
            </button>
          </form>
        </section>
      </div>
    }
  `,
})
export class AiAssistantComponent implements OnInit {
  private readonly aiService = inject(AiService);
  private readonly auth = inject(AuthService);
  readonly workspace = inject(WorkspaceStateService);

  readonly suggestedQuestions = SUGGESTED_QUESTIONS;
  readonly activeId = computed(() => this.workspace.activeDatasetId());

  readonly conversations = signal<AiConversationItem[]>([]);
  readonly selectedConversationId = signal<number | null>(null);
  readonly question = signal('');
  readonly asking = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly activeConversation = computed(
    () =>
      this.conversations().find((c) => c.id === this.selectedConversationId()) ?? null
  );

  readonly messages = computed<AiMessageItem[]>(
    () => this.activeConversation()?.messages ?? []
  );

  ngOnInit(): void {
    void this.initChat();
  }

  async initChat(): Promise<void> {
    if (this.workspace.datasets().length === 0) {
      await this.workspace.refreshWorkspace();
    }
    await this.loadConversations();
  }

  async onDatasetSwitch(id: number): Promise<void> {
    this.workspace.selectDataset(Number(id));
    this.selectedConversationId.set(null);
    await this.loadConversations();
  }

  startNewThread(): void {
    this.selectedConversationId.set(null);
  }

  async loadConversations(): Promise<void> {
    const id = this.activeId();
    if (!id) return;
    try {
      const res = await firstValueFrom(this.aiService.listConversations(id));
      this.conversations.set(res.conversations);
      if (res.conversations.length > 0 && !this.selectedConversationId()) {
        this.selectedConversationId.set(res.conversations[0].id);
      }
    } catch {
      // handled per submission
    }
  }

  async askQuestion(overrideText?: string): Promise<void> {
    const id = this.activeId();
    const promptText = (overrideText ?? this.question()).trim();
    if (!id || !promptText) return;

    this.asking.set(true);
    this.errorMessage.set(null);
    if (!overrideText) {
      this.question.set('');
    }

    try {
      const res = await firstValueFrom(
        this.aiService.askAssistant({
          datasetId: id,
          conversationId: this.selectedConversationId() || undefined,
          question: promptText,
        })
      );
      await this.loadConversations();
      this.selectedConversationId.set(res.conversationId);
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to process analytical query.'));
    } finally {
      this.asking.set(false);
    }
  }

  toChartPayload(m: AiMessageItem): ChartPayload | null {
    const spec = m.chartSpecJson;
    if (!spec) return null;
    if (spec.scatterPoints && spec.scatterPoints.length > 0) {
      return {
        chartType: 'scatter',
        title: spec.title,
        xAxis: spec.xAxisLabel,
        yAxis: spec.yAxisLabel,
        points: spec.scatterPoints.map(([x, y]) => ({ x, y })),
      };
    }
    if (spec.labels && spec.values) {
      return {
        chartType: spec.chartType || 'bar',
        title: spec.title,
        xAxis: spec.xAxisLabel,
        yAxis: spec.yAxisLabel,
        labels: spec.labels,
        values: spec.values,
      };
    }
    return null;
  }
}
