import 'dotenv/config';
import express from 'express';
import rateLimit from 'express-rate-limit';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  aiConversations,
  aiInsights,
  aiMessages,
  analyses,
  appSettings,
  dashboards,
  dashboardWidgets,
  dataCleaningOperations,
  datasetColumns,
  datasets,
  datasetVersions,
  generatedReports,
  mlExperiments,
  notifications,
  users,
  visualizations,
} from './src/db/schema.ts';
import {
  hashPassword,
  requireAdmin,
  requireAuth,
  signJwt,
  verifyPassword,
  type AuthRequest,
} from './src/server/auth.ts';
import {
  applyCleaningOperation,
  executeAnalyticalQuery,
  loadDatasetFromStorage,
  parseCsvOrXlsxBuffer,
  profileDataset,
  resolveSafeUploadPath,
  saveRowsAsCsv,
  type CleaningAction,
} from './src/server/analyticsEngine.ts';
import { importSampleDatasetForUser, persistDatasetProfile } from './src/server/datasetSeed.ts';
import {
  explainComputedQueryResult,
  generateDatasetInsights,
  planAnalyticalQuery,
} from './src/server/geminiService.ts';
import { trainMlModel, type MlModelType } from './src/server/mlEngine.ts';

const OWNER_ADMIN_EMAIL = 'beherapuspanjali421@gmail.com';
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
});

