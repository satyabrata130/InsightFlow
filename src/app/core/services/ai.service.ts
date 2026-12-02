import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import type {
  AiConversationItem,
  AiInsightItem,
  AiMessageItem,
} from '../models/insightflow.models';

@Injectable({ providedIn: 'root' })
export class AiService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  listInsights(datasetId?: number): Observable<{ insights: AiInsightItem[] }> {
    let params = new HttpParams();
    if (datasetId) params = params.set('datasetId', String(datasetId));
    return this.http.get<{ insights: AiInsightItem[] }>(`${this.base}/api/ai/insights`, {
      params,
    });
  }

  generateInsights(datasetId: number): Observable<{
    insights: AiInsightItem[];
    usedLlm: boolean;
    providerNote: string;
  }> {
    return this.http.post<{
      insights: AiInsightItem[];
      usedLlm: boolean;
      providerNote: string;
    }>(`${this.base}/api/ai/insights`, { datasetId });
  }

  listConversations(datasetId?: number): Observable<{ conversations: AiConversationItem[] }> {
    let params = new HttpParams();
    if (datasetId) params = params.set('datasetId', String(datasetId));
    return this.http.get<{ conversations: AiConversationItem[] }>(
      `${this.base}/api/ai/conversations`,
      { params }
    );
  }

  askAssistant(payload: {
    datasetId: number;
    conversationId?: number;
    question: string;
  }): Observable<{
    conversationId: number;
    message: AiMessageItem;
    usedLlm: boolean;
  }> {
    return this.http.post<{
      conversationId: number;
      message: AiMessageItem;
      usedLlm: boolean;
    }>(`${this.base}/api/ai/chat`, payload);
  }
}
