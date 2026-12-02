import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { MlExperimentItem } from '../models/insightflow.models';

@Injectable({ providedIn: 'root' })
export class MlService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  listExperiments(): Observable<{ experiments: MlExperimentItem[] }> {
    return this.http.get<{ experiments: MlExperimentItem[] }>(`${this.base}/api/ml/experiments`);
  }

  trainModel(payload: {
    datasetId: number;
    modelType: string;
    targetColumn?: string;
    featureColumns: string[];
    clusters?: number;
  }): Observable<{ experiment: MlExperimentItem }> {
    return this.http.post<{ experiment: MlExperimentItem }>(`${this.base}/api/ml/train`, payload);
  }
}
