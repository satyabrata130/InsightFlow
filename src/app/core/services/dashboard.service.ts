import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { DashboardItem, DashboardWidgetItem } from '../models/insightflow.models';

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  listDashboards(): Observable<{ dashboards: DashboardItem[] }> {
    return this.http.get<{ dashboards: DashboardItem[] }>(`${this.base}/api/dashboards`);
  }

  createDashboard(name: string, description = ''): Observable<{ dashboard: DashboardItem }> {
    return this.http.post<{ dashboard: DashboardItem }>(`${this.base}/api/dashboards`, {
      name,
      description,
    });
  }

  updateDashboard(
    id: number,
    name: string,
    description = ''
  ): Observable<{ dashboard: DashboardItem }> {
    return this.http.put<{ dashboard: DashboardItem }>(`${this.base}/api/dashboards/${id}`, {
      name,
      description,
    });
  }

  duplicateDashboard(id: number): Observable<{ dashboard: DashboardItem }> {
    return this.http.post<{ dashboard: DashboardItem }>(
      `${this.base}/api/dashboards/${id}/duplicate`,
      {}
    );
  }

  deleteDashboard(id: number): Observable<{ ok: boolean }> {
    return this.http.delete<{ ok: boolean }>(`${this.base}/api/dashboards/${id}`);
  }

  addWidget(
    dashboardId: number,
    payload: {
      widgetType: string;
      visualizationId?: number;
      datasetId?: number;
      title: string;
      colSpan?: number;
      rowHeight?: number;
      configJson?: Record<string, unknown>;
    }
  ): Observable<{ widget: DashboardWidgetItem }> {
    return this.http.post<{ widget: DashboardWidgetItem }>(
      `${this.base}/api/dashboards/${dashboardId}/widgets`,
      payload
    );
  }

  updateWidget(
    dashboardId: number,
    widgetId: number,
    payload: {
      colSpan?: number;
      rowHeight?: number;
      positionOrder?: number;
      title?: string;
    }
  ): Observable<{ widget: DashboardWidgetItem }> {
    return this.http.put<{ widget: DashboardWidgetItem }>(
      `${this.base}/api/dashboards/${dashboardId}/widgets/${widgetId}`,
      payload
    );
  }

  deleteWidget(dashboardId: number, widgetId: number): Observable<{ ok: boolean }> {
    return this.http.delete<{ ok: boolean }>(
      `${this.base}/api/dashboards/${dashboardId}/widgets/${widgetId}`
    );
  }
}