async function assertDatasetOwnership(datasetId: number, userId: number, isAdmin: boolean) {
  const rows = await db.select().from(datasets).where(eq(datasets.id, datasetId)).limit(1);
  if (rows.length === 0) return null;
  if (rows[0].userId !== userId && !isAdmin) return 'FORBIDDEN' as const;
  return rows[0];
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down briefly.' },
  });
  app.use('/api', apiLimiter);

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'InsightFlow API' });
  });

  // =========================================================================
  // AUTHENTICATION ENDPOINTS
  // =========================================================================
  app.post('/api/auth/register', async (req, res) => {
    try {
      const { name, email, password } = req.body as {
        name?: string;
        email?: string;
        password?: string;
      };
      if (!name || !email || !password) {
        res.status(400).json({ error: 'Name, email, and password are required.' });
        return;
      }
      const cleanEmail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }

      const existing = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, cleanEmail))
        .limit(1);

      if (existing.length > 0) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const anyUser = await db.select({ id: users.id }).from(users).limit(1);
      const assignedRole =
        anyUser.length === 0 || cleanEmail === OWNER_ADMIN_EMAIL ? 'admin' : 'user';

      const uid = `local_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      const passwordHash = hashPassword(password);

      const [created] = await db
        .insert(users)
        .values({
          uid,
          email: cleanEmail,
          name: name.trim(),
          role: assignedRole,
          passwordHash,
        })
        .returning();

      const token = signJwt({
        userId: created.id,
        uid: created.uid,
        email: created.email,
        role: created.role,
      });

      res.status(201).json({
        token,
        user: {
          id: created.id,
          uid: created.uid,
          email: created.email,
          name: created.name,
          role: created.role,
          createdAt: created.createdAt,
        },
      });
    } catch (error) {
      console.error('Registration failed:', error);
      res.status(500).json({ error: 'Registration failed. Please try again.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const { email, password } = req.body as { email?: string; password?: string };
      if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }
      const cleanEmail = email.trim().toLowerCase();
      const rows = await db
        .select()
        .from(users)
        .where(eq(users.email, cleanEmail))
        .limit(1);

      const user = rows[0];
      if (!user || !user.passwordHash) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }
      if (!verifyPassword(password, user.passwordHash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }
      if (!user.isActive) {
        res.status(403).json({ error: 'Your account has been deactivated.' });
        return;
      }

      const token = signJwt({
        userId: user.id,
        uid: user.uid,
        email: user.email,
        role: user.role,
      });

      res.json({
        token,
        user: {
          id: user.id,
          uid: user.uid,
          email: user.email,
          name: user.name,
          role: user.role,
          createdAt: user.createdAt,
        },
      });
    } catch (error) {
      console.error('Login failed:', error);
      res.status(500).json({ error: 'Unable to sign in right now.' });
    }
  });

  app.post('/api/auth/google-sync', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.dbUser!;
      res.json({
        user: {
          id: user.id,
          uid: user.uid,
          email: user.email,
          name: user.name,
          role: user.role,
          createdAt: user.createdAt,
        },
      });
    } catch (error) {
      console.error('Google sync failed:', error);
      res.status(500).json({ error: 'Failed to synchronize account.' });
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
    const u = req.dbUser!;
    res.json({
      user: {
        id: u.id,
        uid: u.uid,
        email: u.email,
        name: u.name,
        role: u.role,
        createdAt: u.createdAt,
      },
    });
  });

  app.put('/api/auth/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { name } = req.body as { name?: string };
      if (!name || !name.trim()) {
        res.status(400).json({ error: 'Display name is required.' });
        return;
      }
      const [updated] = await db
        .update(users)
        .set({ name: name.trim(), updatedAt: new Date() })
        .where(eq(users.id, req.dbUser!.id))
        .returning();

      res.json({
        user: {
          id: updated.id,
          uid: updated.uid,
          email: updated.email,
          name: updated.name,
          role: updated.role,
          createdAt: updated.createdAt,
        },
      });
    } catch (error) {
      console.error('Profile update failed:', error);
      res.status(500).json({ error: 'Failed to update profile.' });
    }
  });

  // =========================================================================
  // OVERVIEW & NOTIFICATIONS
  // =========================================================================
  app.get('/api/overview', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.dbUser!.id;
      const userDatasets = await db
        .select()
        .from(datasets)
        .where(eq(datasets.userId, uid))
        .orderBy(desc(datasets.updatedAt));

      const userDashboards = await db
        .select()
        .from(dashboards)
        .where(eq(dashboards.userId, uid));

      const userVisualizations = await db
        .select()
        .from(visualizations)
        .where(eq(visualizations.userId, uid));

      const recentInsights = await db
        .select()
        .from(aiInsights)
        .where(eq(aiInsights.userId, uid))
        .orderBy(desc(aiInsights.createdAt))
        .limit(5);

      const recentAnalyses = await db
        .select()
        .from(analyses)
        .where(eq(analyses.userId, uid))
        .orderBy(desc(analyses.createdAt))
        .limit(6);

      const totalRecords = userDatasets.reduce((sum, d) => sum + d.rowCount, 0);
      const avgQuality =
        userDatasets.length > 0
          ? Number(
              (
                userDatasets.reduce((sum, d) => sum + d.qualityScore, 0) /
                userDatasets.length
              ).toFixed(1)
            )
          : 0;

      res.json({
        kpis: {
          totalDatasets: userDatasets.length,
          totalRecords,
          totalDashboards: userDashboards.length,
          totalVisualizations: userVisualizations.length,
          avgQualityScore: avgQuality,
        },
        datasets: userDatasets,
        recentInsights,
        recentAnalyses: recentAnalyses.map((a) => ({
          id: a.id,
          datasetId: a.datasetId,
          analysisType: a.analysisType,
          createdAt: a.createdAt,
        })),
      });
    } catch (error) {
      console.error('Overview failed:', error);
      res.status(500).json({ error: 'Failed to load workspace overview.' });
    }
  });

  app.get('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
    try {
      const items = await db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, req.dbUser!.id))
        .orderBy(desc(notifications.createdAt))
        .limit(20);
      res.json({ notifications: items });
    } catch (error) {
      console.error('Notifications failed:', error);
      res.status(500).json({ error: 'Failed to fetch notifications.' });
    }
  });

  app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
    try {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(eq(notifications.userId, req.dbUser!.id));
      res.json({ ok: true });
    } catch (error) {
      console.error('Mark read failed:', error);
      res.status(500).json({ error: 'Failed to mark notifications read.' });
    }
  });

  // =========================================================================
  // DATASETS & AUTOMATED EDA
  // =========================================================================
  app.get('/api/datasets', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.dbUser!.id;
      const search = String(req.query.search || '').trim().toLowerCase();
      const category = String(req.query.category || '').trim();

      let rows = await db
        .select()
        .from(datasets)
        .where(eq(datasets.userId, uid))
        .orderBy(desc(datasets.createdAt));

      if (search) {
        rows = rows.filter(
          (d) =>
            d.name.toLowerCase().includes(search) ||
            d.originalFilename.toLowerCase().includes(search) ||
            d.description.toLowerCase().includes(search)
        );
      }
      if (category && category !== 'All') {
        rows = rows.filter((d) => d.category === category);
      }

      res.json({ datasets: rows });
    } catch (error) {
      console.error('List datasets failed:', error);
      res.status(500).json({ error: 'Failed to load datasets.' });
    }
  });

  app.post('/api/datasets/load-demo', requireAuth, async (req: AuthRequest, res) => {
    try {
      const category = req.body?.category as 'Education' | 'Sales' | 'HR';
      if (!['Education', 'Sales', 'HR'].includes(category)) {
        res.status(400).json({ error: 'Choose Education, Sales, or HR sample dataset.' });
        return;
      }
      const result = await importSampleDatasetForUser(req.dbUser!.id, category);
      res.status(201).json(result);
    } catch (error) {
      console.error('Load sample dataset failed:', error);
      res.status(500).json({ error: 'Failed to import sample dataset.' });
    }
  });

  app.post('/api/datasets/upload', requireAuth, upload.single('file'), async (req: AuthRequest, res) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please select a CSV or Excel (.xlsx/.xls) file.' });
        return;
      }

      const ext = path.extname(file.originalname).toLowerCase();
      if (!['.csv', '.xlsx', '.xls'].includes(ext)) {
        res.status(400).json({ error: 'Unsupported file format. Only CSV and Excel (.xlsx, .xls) files are allowed.' });
        return;
      }

      const parsed = parseCsvOrXlsxBuffer(file.buffer, ext);
      const uid = req.dbUser!.id;
      const safeBase = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      const storagePath = `user_${uid}/${Date.now()}_${safeBase}.csv`;
      const savedBytes = saveRowsAsCsv(storagePath, parsed.columns, parsed.rows);

      const customName =
        typeof req.body.name === 'string' && req.body.name.trim()
          ? req.body.name.trim()
          : path.basename(file.originalname, ext);

      const category =
        typeof req.body.category === 'string' && req.body.category.trim()
          ? req.body.category.trim()
          : 'Custom';

      const description =
        typeof req.body.description === 'string' ? req.body.description.trim() : '';

      const [created] = await db
        .insert(datasets)
        .values({
          userId: uid,
          name: customName,
          description,
          category,
          originalFilename: file.originalname,
          fileFormat: ext.replace('.', ''),
          fileSizeBytes: savedBytes || file.size,
          rowCount: parsed.rows.length,
          columnCount: parsed.columns.length,
          storagePath,
          activeVersionNumber: 1,
          isDemo: false,
        })
        .returning();

      await db.insert(datasetVersions).values({
        datasetId: created.id,
        versionNumber: 1,
        storagePath,
        rowCount: parsed.rows.length,
        columnCount: parsed.columns.length,
        notes: 'Initial file upload',
      });

      const profile = await persistDatasetProfile(created.id, parsed.columns, parsed.rows, uid);

      await db.insert(notifications).values({
        userId: uid,
        title: 'Dataset Profiled',
        message: `"${created.name}" (${profile.rowCount} rows, ${profile.columnCount} columns) analyzed with ${profile.qualityScore}% quality score.`,
        type: 'info',
      });

      const [fresh] = await db.select().from(datasets).where(eq(datasets.id, created.id)).limit(1);
      res.status(201).json({ dataset: fresh, profile });
    } catch (error) {
      console.error('Upload failed:', error);
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Failed to parse uploaded file.',
      });
    }
  });

  app.get('/api/datasets/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const dataset = await assertDatasetOwnership(id, req.dbUser!.id, req.dbUser!.role === 'admin');
      if (!dataset) {
        res.status(404).json({ error: 'Dataset not found.' });
        return;
      }
      if (dataset === 'FORBIDDEN') {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }

      const cols = await db
        .select()
        .from(datasetColumns)
        .where(eq(datasetColumns.datasetId, id));
      const versions = await db
        .select()
        .from(datasetVersions)
        .where(eq(datasetVersions.datasetId, id))
        .orderBy(desc(datasetVersions.versionNumber));

      res.json({ dataset, columns: cols, versions });
    } catch (error) {
      console.error('Get dataset failed:', error);
      res.status(500).json({ error: 'Failed to retrieve dataset.' });
    }
  });

  app.patch('/api/datasets/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const dataset = await assertDatasetOwnership(id, req.dbUser!.id, req.dbUser!.role === 'admin');
      if (!dataset) {
        res.status(404).json({ error: 'Dataset not found.' });
        return;
      }
      if (dataset === 'FORBIDDEN') {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
      const { name, description } = req.body as { name?: string; description?: string };
      if (!name || !name.trim()) {
        res.status(400).json({ error: 'Dataset name cannot be empty.' });
        return;
      }
      const [updated] = await db
        .update(datasets)
        .set({
          name: name.trim(),
          description: description !== undefined ? description.trim() : dataset.description,
          updatedAt: new Date(),
        })
        .where(eq(datasets.id, id))
        .returning();

      res.json({ dataset: updated });
    } catch (error) {
      console.error('Update dataset failed:', error);
      res.status(500).json({ error: 'Failed to rename dataset.' });
    }
  });

  app.delete('/api/datasets/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const dataset = await assertDatasetOwnership(id, req.dbUser!.id, req.dbUser!.role === 'admin');
      if (!dataset) {
        res.status(404).json({ error: 'Dataset not found.' });
        return;
      }
      if (dataset === 'FORBIDDEN') {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }

      const versions = await db
        .select()
        .from(datasetVersions)
        .where(eq(datasetVersions.datasetId, id));

      for (const v of versions) {
        try {
          const full = resolveSafeUploadPath(v.storagePath);
          if (fs.existsSync(full)) fs.unlinkSync(full);
        } catch {
          // ignore cleanup failure
        }
      }

      await db.delete(datasets).where(eq(datasets.id, id));
      res.json({ ok: true });
    } catch (error) {
      console.error('Delete dataset failed:', error);
      res.status(500).json({ error: 'Failed to delete dataset.' });
    }
  });

  app.get('/api/datasets/:id/preview', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const dataset = await assertDatasetOwnership(id, req.dbUser!.id, req.dbUser!.role === 'admin');
      if (!dataset || dataset === 'FORBIDDEN') {
        res.status(dataset === 'FORBIDDEN' ? 403 : 404).json({ error: 'Dataset inaccessible.' });
        return;
      }

      const parsed = loadDatasetFromStorage(dataset.storagePath);
      const search = String(req.query.search || '').trim().toLowerCase();
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(100, Math.max(5, Number(req.query.limit) || 25));

      let rows = parsed.rows;
      if (search) {
        rows = rows.filter((r) =>
          parsed.columns.some((c) => String(r[c] ?? '').toLowerCase().includes(search))
        );
      }

      const totalFiltered = rows.length;
      const offset = (page - 1) * limit;
      const pagedRows = rows.slice(offset, offset + limit);

      res.json({
        columns: parsed.columns,
        rows: pagedRows,
        totalRows: parsed.rows.length,
        totalFiltered,
        page,
        limit,
      });
    } catch (error) {
      console.error('Preview failed:', error);
      res.status(500).json({ error: 'Failed to load dataset preview.' });
    }
  });

  app.get('/api/datasets/:id/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const dataset = await assertDatasetOwnership(id, req.dbUser!.id, req.dbUser!.role === 'admin');
      if (!dataset || dataset === 'FORBIDDEN') {
        res.status(dataset === 'FORBIDDEN' ? 403 : 404).json({ error: 'Dataset inaccessible.' });
        return;
      }

      const parsed = loadDatasetFromStorage(dataset.storagePath);
      const profile = profileDataset(parsed.columns, parsed.rows);
      res.json({ dataset, profile });
    } catch (error) {
      console.error('Profile failed:', error);
      res.status(500).json({ error: 'Failed to compute EDA profile.' });
    }
  });

  app.get('/api/datasets/:id/download', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const dataset = await assertDatasetOwnership(id, req.dbUser!.id, req.dbUser!.role === 'admin');
      if (!dataset || dataset === 'FORBIDDEN') {
        res.status(dataset === 'FORBIDDEN' ? 403 : 404).json({ error: 'Dataset inaccessible.' });
        return;
      }
      const fullPath = resolveSafeUploadPath(dataset.storagePath);
      res.download(fullPath, `${dataset.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`);
    } catch (error) {
      console.error('Download failed:', error);
      res.status(500).json({ error: 'Failed to download dataset.' });
    }
  });

  // =========================================================================
  // DATA CLEANING STUDIO
  // =========================================================================
  app.post('/api/datasets/:id/clean/preview', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const dataset = await assertDatasetOwnership(id, req.dbUser!.id, req.dbUser!.role === 'admin');
      if (!dataset || dataset === 'FORBIDDEN') {
        res.status(dataset === 'FORBIDDEN' ? 403 : 404).json({ error: 'Dataset inaccessible.' });
        return;
      }

      const action = req.body as CleaningAction;
      const parsed = loadDatasetFromStorage(dataset.storagePath);
      const beforeProfile = profileDataset(parsed.columns, parsed.rows);
      const cleaned = applyCleaningOperation(parsed.columns, parsed.rows, action);
      const afterProfile = profileDataset(cleaned.columns, cleaned.rows);

      res.json({
        summary: cleaned.summary,
        rowsAffected: cleaned.rowsAffected,
        before: {
          rowCount: beforeProfile.rowCount,
          columnCount: beforeProfile.columnCount,
          missingCellCount: beforeProfile.missingCellCount,
          duplicateCount: beforeProfile.duplicateCount,
          qualityScore: beforeProfile.qualityScore,
        },
        after: {
          rowCount: afterProfile.rowCount,
          columnCount: afterProfile.columnCount,
          missingCellCount: afterProfile.missingCellCount,
          duplicateCount: afterProfile.duplicateCount,
          qualityScore: afterProfile.qualityScore,
        },
        sampleColumns: cleaned.columns,
        sampleRows: cleaned.rows.slice(0, 10),
      });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Preview failed.',
      });
    }
  });

  app.post('/api/datasets/:id/clean', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const dataset = await assertDatasetOwnership(id, req.dbUser!.id, req.dbUser!.role === 'admin');
      if (!dataset || dataset === 'FORBIDDEN') {
        res.status(dataset === 'FORBIDDEN' ? 403 : 404).json({ error: 'Dataset inaccessible.' });
        return;
      }

      const action = req.body as CleaningAction;
      const parsed = loadDatasetFromStorage(dataset.storagePath);
      const cleaned = applyCleaningOperation(parsed.columns, parsed.rows, action);

      const nextVersion = dataset.activeVersionNumber + 1;
      const newStoragePath = `user_${dataset.userId}/ds_${id}_v${nextVersion}_${Date.now()}.csv`;
      const newBytes = saveRowsAsCsv(newStoragePath, cleaned.columns, cleaned.rows);

      await db.insert(datasetVersions).values({
        datasetId: id,
        versionNumber: nextVersion,
        storagePath: newStoragePath,
        rowCount: cleaned.rows.length,
        columnCount: cleaned.columns.length,
        notes: cleaned.summary,
      });

      await db.insert(dataCleaningOperations).values({
        datasetId: id,
        userId: req.dbUser!.id,
        versionNumber: nextVersion,
        operationType: action.operationType,
        parametersJson: action as unknown as Record<string, unknown>,
        rowsAffected: cleaned.rowsAffected,
      });

      await db
        .update(datasets)
        .set({
          storagePath: newStoragePath,
          activeVersionNumber: nextVersion,
          fileSizeBytes: newBytes,
        })
        .where(eq(datasets.id, id));

      const profile = await persistDatasetProfile(id, cleaned.columns, cleaned.rows, req.dbUser!.id);
      const [updated] = await db.select().from(datasets).where(eq(datasets.id, id)).limit(1);

      res.json({
        summary: cleaned.summary,
        rowsAffected: cleaned.rowsAffected,
        dataset: updated,
        profile,
      });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Cleaning operation failed.',
      });
    }
  });

  app.get('/api/datasets/:id/cleaning-history', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const dataset = await assertDatasetOwnership(id, req.dbUser!.id, req.dbUser!.role === 'admin');
      if (!dataset || dataset === 'FORBIDDEN') {
        res.status(dataset === 'FORBIDDEN' ? 403 : 404).json({ error: 'Dataset inaccessible.' });
        return;
      }

      const operations = await db
        .select()
        .from(dataCleaningOperations)
        .where(eq(dataCleaningOperations.datasetId, id))
        .orderBy(desc(dataCleaningOperations.createdAt));

      const versions = await db
        .select()
        .from(datasetVersions)
        .where(eq(datasetVersions.datasetId, id))
        .orderBy(desc(datasetVersions.versionNumber));

      res.json({ operations, versions });
    } catch (error) {
      console.error('Cleaning history failed:', error);
      res.status(500).json({ error: 'Failed to load cleaning history.' });
    }
  });

  app.post('/api/datasets/:id/restore', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const dataset = await assertDatasetOwnership(id, req.dbUser!.id, req.dbUser!.role === 'admin');
      if (!dataset || dataset === 'FORBIDDEN') {
        res.status(dataset === 'FORBIDDEN' ? 403 : 404).json({ error: 'Dataset inaccessible.' });
        return;
      }
      const versionNumber = Number(req.body.versionNumber || 1);
      const verRows = await db
        .select()
        .from(datasetVersions)
        .where(
          and(
            eq(datasetVersions.datasetId, id),
            eq(datasetVersions.versionNumber, versionNumber)
          )
        )
        .limit(1);

      if (verRows.length === 0) {
        res.status(404).json({ error: 'Requested dataset version was not found.' });
        return;
      }

      const targetVer = verRows[0];
      const parsed = loadDatasetFromStorage(targetVer.storagePath);

      await db
        .update(datasets)
        .set({
          storagePath: targetVer.storagePath,
          activeVersionNumber: targetVer.versionNumber,
        })
        .where(eq(datasets.id, id));

      const profile = await persistDatasetProfile(id, parsed.columns, parsed.rows, req.dbUser!.id);
      const [updated] = await db.select().from(datasets).where(eq(datasets.id, id)).limit(1);

      res.json({
        message: `Restored dataset to Version ${versionNumber}.`,
        dataset: updated,
        profile,
      });
    } catch (error) {
      console.error('Restore failed:', error);
      res.status(500).json({ error: 'Failed to restore dataset version.' });
    }
  });

  // =========================================================================
  // VISUALIZATION STUDIO
  // =========================================================================
  app.get('/api/visualizations', requireAuth, async (req: AuthRequest, res) => {
    try {
      const items = await db
        .select()
        .from(visualizations)
        .where(eq(visualizations.userId, req.dbUser!.id))
        .orderBy(desc(visualizations.createdAt));
      res.json({ visualizations: items });
    } catch (error) {
      console.error('Fetch visualizations failed:', error);
      res.status(500).json({ error: 'Failed to fetch visualizations.' });
    }
  });

  app.post('/api/visualizations/compute', requireAuth, async (req: AuthRequest, res) => {
    try {
      const {
        datasetId,
        chartType,
        xAxis,
        yAxis,
        zAxis,
        groupBy,
        aggregation = 'avg',
        filterCol,
        filterVal,
      } = req.body as {
        datasetId: number;
        chartType: string;
        xAxis?: string;
        yAxis?: string;
        zAxis?: string;
        groupBy?: string;
        aggregation?: 'sum' | 'avg' | 'count' | 'min' | 'max';
        filterCol?: string;
        filterVal?: string;
      };

      const dataset = await assertDatasetOwnership(
        Number(datasetId),
        req.dbUser!.id,
        req.dbUser!.role === 'admin'
      );
      if (!dataset || dataset === 'FORBIDDEN') {
        res.status(dataset === 'FORBIDDEN' ? 403 : 404).json({ error: 'Dataset inaccessible.' });
        return;
      }

      const parsed = loadDatasetFromStorage(dataset.storagePath);
      const profile = profileDataset(parsed.columns, parsed.rows);
      let rows = parsed.rows;

      if (filterCol && filterVal && parsed.columns.includes(filterCol)) {
        rows = rows.filter(
          (r) => String(r[filterCol] ?? '').toLowerCase() === filterVal.toLowerCase()
        );
      }

      if (chartType === 'correlation' || chartType === 'heatmap') {
        res.json({
          chartType,
          correlationMatrix: profile.correlations,
          rowCount: rows.length,
        });
        return;
      }

      if (chartType === 'histogram') {
        const numCol =
          xAxis ||
          profile.columns.find((c) => c.dataType === 'numeric')?.name ||
          parsed.columns[0];
        const colProf = profile.columns.find((c) => c.name === numCol);
        res.json({
          chartType: 'histogram',
          labels: colProf?.stats.histogram?.map((h) => h.bin) || [],
          values: colProf?.stats.histogram?.map((h) => h.count) || [],
          xAxis: numCol,
          yAxis: 'Frequency',
        });
        return;
      }

      if (chartType === 'scatter' || chartType === 'scatter3d') {
        const numericCols = profile.columns.filter((c) => c.dataType === 'numeric').map((c) => c.name);
        const xCol = xAxis || numericCols[0];
        const yCol = yAxis || numericCols[1] || numericCols[0];
        const zCol = zAxis || numericCols[2] || numericCols[0];

        const points = rows
          .filter((r) => typeof r[xCol] === 'number' && typeof r[yCol] === 'number')
          .slice(0, 300)
          .map((r) => ({
            x: r[xCol] as number,
            y: r[yCol] as number,
            z: typeof r[zCol] === 'number' ? (r[zCol] as number) : 0,
            group: groupBy ? String(r[groupBy] ?? 'All') : 'All',
          }));

        res.json({
          chartType,
          xAxis: xCol,
          yAxis: yCol,
          zAxis: zCol,
          points,
        });
        return;
      }

      if (chartType === 'boxplot') {
        const groupCol =
          xAxis || profile.columns.find((c) => c.dataType === 'categorical')?.name || parsed.columns[0];
        const valCol =
          yAxis || profile.columns.find((c) => c.dataType === 'numeric')?.name || parsed.columns[1];

        const groups = new Map<string, number[]>();
        for (const r of rows) {
          const k = String(r[groupCol] ?? 'Missing');
          const v = r[valCol];
          if (typeof v === 'number') {
            if (!groups.has(k)) groups.set(k, []);
            groups.get(k)!.push(v);
          }
        }
        const boxCategories: string[] = [];
        const boxData: [number, number, number, number, number][] = [];
        for (const [cat, vals] of Array.from(groups.entries()).slice(0, 12)) {
          if (vals.length === 0) continue;
          const s = [...vals].sort((a, b) => a - b);
          const q = (p: number) => s[Math.min(s.length - 1, Math.floor((s.length - 1) * p))];
          boxCategories.push(cat);
          boxData.push([s[0], q(0.25), q(0.5), q(0.75), s[s.length - 1]]);
        }
        res.json({
          chartType: 'boxplot',
          categories: boxCategories,
          boxData,
          xAxis: groupCol,
          yAxis: valCol,
        });
        return;
      }

      // Bar, Line, Area, Pie, Donut
      const xCol =
        xAxis || profile.columns.find((c) => c.dataType === 'categorical')?.name || parsed.columns[0];
      const yCol =
        yAxis || profile.columns.find((c) => c.dataType === 'numeric')?.name;

      const grouped = new Map<string, number[]>();
      for (const r of rows) {
        const key = String(r[xCol] ?? 'Missing');
        if (!grouped.has(key)) grouped.set(key, []);
        if (yCol && typeof r[yCol] === 'number') {
          grouped.get(key)!.push(r[yCol] as number);
        } else {
          grouped.get(key)!.push(1);
        }
      }

      const entries = Array.from(grouped.entries()).map(([label, vals]) => {
        let value = vals.length;
        if (aggregation !== 'count' && yCol && vals.length > 0) {
          if (aggregation === 'sum') value = vals.reduce((a, b) => a + b, 0);
          else if (aggregation === 'avg') value = vals.reduce((a, b) => a + b, 0) / vals.length;
          else if (aggregation === 'min') value = Math.min(...vals);
          else if (aggregation === 'max') value = Math.max(...vals);
        }
        return { label, value: Number(value.toFixed(2)) };
      });

      if (profile.columns.find((c) => c.name === xCol)?.dataType === 'datetime') {
        entries.sort((a, b) => a.label.localeCompare(b.label));
      } else {
        entries.sort((a, b) => b.value - a.value);
      }

      const sliced = entries.slice(0, 15);
      res.json({
        chartType,
        xAxis: xCol,
        yAxis: yCol || 'Count',
        labels: sliced.map((e) => e.label),
        values: sliced.map((e) => e.value),
      });
    } catch (error) {
      console.error('Compute chart failed:', error);
      res.status(400).json({ error: 'Failed to compute visualization data.' });
    }
  });

  app.post('/api/visualizations', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { datasetId, title, chartType, configJson } = req.body as {
        datasetId: number;
        title: string;
        chartType: string;
        configJson: Record<string, unknown>;
      };
      const dataset = await assertDatasetOwnership(
        Number(datasetId),
        req.dbUser!.id,
        req.dbUser!.role === 'admin'
      );
      if (!dataset || dataset === 'FORBIDDEN') {
        res.status(dataset === 'FORBIDDEN' ? 403 : 404).json({ error: 'Dataset inaccessible.' });
        return;
      }

      const [created] = await db
        .insert(visualizations)
        .values({
          datasetId: Number(datasetId),
          userId: req.dbUser!.id,
          title: title.trim() || 'Untitled Chart',
          chartType,
          configJson: configJson || {},
        })
        .returning();

      res.status(201).json({ visualization: created });
    } catch (error) {
      console.error('Save visualization failed:', error);
      res.status(500).json({ error: 'Failed to save visualization.' });
    }
  });

  app.delete('/api/visualizations/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db
        .delete(visualizations)
        .where(and(eq(visualizations.id, id), eq(visualizations.userId, req.dbUser!.id)));
      res.json({ ok: true });
    } catch (error) {
      console.error('Delete viz failed:', error);
      res.status(500).json({ error: 'Failed to delete visualization.' });
    }
  });

  // =========================================================================
  // AI INSIGHT ENGINE & CONVERSATIONAL ASSISTANT
  // =========================================================================
  app.get('/api/ai/insights', requireAuth, async (req: AuthRequest, res) => {
    try {
      const datasetId = req.query.datasetId ? Number(req.query.datasetId) : null;
      const items = datasetId
        ? await db
            .select()
            .from(aiInsights)
            .where(and(eq(aiInsights.userId, req.dbUser!.id), eq(aiInsights.datasetId, datasetId)))
            .orderBy(desc(aiInsights.createdAt))
        : await db
            .select()
            .from(aiInsights)
            .where(eq(aiInsights.userId, req.dbUser!.id))
            .orderBy(desc(aiInsights.createdAt));

      res.json({ insights: items });
    } catch (error) {
      console.error('Fetch insights failed:', error);
      res.status(500).json({ error: 'Failed to load AI insights.' });
    }
  });

  app.post('/api/ai/insights', requireAuth, async (req: AuthRequest, res) => {
    try {
      const datasetId = Number(req.body.datasetId);
      const dataset = await assertDatasetOwnership(
        datasetId,
        req.dbUser!.id,
        req.dbUser!.role === 'admin'
      );
      if (!dataset || dataset === 'FORBIDDEN') {
        res.status(dataset === 'FORBIDDEN' ? 403 : 404).json({ error: 'Dataset inaccessible.' });
        return;
      }

      const parsed = loadDatasetFromStorage(dataset.storagePath);
      const profile = profileDataset(parsed.columns, parsed.rows);
      const result = await generateDatasetInsights(dataset.name, profile);

      await db
        .delete(aiInsights)
        .where(and(eq(aiInsights.datasetId, datasetId), eq(aiInsights.userId, req.dbUser!.id)));

      const inserted =
        result.insights.length > 0
          ? await db
              .insert(aiInsights)
              .values(
                result.insights.map((ins) => ({
                  datasetId,
                  userId: req.dbUser!.id,
                  title: ins.title,
                  category: ins.category,
                  explanation: ins.explanation,
                  evidenceText: ins.evidenceText,
                  relevantColumns: ins.relevantColumns,
                  significance: ins.significance,
                  nextAction: ins.nextAction,
                  isGrounded: true,
                }))
              )
              .returning()
          : [];

      res.json({
        insights: inserted,
        usedLlm: result.usedLlm,
        providerNote: result.providerNote,
      });
    } catch (error) {
      console.error('Generate insights failed:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? `Insight generation error: ${error.message}`
            : 'Failed to generate AI insights.',
      });
    }
  });

  app.get('/api/ai/conversations', requireAuth, async (req: AuthRequest, res) => {
    try {
      const datasetId = req.query.datasetId ? Number(req.query.datasetId) : null;
      const convs = datasetId
        ? await db
            .select()
            .from(aiConversations)
            .where(
              and(
                eq(aiConversations.userId, req.dbUser!.id),
                eq(aiConversations.datasetId, datasetId)
              )
            )
            .orderBy(desc(aiConversations.createdAt))
        : await db
            .select()
            .from(aiConversations)
            .where(eq(aiConversations.userId, req.dbUser!.id))
            .orderBy(desc(aiConversations.createdAt));

      const withMessages = await Promise.all(
        convs.map(async (c) => {
          const msgs = await db
            .select()
            .from(aiMessages)
            .where(eq(aiMessages.conversationId, c.id))
            .orderBy(aiMessages.createdAt);
          return { ...c, messages: msgs };
        })
      );

      res.json({ conversations: withMessages });
    } catch (error) {
      console.error('Load conversations failed:', error);
      res.status(500).json({ error: 'Failed to load AI conversations.' });
    }
  });

  app.post('/api/ai/chat', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { datasetId, conversationId, question } = req.body as {
        datasetId: number;
        conversationId?: number;
        question: string;
      };
      if (!question || !question.trim()) {
        res.status(400).json({ error: 'Please enter a question about your dataset.' });
        return;
      }

      const dataset = await assertDatasetOwnership(
        Number(datasetId),
        req.dbUser!.id,
        req.dbUser!.role === 'admin'
      );
      if (!dataset || dataset === 'FORBIDDEN') {
        res.status(dataset === 'FORBIDDEN' ? 403 : 404).json({ error: 'Dataset inaccessible.' });
        return;
      }

      let convId = conversationId ? Number(conversationId) : null;
      if (!convId) {
        const [conv] = await db
          .insert(aiConversations)
          .values({
            datasetId: dataset.id,
            userId: req.dbUser!.id,
            title: question.trim().slice(0, 60),
          })
          .returning();
        convId = conv.id;
      }

      await db.insert(aiMessages).values({
        conversationId: convId,
        role: 'user',
        content: question.trim(),
      });

      const parsed = loadDatasetFromStorage(dataset.storagePath);
      const profile = profileDataset(parsed.columns, parsed.rows);
      const planned = await planAnalyticalQuery(question.trim(), profile);
      const computed = executeAnalyticalQuery(parsed.columns, parsed.rows, profile, planned.spec);
      const explained = await explainComputedQueryResult(
        question.trim(),
        dataset.name,
        computed.summaryData
      );

      const [assistantMsg] = await db
        .insert(aiMessages)
        .values({
          conversationId: convId,
          role: 'assistant',
          content: explained.answer,
          computedResultJson: computed.summaryData,
          chartSpecJson: computed.chartSpec as unknown as Record<string, unknown> | null,
        })
        .returning();

      res.json({
        conversationId: convId,
        message: assistantMsg,
        usedLlm: explained.usedLlm,
      });
    } catch (error) {
      console.error('AI chat failed:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? `Assistant error: ${error.message}`
            : 'Failed to answer question.',
      });
    }
  });

  // =========================================================================
  // MACHINE LEARNING WORKSPACE
  // =========================================================================
  app.get('/api/ml/experiments', requireAuth, async (req: AuthRequest, res) => {
    try {
      const items = await db
        .select()
        .from(mlExperiments)
        .where(eq(mlExperiments.userId, req.dbUser!.id))
        .orderBy(desc(mlExperiments.createdAt));
      res.json({ experiments: items });
    } catch (error) {
      console.error('List experiments failed:', error);
      res.status(500).json({ error: 'Failed to load ML experiments.' });
    }
  });

  app.post('/api/ml/train', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { datasetId, modelType, targetColumn, featureColumns, clusters } = req.body as {
        datasetId: number;
        modelType: MlModelType;
        targetColumn?: string;
        featureColumns: string[];
        clusters?: number;
      };

      const dataset = await assertDatasetOwnership(
        Number(datasetId),
        req.dbUser!.id,
        req.dbUser!.role === 'admin'
      );
      if (!dataset || dataset === 'FORBIDDEN') {
        res.status(dataset === 'FORBIDDEN' ? 403 : 404).json({ error: 'Dataset inaccessible.' });
        return;
      }

      const parsed = loadDatasetFromStorage(dataset.storagePath);
      const profile = profileDataset(parsed.columns, parsed.rows);

      const result = trainMlModel(parsed.rows, profile, {
        modelType,
        targetColumn,
        featureColumns,
        clusters,
      });

      const [saved] = await db
        .insert(mlExperiments)
        .values({
          datasetId: dataset.id,
          userId: req.dbUser!.id,
          modelType: result.modelType,
          targetColumn: result.targetColumn,
          featureColumns: result.featureColumns,
          metricsJson: result.metrics,
          predictionsJson: result.predictions,
          limitations: result.limitations,
        })
        .returning();

      res.status(201).json({ experiment: saved });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Model training failed.',
      });
    }
  });

  // =========================================================================
  // DASHBOARD BUILDER
  // =========================================================================
  app.get('/api/dashboards', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userBoards = await db
        .select()
        .from(dashboards)
        .where(eq(dashboards.userId, req.dbUser!.id))
        .orderBy(desc(dashboards.updatedAt));

      const hydrated = await Promise.all(
        userBoards.map(async (b) => {
          const widgets = await db
            .select()
            .from(dashboardWidgets)
            .where(eq(dashboardWidgets.dashboardId, b.id))
            .orderBy(dashboardWidgets.positionOrder);
          return { ...b, widgets };
        })
      );

      res.json({ dashboards: hydrated });
    } catch (error) {
      console.error('List dashboards failed:', error);
      res.status(500).json({ error: 'Failed to load dashboards.' });
    }
  });

  app.post('/api/dashboards', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { name, description } = req.body as { name: string; description?: string };
      if (!name || !name.trim()) {
        res.status(400).json({ error: 'Dashboard name is required.' });
        return;
      }
      const [created] = await db
        .insert(dashboards)
        .values({
          userId: req.dbUser!.id,
          name: name.trim(),
          description: description?.trim() || '',
        })
        .returning();

      res.status(201).json({ dashboard: { ...created, widgets: [] } });
    } catch (error) {
      console.error('Create dashboard failed:', error);
      res.status(500).json({ error: 'Failed to create dashboard.' });
    }
  });

  app.put('/api/dashboards/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { name, description } = req.body as { name?: string; description?: string };
      const [updated] = await db
        .update(dashboards)
        .set({
          name: name?.trim() || 'Untitled Dashboard',
          description: description?.trim() ?? '',
          updatedAt: new Date(),
        })
        .where(and(eq(dashboards.id, id), eq(dashboards.userId, req.dbUser!.id)))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Dashboard not found.' });
        return;
      }
      const widgets = await db
        .select()
        .from(dashboardWidgets)
        .where(eq(dashboardWidgets.dashboardId, id))
        .orderBy(dashboardWidgets.positionOrder);

      res.json({ dashboard: { ...updated, widgets } });
    } catch (error) {
      console.error('Update dashboard failed:', error);
      res.status(500).json({ error: 'Failed to update dashboard.' });
    }
  });

  app.post('/api/dashboards/:id/duplicate', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const existing = await db
        .select()
        .from(dashboards)
        .where(and(eq(dashboards.id, id), eq(dashboards.userId, req.dbUser!.id)))
        .limit(1);

      if (existing.length === 0) {
        res.status(404).json({ error: 'Dashboard not found.' });
        return;
      }

      const [copy] = await db
        .insert(dashboards)
        .values({
          userId: req.dbUser!.id,
          name: `${existing[0].name} (Copy)`,
          description: existing[0].description,
          layoutJson: existing[0].layoutJson,
        })
        .returning();

      const oldWidgets = await db
        .select()
        .from(dashboardWidgets)
        .where(eq(dashboardWidgets.dashboardId, id));

      const copiedWidgets =
        oldWidgets.length > 0
          ? await db
              .insert(dashboardWidgets)
              .values(
                oldWidgets.map((w) => ({
                  dashboardId: copy.id,
                  widgetType: w.widgetType,
                  visualizationId: w.visualizationId,
                  datasetId: w.datasetId,
                  title: w.title,
                  colSpan: w.colSpan,
                  rowHeight: w.rowHeight,
                  positionOrder: w.positionOrder,
                  configJson: w.configJson,
                }))
              )
              .returning()
          : [];

      res.status(201).json({ dashboard: { ...copy, widgets: copiedWidgets } });
    } catch (error) {
      console.error('Duplicate dashboard failed:', error);
      res.status(500).json({ error: 'Failed to duplicate dashboard.' });
    }
  });

  app.delete('/api/dashboards/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db
        .delete(dashboards)
        .where(and(eq(dashboards.id, id), eq(dashboards.userId, req.dbUser!.id)));
      res.json({ ok: true });
    } catch (error) {
      console.error('Delete dashboard failed:', error);
      res.status(500).json({ error: 'Failed to delete dashboard.' });
    }
  });

  app.post('/api/dashboards/:id/widgets', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dashboardId = Number(req.params.id);
      const board = await db
        .select()
        .from(dashboards)
        .where(and(eq(dashboards.id, dashboardId), eq(dashboards.userId, req.dbUser!.id)))
        .limit(1);

      if (board.length === 0) {
        res.status(404).json({ error: 'Dashboard not found.' });
        return;
      }

      const { widgetType, visualizationId, datasetId, title, colSpan, rowHeight, configJson } =
        req.body as {
          widgetType: string;
          visualizationId?: number;
          datasetId?: number;
          title: string;
          colSpan?: number;
          rowHeight?: number;
          configJson?: Record<string, unknown>;
        };

      const existingWidgets = await db
        .select()
        .from(dashboardWidgets)
        .where(eq(dashboardWidgets.dashboardId, dashboardId));

      const [widget] = await db
        .insert(dashboardWidgets)
        .values({
          dashboardId,
          widgetType,
          visualizationId: visualizationId || null,
          datasetId: datasetId || null,
          title: title || 'Widget',
          colSpan: colSpan || 6,
          rowHeight: rowHeight || 320,
          positionOrder: existingWidgets.length,
          configJson: configJson || {},
        })
        .returning();

      res.status(201).json({ widget });
    } catch (error) {
      console.error('Add widget failed:', error);
      res.status(500).json({ error: 'Failed to add widget.' });
    }
  });

  app.put('/api/dashboards/:id/widgets/:widgetId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dashboardId = Number(req.params.id);
      const widgetId = Number(req.params.widgetId);
      const board = await db
        .select()
        .from(dashboards)
        .where(and(eq(dashboards.id, dashboardId), eq(dashboards.userId, req.dbUser!.id)))
        .limit(1);

      if (board.length === 0) {
        res.status(404).json({ error: 'Dashboard not found.' });
        return;
      }

      const { colSpan, rowHeight, positionOrder, title } = req.body as {
        colSpan?: number;
        rowHeight?: number;
        positionOrder?: number;
        title?: string;
      };

      const [updated] = await db
        .update(dashboardWidgets)
        .set({
          ...(colSpan !== undefined ? { colSpan } : {}),
          ...(rowHeight !== undefined ? { rowHeight } : {}),
          ...(positionOrder !== undefined ? { positionOrder } : {}),
          ...(title !== undefined ? { title } : {}),
        })
        .where(and(eq(dashboardWidgets.id, widgetId), eq(dashboardWidgets.dashboardId, dashboardId)))
        .returning();

      res.json({ widget: updated });
    } catch (error) {
      console.error('Update widget failed:', error);
      res.status(500).json({ error: 'Failed to update widget.' });
    }
  });

  app.delete('/api/dashboards/:id/widgets/:widgetId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dashboardId = Number(req.params.id);
      const widgetId = Number(req.params.widgetId);
      const board = await db
        .select()
        .from(dashboards)
        .where(and(eq(dashboards.id, dashboardId), eq(dashboards.userId, req.dbUser!.id)))
        .limit(1);

      if (board.length === 0) {
        res.status(404).json({ error: 'Dashboard not found.' });
        return;
      }

      await db
        .delete(dashboardWidgets)
        .where(and(eq(dashboardWidgets.id, widgetId), eq(dashboardWidgets.dashboardId, dashboardId)));

      res.json({ ok: true });
    } catch (error) {
      console.error('Delete widget failed:', error);
      res.status(500).json({ error: 'Failed to remove widget.' });
    }
  });

  // =========================================================================
  // REPORT GENERATION
  // =========================================================================
  app.get('/api/reports', requireAuth, async (req: AuthRequest, res) => {
    try {
      const items = await db
        .select()
        .from(generatedReports)
        .where(eq(generatedReports.userId, req.dbUser!.id))
        .orderBy(desc(generatedReports.createdAt));
      res.json({ reports: items });
    } catch (error) {
      console.error('List reports failed:', error);
      res.status(500).json({ error: 'Failed to load reports.' });
    }
  });

  app.post('/api/reports/generate', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { datasetId, title, format = 'pdf' } = req.body as {
        datasetId: number;
        title?: string;
        format?: 'pdf' | 'csv';
      };

      const dataset = await assertDatasetOwnership(
        Number(datasetId),
        req.dbUser!.id,
        req.dbUser!.role === 'admin'
      );
      if (!dataset || dataset === 'FORBIDDEN') {
        res.status(dataset === 'FORBIDDEN' ? 403 : 404).json({ error: 'Dataset inaccessible.' });
        return;
      }

      const parsed = loadDatasetFromStorage(dataset.storagePath);
      const profile = profileDataset(parsed.columns, parsed.rows);
      const insights = await db
        .select()
        .from(aiInsights)
        .where(eq(aiInsights.datasetId, dataset.id))
        .orderBy(desc(aiInsights.createdAt));
      const experiments = await db
        .select()
        .from(mlExperiments)
        .where(eq(mlExperiments.datasetId, dataset.id))
        .orderBy(desc(mlExperiments.createdAt));

      const summaryJson = {
        datasetName: dataset.name,
        category: dataset.category,
        generatedAt: new Date().toISOString(),
        overview: {
          rows: profile.rowCount,
          columns: profile.columnCount,
          missingCells: profile.missingCellCount,
          duplicates: profile.duplicateCount,
          qualityScore: profile.qualityScore,
        },
        columns: profile.columns.map((c) => ({
          name: c.name,
          dataType: c.dataType,
          missingCount: c.missingCount,
          uniqueCount: c.uniqueCount,
          mean: c.stats.mean ?? null,
          median: c.stats.median ?? null,
          stdDev: c.stats.stdDev ?? null,
          min: c.stats.min ?? null,
          max: c.stats.max ?? null,
          outlierCount: c.stats.outlierCount ?? 0,
        })),
        strongCorrelations: profile.correlations.strongPairs,
        insights: insights.map((i) => ({
          title: i.title,
          category: i.category,
          explanation: i.explanation,
          evidenceText: i.evidenceText,
          nextAction: i.nextAction,
        })),
        mlExperiments: experiments.slice(0, 3).map((e) => ({
          modelType: e.modelType,
          targetColumn: e.targetColumn,
          metrics: e.metricsJson,
          limitations: e.limitations,
        })),
      };

      const [saved] = await db
        .insert(generatedReports)
        .values({
          datasetId: dataset.id,
          userId: req.dbUser!.id,
          title: title?.trim() || `${dataset.name} — Analytical Report`,
          format,
          summaryJson,
        })
        .returning();

      res.status(201).json({ report: saved });
    } catch (error) {
      console.error('Generate report failed:', error);
      res.status(500).json({ error: 'Failed to generate analytical report.' });
    }
  });

  // =========================================================================
  // ADMIN PANEL
  // =========================================================================
  app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const [uCount] = await db.select({ count: sql<number>`count(*)::int` }).from(users);
      const [dCount] = await db.select({ count: sql<number>`count(*)::int` }).from(datasets);
      const [aCount] = await db.select({ count: sql<number>`count(*)::int` }).from(analyses);
      const [mCount] = await db.select({ count: sql<number>`count(*)::int` }).from(mlExperiments);
      const [rCount] = await db.select({ count: sql<number>`count(*)::int` }).from(generatedReports);

      const allUsers = await db
        .select({
          id: users.id,
          email: users.email,
          name: users.name,
          role: users.role,
          isActive: users.isActive,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(desc(users.createdAt));

      const allDatasets = await db.select().from(datasets).orderBy(desc(datasets.createdAt));
      const settingsRows = await db.select().from(appSettings);

      res.json({
        stats: {
          totalUsers: uCount?.count || 0,
          totalDatasets: dCount?.count || 0,
          totalAnalyses: aCount?.count || 0,
          totalExperiments: mCount?.count || 0,
          totalReports: rCount?.count || 0,
        },
        users: allUsers.map((u) => ({
          ...u,
          datasetCount: allDatasets.filter((d) => d.userId === u.id).length,
        })),
        recentDatasets: allDatasets.slice(0, 12),
        settings: settingsRows,
      });
    } catch (error) {
      console.error('Admin overview failed:', error);
      res.status(500).json({ error: 'Failed to load admin overview.' });
    }
  });

  app.patch('/api/admin/users/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const targetId = Number(req.params.id);
      const { role, isActive } = req.body as { role?: 'user' | 'admin'; isActive?: boolean };
      if (targetId === req.dbUser!.id && isActive === false) {
        res.status(400).json({ error: 'You cannot deactivate your own admin account.' });
        return;
      }

      const [updated] = await db
        .update(users)
        .set({
          ...(role ? { role } : {}),
          ...(isActive !== undefined ? { isActive } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, targetId))
        .returning({
          id: users.id,
          email: users.email,
          name: users.name,
          role: users.role,
          isActive: users.isActive,
          createdAt: users.createdAt,
        });

      res.json({ user: updated });
    } catch (error) {
      console.error('Update user failed:', error);
      res.status(500).json({ error: 'Failed to update user.' });
    }
  });

  app.put('/api/admin/settings', requireAuth, requireAdmin, async (req, res) => {
    try {
      const { maxUploadMb, allowSelfRegistration, defaultAiInsightsCount } = req.body as {
        maxUploadMb?: number;
        allowSelfRegistration?: boolean;
        defaultAiInsightsCount?: number;
      };
      const value = {
        maxUploadMb: maxUploadMb ?? 15,
        allowSelfRegistration: allowSelfRegistration ?? true,
        defaultAiInsightsCount: defaultAiInsightsCount ?? 5,
      };
      const [saved] = await db
        .insert(appSettings)
        .values({ key: 'platform_config', valueJson: value })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: { valueJson: value, updatedAt: new Date() },
        })
        .returning();

      res.json({ setting: saved });
    } catch (error) {
      console.error('Save settings failed:', error);
      res.status(500).json({ error: 'Failed to save configuration.' });
    }
  });

  // =========================================================================
  // ANGULAR STATIC SPA SERVING (skipped when API_ONLY=true for ng serve dev)
  // =========================================================================
  if (process.env.API_ONLY !== 'true') {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: `API route not found: ${req.method} ${req.path}` });
        return;
      }
      if (!fs.existsSync(indexHtmlPath)) {
        res
          .status(503)
          .type('text/plain')
          .send('Angular build not found in dist/. Run "npm run build" or use "npm run start:frontend".');
        return;
      }
      res.sendFile(indexHtmlPath);
    });
  } else {
    app.use('/api/*', (_req, res) => {
      res.status(404).json({ error: 'API route not found.' });
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`InsightFlow server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start InsightFlow server:', err);
  process.exit(1);
});
