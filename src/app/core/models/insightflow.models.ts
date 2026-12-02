export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  name: string;
  role: 'user' | 'admin' | string;
  createdAt: string;
}

export interface DatasetItem {
  id: number;
  userId: number;
  name: string;
  description: string;
  category: string;
  originalFilename: string;
  fileFormat: string;
  fileSizeBytes: number;
  rowCount: number;
  columnCount: number;
  storagePath: string;
  activeVersionNumber: number;
  qualityScore: number;
  duplicateCount: number;
  missingCellCount: number;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ColumnProfile {
  name: string;
  dataType: 'numeric' | 'categorical' | 'datetime' | 'boolean';
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  stats: {
    mean?: number;
    median?: number;
    stdDev?: number;
    min?: number;
    max?: number;
    q1?: number;
    q3?: number;
    iqr?: number;
    outlierCount?: number;
    histogram?: { bin: string; count: number }[];
    topValues?: { value: string; count: number }[];
  };
}

export interface DatasetProfile {
  rowCount: number;
  columnCount: number;
  duplicateCount: number;
  missingCellCount: number;
  qualityScore: number;
  columns: ColumnProfile[];
  correlations: {
    columns: string[];
    matrix: number[][];
    strongPairs: { colA: string; colB: string; r: number }[];
  };
}

export interface DatasetVersion {
  id: number;
  datasetId: number;
  versionNumber: number;
  rowCount: number;
  columnCount: number;
  notes: string;
  createdAt: string;
}

export interface CleaningOperationRecord {
  id: number;
  datasetId: number;
  versionNumber: number;
  operationType: string;
  parametersJson: Record<string, unknown>;
  rowsAffected: number;
  createdAt: string;
}

export interface CleaningPreviewDelta {
  summary: string;
  rowsAffected: number;
  before: {
    rowCount: number;
    columnCount: number;
    missingCellCount: number;
    duplicateCount: number;
    qualityScore: number;
  };
  after: {
    rowCount: number;
    columnCount: number;
    missingCellCount: number;
    duplicateCount: number;
    qualityScore: number;
  };
  sampleColumns: string[];
  sampleRows: Record<string, unknown>[];
}

export interface VisualizationConfig {
  xAxis?: string;
  yAxis?: string;
  zAxis?: string;
  groupBy?: string;
  aggregation?: 'sum' | 'avg' | 'count' | 'min' | 'max';
  filterCol?: string;
  filterVal?: string;
  colorTheme?: string;
  showLegend?: boolean;
}

export interface VisualizationItem {
  id: number;
  datasetId: number;
  title: string;
  chartType: string;
  configJson: VisualizationConfig;
  createdAt: string;
}

export interface ChartPayload {
  chartType: string;
  title?: string;
  xAxis?: string;
  yAxis?: string;
  zAxis?: string;
  labels?: string[];
  values?: number[];
  points?: { x: number; y: number; z?: number; group?: string }[];
  categories?: string[];
  boxData?: [number, number, number, number, number][];
  correlationMatrix?: {
    columns: string[];
    matrix: number[][];
  };
  colorTheme?: string;
  showLegend?: boolean;
}

export interface DashboardWidgetItem {
  id: number;
  dashboardId: number;
  widgetType: 'chart' | 'kpi' | 'table' | 'insight' | string;
  visualizationId: number | null;
  datasetId: number | null;
  title: string;
  colSpan: number;
  rowHeight: number;
  positionOrder: number;
  configJson: Record<string, unknown>;
}

export interface DashboardItem {
  id: number;
  name: string;
  description: string;
  widgets: DashboardWidgetItem[];
  createdAt: string;
  updatedAt: string;
}

export interface AiInsightItem {
  id: number;
  datasetId: number;
  title: string;
  category: string;
  explanation: string;
  evidenceText: string;
  relevantColumns: string[];
  significance: string;
  nextAction: string;
  isGrounded: boolean;
  createdAt: string;
}

export interface AiMessageItem {
  id: number;
  conversationId: number;
  role: 'user' | 'assistant' | string;
  content: string;
  computedResultJson?: Record<string, unknown> | null;
  chartSpecJson?: {
    chartType: string;
    title: string;
    xAxisLabel: string;
    yAxisLabel: string;
    labels: string[];
    values: number[];
    scatterPoints?: [number, number][];
  } | null;
  createdAt: string;
}

export interface AiConversationItem {
  id: number;
  datasetId: number;
  title: string;
  createdAt: string;
  messages: AiMessageItem[];
}

export interface MlExperimentItem {
  id: number;
  datasetId: number;
  modelType: string;
  targetColumn: string | null;
  featureColumns: string[];
  metricsJson: Record<string, unknown>;
  predictionsJson: Record<string, unknown> | null;
  limitations: string;
  createdAt: string;
}

export interface ReportSummaryPayload {
  datasetName: string;
  category: string;
  generatedAt: string;
  overview: {
    rows: number;
    columns: number;
    missingCells: number;
    duplicates: number;
    qualityScore: number;
  };
  columns: {
    name: string;
    dataType: string;
    missingCount: number;
    uniqueCount: number;
    mean: number | null;
    median: number | null;
    stdDev: number | null;
    min: number | null;
    max: number | null;
    outlierCount: number;
  }[];
  insights: {
    title: string;
    category: string;
    explanation: string;
    evidenceText: string;
    nextAction: string;
  }[];
  mlExperiments: {
    modelType: string;
    targetColumn: string | null;
    limitations: string;
  }[];
}

export interface ReportItem {
  id: number;
  datasetId: number | null;
  title: string;
  format: string;
  summaryJson: ReportSummaryPayload;
  createdAt: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}

export interface OverviewResponse {
  kpis: {
    totalDatasets: number;
    totalRecords: number;
    totalDashboards: number;
    totalVisualizations: number;
    avgQualityScore: number;
  };
  datasets: DatasetItem[];
  recentInsights: AiInsightItem[];
  recentAnalyses: { id: number; datasetId: number; analysisType: string; createdAt: string }[];
}

export interface AdminUserRow {
  id: number;
  email: string;
  name: string;
  role: 'user' | 'admin';
  isActive: boolean;
  datasetCount: number;
  createdAt: string;
}

export interface AdminOverviewResponse {
  stats: {
    totalUsers: number;
    totalDatasets: number;
    totalAnalyses: number;
    totalExperiments: number;
    totalReports: number;
  };
  users: AdminUserRow[];
  recentDatasets: DatasetItem[];
  settings: { key: string; valueJson: Record<string, unknown> }[];
}
