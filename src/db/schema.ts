import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  role: text('role').notNull().default('user'), // 'user' | 'admin'
  passwordHash: text('password_hash'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const datasets = pgTable('datasets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  description: text('description').default('').notNull(),
  category: text('category').default('Custom').notNull(),
  originalFilename: text('original_filename').notNull(),
  fileFormat: text('file_format').notNull(), // 'csv' | 'xlsx'
  fileSizeBytes: integer('file_size_bytes').notNull(),
  rowCount: integer('row_count').notNull(),
  columnCount: integer('column_count').notNull(),
  storagePath: text('storage_path').notNull(),
  activeVersionNumber: integer('active_version_number').default(1).notNull(),
  qualityScore: real('quality_score').default(100).notNull(),
  duplicateCount: integer('duplicate_count').default(0).notNull(),
  missingCellCount: integer('missing_cell_count').default(0).notNull(),
  isDemo: boolean('is_demo').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const datasetColumns = pgTable('dataset_columns', {
  id: serial('id').primaryKey(),
  datasetId: integer('dataset_id')
    .references(() => datasets.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  dataType: text('data_type').notNull(), // 'numeric' | 'categorical' | 'datetime' | 'boolean'
  missingCount: integer('missing_count').default(0).notNull(),
  uniqueCount: integer('unique_count').default(0).notNull(),
  statsJson: jsonb('stats_json').$type<Record<string, unknown>>().notNull(),
});

export const datasetVersions = pgTable('dataset_versions', {
  id: serial('id').primaryKey(),
  datasetId: integer('dataset_id')
    .references(() => datasets.id, { onDelete: 'cascade' })
    .notNull(),
  versionNumber: integer('version_number').notNull(),
  storagePath: text('storage_path').notNull(),
  rowCount: integer('row_count').notNull(),
  columnCount: integer('column_count').notNull(),
  notes: text('notes').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const dataCleaningOperations = pgTable('data_cleaning_operations', {
  id: serial('id').primaryKey(),
  datasetId: integer('dataset_id')
    .references(() => datasets.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  versionNumber: integer('version_number').notNull(),
  operationType: text('operation_type').notNull(),
  parametersJson: jsonb('parameters_json').$type<Record<string, unknown>>().notNull(),
  rowsAffected: integer('rows_affected').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const analyses = pgTable('analyses', {
  id: serial('id').primaryKey(),
  datasetId: integer('dataset_id')
    .references(() => datasets.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  analysisType: text('analysis_type').notNull(), // 'eda' | 'correlation' | 'outliers'
  summaryJson: jsonb('summary_json').$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const visualizations = pgTable('visualizations', {
  id: serial('id').primaryKey(),
  datasetId: integer('dataset_id')
    .references(() => datasets.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  chartType: text('chart_type').notNull(),
  configJson: jsonb('config_json').$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const dashboards = pgTable('dashboards', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  description: text('description').default('').notNull(),
  layoutJson: jsonb('layout_json').$type<Record<string, unknown>>().default({}).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const dashboardWidgets = pgTable('dashboard_widgets', {
  id: serial('id').primaryKey(),
  dashboardId: integer('dashboard_id')
    .references(() => dashboards.id, { onDelete: 'cascade' })
    .notNull(),
  widgetType: text('widget_type').notNull(), // 'chart' | 'kpi' | 'table' | 'insight'
  visualizationId: integer('visualization_id').references(() => visualizations.id, {
    onDelete: 'set null',
  }),
  datasetId: integer('dataset_id').references(() => datasets.id, {
    onDelete: 'set null',
  }),
  title: text('title').notNull(),
  colSpan: integer('col_span').default(6).notNull(),
  rowHeight: integer('row_height').default(340).notNull(),
  positionOrder: integer('position_order').default(0).notNull(),
  configJson: jsonb('config_json').$type<Record<string, unknown>>().default({}).notNull(),
});

export const aiInsights = pgTable('ai_insights', {
  id: serial('id').primaryKey(),
  datasetId: integer('dataset_id')
    .references(() => datasets.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  category: text('category').notNull(),
  explanation: text('explanation').notNull(),
  evidenceText: text('evidence_text').notNull(),
  relevantColumns: jsonb('relevant_columns').$type<string[]>().notNull(),
  significance: text('significance').notNull(),
  nextAction: text('next_action').notNull(),
  isGrounded: boolean('is_grounded').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aiConversations = pgTable('ai_conversations', {
  id: serial('id').primaryKey(),
  datasetId: integer('dataset_id')
    .references(() => datasets.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aiMessages = pgTable('ai_messages', {
  id: serial('id').primaryKey(),
  conversationId: integer('conversation_id')
    .references(() => aiConversations.id, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull(), // 'user' | 'assistant'
  content: text('content').notNull(),
  computedResultJson: jsonb('computed_result_json').$type<Record<string, unknown> | null>(),
  chartSpecJson: jsonb('chart_spec_json').$type<Record<string, unknown> | null>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const mlExperiments = pgTable('ml_experiments', {
  id: serial('id').primaryKey(),
  datasetId: integer('dataset_id')
    .references(() => datasets.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  modelType: text('model_type').notNull(),
  targetColumn: text('target_column'),
  featureColumns: jsonb('feature_columns').$type<string[]>().notNull(),
  metricsJson: jsonb('metrics_json').$type<Record<string, unknown>>().notNull(),
  predictionsJson: jsonb('predictions_json').$type<Record<string, unknown> | null>(),
  limitations: text('limitations').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const generatedReports = pgTable('generated_reports', {
  id: serial('id').primaryKey(),
  datasetId: integer('dataset_id').references(() => datasets.id, {
    onDelete: 'set null',
  }),
  dashboardId: integer('dashboard_id').references(() => dashboards.id, {
    onDelete: 'set null',
  }),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  format: text('format').notNull(), // 'pdf' | 'csv'
  summaryJson: jsonb('summary_json').$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  type: text('type').default('info').notNull(),
  isRead: boolean('is_read').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const appSettings = pgTable('app_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  valueJson: jsonb('value_json').$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  datasets: many(datasets),
  dashboards: many(dashboards),
  visualizations: many(visualizations),
  notifications: many(notifications),
}));

export const datasetsRelations = relations(datasets, ({ one, many }) => ({
  owner: one(users, {
    fields: [datasets.userId],
    references: [users.id],
  }),
  columns: many(datasetColumns),
  versions: many(datasetVersions),
  cleaningOperations: many(dataCleaningOperations),
  analyses: many(analyses),
  visualizations: many(visualizations),
  insights: many(aiInsights),
  conversations: many(aiConversations),
  experiments: many(mlExperiments),
}));

export const dashboardsRelations = relations(dashboards, ({ one, many }) => ({
  owner: one(users, {
    fields: [dashboards.userId],
    references: [users.id],
  }),
  widgets: many(dashboardWidgets),
}));
