import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  analyses,
  datasetColumns,
  datasets,
  datasetVersions,
  notifications,
} from '../db/schema.ts';
import {
  parseCsvOrXlsxBuffer,
  profileDataset,
  saveRowsAsCsv,
  type DataRow,
} from './analyticsEngine.ts';
import { getDemoDatasets } from './demoData.ts';

export async function persistDatasetProfile(
  datasetId: number,
  columns: string[],
  rows: DataRow[],
  userId: number
) {
  const profile = profileDataset(columns, rows);

  await db.delete(datasetColumns).where(eq(datasetColumns.datasetId, datasetId));

  if (profile.columns.length > 0) {
    await db.insert(datasetColumns).values(
      profile.columns.map((c) => ({
        datasetId,
        name: c.name,
        dataType: c.dataType,
        missingCount: c.missingCount,
        uniqueCount: c.uniqueCount,
        statsJson: c.stats as Record<string, unknown>,
      }))
    );
  }

  await db
    .update(datasets)
    .set({
      rowCount: profile.rowCount,
      columnCount: profile.columnCount,
      qualityScore: profile.qualityScore,
      duplicateCount: profile.duplicateCount,
      missingCellCount: profile.missingCellCount,
      updatedAt: new Date(),
    })
    .where(eq(datasets.id, datasetId));

  await db.insert(analyses).values({
    datasetId,
    userId,
    analysisType: 'eda',
    summaryJson: profile as unknown as Record<string, unknown>,
  });

  return profile;
}

export async function importSampleDatasetForUser(
  userId: number,
  category: 'Education' | 'Sales' | 'HR'
) {
  const demos = getDemoDatasets();
  const demo = demos.find((d) => d.category === category);
  if (!demo) {
    throw new Error('Requested sample dataset does not exist.');
  }

  const buffer = Buffer.from(demo.csvContent, 'utf8');
  const parsed = parseCsvOrXlsxBuffer(buffer, '.csv');
  const storagePath = `user_${userId}/sample_${demo.category.toLowerCase()}_${Date.now()}.csv`;
  const byteSize = saveRowsAsCsv(storagePath, parsed.columns, parsed.rows);

  const [created] = await db
    .insert(datasets)
    .values({
      userId,
      name: demo.name,
      description: demo.description,
      category: demo.category,
      originalFilename: demo.filename,
      fileFormat: 'csv',
      fileSizeBytes: byteSize,
      rowCount: parsed.rows.length,
      columnCount: parsed.columns.length,
      storagePath,
      activeVersionNumber: 1,
      isDemo: true,
    })
    .returning();

  await db.insert(datasetVersions).values({
    datasetId: created.id,
    versionNumber: 1,
    storagePath,
    rowCount: parsed.rows.length,
    columnCount: parsed.columns.length,
    notes: 'Imported sample dataset',
  });

  const profile = await persistDatasetProfile(created.id, parsed.columns, parsed.rows, userId);

  await db.insert(notifications).values({
    userId,
    title: 'Sample Dataset Loaded',
    message: `"${created.name}" (${profile.rowCount} rows) is ready for analysis.`,
    type: 'info',
  });

  return { dataset: created, profile };
}
