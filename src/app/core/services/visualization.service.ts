import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import type {
  ChartPayload,
  VisualizationConfig,
  VisualizationItem,
} from '../models/insightflow.models';

@Injectable({ providedIn: 'root' })
export class VisualizationService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  listVisualizations(): Observable<{ visualizations: VisualizationItem[] }> {
    return this.http.get<{ visualizations: VisualizationItem[] }>(
      `${this.base}/api/visualizations`
    );
  }

  computeChart(payload: {
    datasetId: number;
    chartType: string;
    xAxis?: string;
    yAxis?: string;
    zAxis?: string;
    groupBy?: string;
    aggregation?: 'sum' | 'avg' | 'count' | 'min' | 'max';
    filterCol?: string;
    filterVal?: string;
  }): Observable<ChartPayload> {
    return this.http.post<ChartPayload>(`${this.base}/api/visualizations/compute`, payload);
  }

  saveVisualization(payload: {
    datasetId: number;
    title: string;
    chartType: string;
    configJson: VisualizationConfig;
  }): Observable<{ visualization: VisualizationItem }> {
    return this.http.post<{ visualization: VisualizationItem }>(
      `${this.base}/api/visualizations`,
      payload
    );
  }

  deleteVisualization(id: number): Observable<{ ok: boolean }> {
    return this.http.delete<{ ok: boolean }>(`${this.base}/api/visualizations/${id}`);
  }
}
