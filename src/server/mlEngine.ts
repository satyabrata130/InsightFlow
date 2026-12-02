import type { DataRow, DatasetProfile } from './analyticsEngine.ts';

export type MlModelType =
  | 'linear_regression'
  | 'logistic_regression'
  | 'decision_tree'
  | 'random_forest'
  | 'kmeans'
  | 'anomaly_detection';

export interface MlTrainingRequest {
  modelType: MlModelType;
  targetColumn?: string;
  featureColumns: string[];
  clusters?: number;
}

export interface MlTrainingResult {
  modelType: MlModelType;
  targetColumn: string | null;
  featureColumns: string[];
  metrics: Record<string, unknown>;
  predictions: Record<string, unknown>;
  limitations: string;
}

function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = A.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let i = 0; i < n; i++) {
    let maxRow = i;
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(M[k][i]) > Math.abs(M[maxRow][i])) maxRow = k;
    }
    [M[i], M[maxRow]] = [M[maxRow], M[i]];

    const pivot = Math.abs(M[i][i]) < 1e-10 ? 1e-10 : M[i][i];
    for (let k = i + 1; k < n; k++) {
      const factor = M[k][i] / pivot;
      for (let j = i; j <= n; j++) {
        M[k][j] -= factor * M[i][j];
      }
    }
  }

  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j++) {
      sum -= M[i][j] * x[j];
    }
    const diag = Math.abs(M[i][i]) < 1e-10 ? 1e-10 : M[i][i];
    x[i] = sum / diag;
  }
  return x;
}

function extractNumericMatrix(
  rows: DataRow[],
  featureCols: string[],
  targetCol?: string
): { X: number[][]; yRaw: (string | number)[]; validIndices: number[] } {
  const X: number[][] = [];
  const yRaw: (string | number)[] = [];
  const validIndices: number[] = [];

  rows.forEach((r, idx) => {
    const vec: number[] = [];
    let ok = true;
    for (const f of featureCols) {
      const v = r[f];
      if (v === null || v === undefined || typeof v !== 'number' || Number.isNaN(v)) {
        ok = false;
        break;
      }
      vec.push(v);
    }
    if (!ok) return;

    if (targetCol) {
      const tv = r[targetCol];
      if (tv === null || tv === undefined || String(tv).trim() === '') return;
      yRaw.push(typeof tv === 'number' ? tv : String(tv));
    }
    X.push(vec);
    validIndices.push(idx);
  });

  return { X, yRaw, validIndices };
}

function standardize(X: number[][]): { XScaled: number[][]; means: number[]; stds: number[] } {
  const d = X[0].length;
  const n = X.length;
  const means = new Array(d).fill(0);
  const stds = new Array(d).fill(1);

  for (let j = 0; j < d; j++) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += X[i][j];
    means[j] = sum / n;
    let varSum = 0;
    for (let i = 0; i < n; i++) varSum += (X[i][j] - means[j]) ** 2;
    stds[j] = Math.sqrt(varSum / n) || 1;
  }

  const XScaled = X.map((row) => row.map((v, j) => (v - means[j]) / stds[j]));
  return { XScaled, means, stds };
}

interface TreeNode {
  featureIndex?: number;
  threshold?: number;
  left?: TreeNode;
  right?: TreeNode;
  predictedClass?: string;
}

function giniImpurity(labels: string[]): number {
  if (labels.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const l of labels) counts.set(l, (counts.get(l) || 0) + 1);
  let sumSq = 0;
  for (const c of counts.values()) {
    const p = c / labels.length;
    sumSq += p * p;
  }
  return 1 - sumSq;
}

function majorityClass(labels: string[]): string {
  const counts = new Map<string, number>();
  for (const l of labels) counts.set(l, (counts.get(l) || 0) + 1);
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
}

function buildDecisionTree(
  X: number[][],
  y: string[],
  depth: number,
  maxDepth: number,
  featureSubset?: number[],
  importanceAccum?: number[]
): TreeNode {
  const unique = new Set(y);
  if (unique.size <= 1 || depth >= maxDepth || X.length < 6) {
    return { predictedClass: majorityClass(y) };
  }

  const d = X[0].length;
  const candidateFeatures = featureSubset || Array.from({ length: d }, (_, i) => i);
  const baseGini = giniImpurity(y);
  let bestGain = 0;
  let bestFeature = -1;
  let bestThreshold = 0;
  let bestLeftIdx: number[] = [];
  let bestRightIdx: number[] = [];

  for (const fIdx of candidateFeatures) {
    const vals = Array.from(new Set(X.map((r) => r[fIdx]))).sort((a, b) => a - b);
    if (vals.length <= 1) continue;
    const step = Math.max(1, Math.floor(vals.length / 12));
    for (let i = 0; i < vals.length - 1; i += step) {
      const threshold = (vals[i] + vals[i + 1]) / 2;
      const leftIdx: number[] = [];
      const rightIdx: number[] = [];
      for (let r = 0; r < X.length; r++) {
        if (X[r][fIdx] <= threshold) leftIdx.push(r);
        else rightIdx.push(r);
      }
      if (leftIdx.length < 2 || rightIdx.length < 2) continue;
      const leftLabels = leftIdx.map((idx) => y[idx]);
      const rightLabels = rightIdx.map((idx) => y[idx]);
      const weightedGini =
        (leftIdx.length / X.length) * giniImpurity(leftLabels) +
        (rightIdx.length / X.length) * giniImpurity(rightLabels);
      const gain = baseGini - weightedGini;
      if (gain > bestGain) {
        bestGain = gain;
        bestFeature = fIdx;
        bestThreshold = threshold;
        bestLeftIdx = leftIdx;
        bestRightIdx = rightIdx;
      }
    }
  }

  if (bestFeature === -1 || bestGain <= 0.001) {
    return { predictedClass: majorityClass(y) };
  }

  if (importanceAccum) {
    importanceAccum[bestFeature] += bestGain * X.length;
  }

  return {
    featureIndex: bestFeature,
    threshold: bestThreshold,
    left: buildDecisionTree(
      bestLeftIdx.map((i) => X[i]),
      bestLeftIdx.map((i) => y[i]),
      depth + 1,
      maxDepth,
      featureSubset,
      importanceAccum
    ),
    right: buildDecisionTree(
      bestRightIdx.map((i) => X[i]),
      bestRightIdx.map((i) => y[i]),
      depth + 1,
      maxDepth,
      featureSubset,
      importanceAccum
    ),
  };
}

function predictTree(node: TreeNode, x: number[]): string {
  if (node.predictedClass !== undefined) return node.predictedClass;
  if (node.featureIndex === undefined || node.threshold === undefined) return '';
  if (x[node.featureIndex] <= node.threshold) {
    return node.left ? predictTree(node.left, x) : '';
  }
  return node.right ? predictTree(node.right, x) : '';
}

function computeClassificationMetrics(yTrue: string[], yPred: string[]) {
  const classes = Array.from(new Set([...yTrue, ...yPred]));
  let correct = 0;
  for (let i = 0; i < yTrue.length; i++) {
    if (yTrue[i] === yPred[i]) correct++;
  }
  const accuracy = yTrue.length ? correct / yTrue.length : 0;

  // Macro-averaged precision, recall, F1
  let precSum = 0;
  let recSum = 0;
  let f1Sum = 0;

  for (const cls of classes) {
    let tp = 0;
    let fp = 0;
    let fn = 0;
    for (let i = 0; i < yTrue.length; i++) {
      if (yPred[i] === cls && yTrue[i] === cls) tp++;
      else if (yPred[i] === cls && yTrue[i] !== cls) fp++;
      else if (yPred[i] !== cls && yTrue[i] === cls) fn++;
    }
    const p = tp + fp > 0 ? tp / (tp + fp) : 0;
    const r = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = p + r > 0 ? (2 * p * r) / (p + r) : 0;
    precSum += p;
    recSum += r;
    f1Sum += f1;
  }

  const cLen = Math.max(1, classes.length);
  const confusionMatrix = classes.map((actual) =>
    classes.map((pred) =>
      yTrue.reduce((acc, yt, idx) => (yt === actual && yPred[idx] === pred ? acc + 1 : acc), 0)
    )
  );

  return {
    accuracy: Number((accuracy * 100).toFixed(2)),
    precision: Number(((precSum / cLen) * 100).toFixed(2)),
    recall: Number(((recSum / cLen) * 100).toFixed(2)),
    f1Score: Number(((f1Sum / cLen) * 100).toFixed(2)),
    classes,
    confusionMatrix,
  };
}

export function trainMlModel(
  rows: DataRow[],
  profile: DatasetProfile,
  req: MlTrainingRequest
): MlTrainingResult {
  const numericCols = profile.columns.filter((c) => c.dataType === 'numeric').map((c) => c.name);
  const features = req.featureColumns.filter((f) => numericCols.includes(f) && f !== req.targetColumn);

  if (features.length === 0) {
    throw new Error('Select at least one numeric feature column to train this model.');
  }

  if (
    (req.modelType === 'linear_regression' ||
      req.modelType === 'logistic_regression' ||
      req.modelType === 'decision_tree' ||
      req.modelType === 'random_forest') &&
    !req.targetColumn
  ) {
    throw new Error('Select a target column for supervised learning.');
  }

  const { X, yRaw, validIndices } = extractNumericMatrix(rows, features, req.targetColumn);
  if (X.length < 20) {
    throw new Error(
      `Insufficient complete rows (${X.length} valid rows found). At least 20 complete rows are required for reliable training and evaluation.`
    );
  }

  // Deterministic 80/20 split (every 5th row is test)
  const trainIdx: number[] = [];
  const testIdx: number[] = [];
  for (let i = 0; i < X.length; i++) {
    if (i % 5 === 4) testIdx.push(i);
    else trainIdx.push(i);
  }

  if (req.modelType === 'linear_regression') {
    const targetProf = profile.columns.find((c) => c.name === req.targetColumn);
    if (!targetProf || targetProf.dataType !== 'numeric') {
      throw new Error('Linear Regression requires a numeric target column.');
    }
    const yNums = yRaw.map((v) => Number(v));
    if (yNums.some((n) => Number.isNaN(n))) {
      throw new Error('Target column contains non-numeric values.');
    }

    const XTrain = trainIdx.map((i) => [1, ...X[i]]);
    const yTrain = trainIdx.map((i) => yNums[i]);
    const XTest = testIdx.map((i) => [1, ...X[i]]);
    const yTest = testIdx.map((i) => yNums[i]);

    const p = features.length + 1;
    const XtX: number[][] = Array.from({ length: p }, () => new Array(p).fill(0));
    const Xty: number[] = new Array(p).fill(0);

    for (let r = 0; r < XTrain.length; r++) {
      for (let i = 0; i < p; i++) {
        Xty[i] += XTrain[r][i] * yTrain[r];
        for (let j = 0; j < p; j++) {
          XtX[i][j] += XTrain[r][i] * XTrain[r][j];
        }
      }
    }
    // Small ridge regularization for numerical stability
    for (let i = 1; i < p; i++) XtX[i][i] += 1e-4;

    const beta = solveLinearSystem(XtX, Xty);
    const preds = XTest.map((row) => row.reduce((s, val, idx) => s + val * beta[idx], 0));

    const yMean = yTest.reduce((a, b) => a + b, 0) / yTest.length;
    const ssRes = yTest.reduce((s, yt, i) => s + (yt - preds[i]) ** 2, 0);
    const ssTot = yTest.reduce((s, yt) => s + (yt - yMean) ** 2, 0);
    const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 0;
    const rmse = Math.sqrt(ssRes / yTest.length);
    const mae = yTest.reduce((s, yt, i) => s + Math.abs(yt - preds[i]), 0) / yTest.length;

    return {
      modelType: 'linear_regression',
      targetColumn: req.targetColumn || null,
      featureColumns: features,
      metrics: {
        r2Score: Number(r2.toFixed(4)),
        rmse: Number(rmse.toFixed(4)),
        mae: Number(mae.toFixed(4)),
        trainSamples: trainIdx.length,
        testSamples: testIdx.length,
        intercept: Number(beta[0].toFixed(4)),
        coefficients: features.map((f, idx) => ({
          feature: f,
          weight: Number(beta[idx + 1].toFixed(4)),
        })),
      },
      predictions: {
        samples: yTest.slice(0, 20).map((actual, idx) => ({
          actual: Number(actual.toFixed(3)),
          predicted: Number(preds[idx].toFixed(3)),
          error: Number((preds[idx] - actual).toFixed(3)),
        })),
      },
      limitations:
        'Assumes linear relationships between numeric predictors and target; sensitive to unclipped outliers and multicollinearity. Correlation in regression weights does not imply causation.',
    };
  }

  if (req.modelType === 'logistic_regression') {
    const yStr = yRaw.map((v) => String(v));
    const distinctClasses = Array.from(new Set(yStr));
    if (distinctClasses.length !== 2) {
      throw new Error(
        `Logistic Regression requires exactly 2 target classes (found ${distinctClasses.length}: ${distinctClasses.slice(0, 4).join(', ')}). Use Decision Tree or Random Forest for multi-class targets.`
      );
    }

    const posClass = distinctClasses[0];
    const negClass = distinctClasses[1];
    const { XScaled } = standardize(X);
    const d = features.length;
    const weights = new Array(d).fill(0);
    let bias = 0;
    const lr = 0.15;

    for (let epoch = 0; epoch < 250; epoch++) {
      const gradW = new Array(d).fill(0);
      let gradB = 0;
      for (const i of trainIdx) {
        const yBin = yStr[i] === posClass ? 1 : 0;
        const z = XScaled[i].reduce((s, v, j) => s + v * weights[j], bias);
        const prob = 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))));
        const diff = prob - yBin;
        gradB += diff;
        for (let j = 0; j < d; j++) gradW[j] += diff * XScaled[i][j];
      }
      bias -= (lr * gradB) / trainIdx.length;
      for (let j = 0; j < d; j++) weights[j] -= (lr * gradW[j]) / trainIdx.length;
    }

    const yTrueTest = testIdx.map((i) => yStr[i]);
    const yPredTest: string[] = [];
    const samplePreds: Record<string, unknown>[] = [];

    for (const i of testIdx) {
      const z = XScaled[i].reduce((s, v, j) => s + v * weights[j], bias);
      const prob = 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))));
      const pred = prob >= 0.5 ? posClass : negClass;
      yPredTest.push(pred);
      if (samplePreds.length < 15) {
        samplePreds.push({
          row: validIndices[i] + 1,
          actual: yStr[i],
          predicted: pred,
          confidence: Number((Math.max(prob, 1 - prob) * 100).toFixed(1)),
        });
      }
    }

    const clsMetrics = computeClassificationMetrics(yTrueTest, yPredTest);
    return {
      modelType: 'logistic_regression',
      targetColumn: req.targetColumn || null,
      featureColumns: features,
      metrics: {
        ...clsMetrics,
        positiveClass: posClass,
        trainSamples: trainIdx.length,
        testSamples: testIdx.length,
        featureWeights: features.map((f, j) => ({
          feature: f,
          weight: Number(weights[j].toFixed(4)),
        })),
      },
      predictions: { samples: samplePreds },
      limitations:
        'Binary linear decision boundary on standardized numeric features; does not capture non-linear feature interactions.',
    };
  }

  if (req.modelType === 'decision_tree' || req.modelType === 'random_forest') {
    const yStr = yRaw.map((v) => String(v));
    const distinctClasses = Array.from(new Set(yStr));
    if (distinctClasses.length < 2 || distinctClasses.length > 12) {
      throw new Error(
        `Classification requires between 2 and 12 discrete target classes (found ${distinctClasses.length}).`
      );
    }

    const importanceAccum = new Array(features.length).fill(0);
    const XTrain = trainIdx.map((i) => X[i]);
    const yTrain = trainIdx.map((i) => yStr[i]);
    const yTrueTest = testIdx.map((i) => yStr[i]);
    let yPredTest: string[] = [];

    if (req.modelType === 'decision_tree') {
      const tree = buildDecisionTree(XTrain, yTrain, 0, 4, undefined, importanceAccum);
      yPredTest = testIdx.map((i) => predictTree(tree, X[i]));
    } else {
      const numTrees = 12;
      const trees: TreeNode[] = [];
      const subSize = Math.max(1, Math.ceil(Math.sqrt(features.length)));
      for (let t = 0; t < numTrees; t++) {
        // Deterministic bootstrap sample
        const bootIdx = Array.from({ length: XTrain.length }, (_, k) => (k * 7 + t * 13) % XTrain.length);
        const featSub = Array.from({ length: subSize }, (_, k) => (k + t) % features.length);
        const tree = buildDecisionTree(
          bootIdx.map((idx) => XTrain[idx]),
          bootIdx.map((idx) => yTrain[idx]),
          0,
          4,
          Array.from(new Set(featSub)),
          importanceAccum
        );
        trees.push(tree);
      }
      yPredTest = testIdx.map((i) => {
        const votes = trees.map((tree) => predictTree(tree, X[i]));
        return majorityClass(votes);
      });
    }

    const totalImp = importanceAccum.reduce((a, b) => a + b, 0) || 1;
    const featureImportance = features
      .map((f, idx) => ({
        feature: f,
        importance: Number(((importanceAccum[idx] / totalImp) * 100).toFixed(2)),
      }))
      .sort((a, b) => b.importance - a.importance);

    const clsMetrics = computeClassificationMetrics(yTrueTest, yPredTest);
    return {
      modelType: req.modelType,
      targetColumn: req.targetColumn || null,
      featureColumns: features,
      metrics: {
        ...clsMetrics,
        trainSamples: trainIdx.length,
        testSamples: testIdx.length,
        featureImportance,
      },
      predictions: {
        samples: testIdx.slice(0, 15).map((origIdx, idx) => ({
          row: validIndices[origIdx] + 1,
          actual: yTrueTest[idx],
          predicted: yPredTest[idx],
        })),
      },
      limitations:
        req.modelType === 'decision_tree'
          ? 'Single axis-aligned decision tree (max depth 4); prone to variance on small datasets.'
          : '12-tree ensemble over numeric predictors; categorical predictors were excluded unless encoded.',
    };
  }

  if (req.modelType === 'kmeans') {
    const k = Math.min(6, Math.max(2, req.clusters || 3));
    if (features.length < 2) {
      throw new Error('K-Means clustering requires at least 2 numeric feature columns.');
    }
    const { XScaled, means, stds } = standardize(X);
    // Deterministic spaced initialization
    let centroids = Array.from({ length: k }, (_, c) => {
      const idx = Math.floor((c * XScaled.length) / k);
      return [...XScaled[idx]];
    });
    const assignments = new Array(XScaled.length).fill(0);

    for (let iter = 0; iter < 25; iter++) {
      let changed = false;
      for (let i = 0; i < XScaled.length; i++) {
        let bestCluster = 0;
        let bestDist = Infinity;
        for (let c = 0; c < k; c++) {
          let dist = 0;
          for (let j = 0; j < features.length; j++) {
            dist += (XScaled[i][j] - centroids[c][j]) ** 2;
          }
          if (dist < bestDist) {
            bestDist = dist;
            bestCluster = c;
          }
        }
        if (assignments[i] !== bestCluster) {
          assignments[i] = bestCluster;
          changed = true;
        }
      }

      const sums = Array.from({ length: k }, () => new Array(features.length).fill(0));
      const counts = new Array(k).fill(0);
      for (let i = 0; i < XScaled.length; i++) {
        const c = assignments[i];
        counts[c]++;
        for (let j = 0; j < features.length; j++) sums[c][j] += XScaled[i][j];
      }
      centroids = centroids.map((old, c) =>
        counts[c] > 0 ? sums[c].map((s) => s / counts[c]) : old
      );
      if (!changed) break;
    }

    let inertia = 0;
    const clusterSizes = new Array(k).fill(0);
    for (let i = 0; i < XScaled.length; i++) {
      const c = assignments[i];
      clusterSizes[c]++;
      for (let j = 0; j < features.length; j++) {
        inertia += (XScaled[i][j] - centroids[c][j]) ** 2;
      }
    }

    // Approximate silhouette score (sampled up to 150 points for speed)
    const sampleLen = Math.min(150, XScaled.length);
    let silSum = 0;
    for (let i = 0; i < sampleLen; i++) {
      const myC = assignments[i];
      const clusterDists: number[][] = Array.from({ length: k }, () => []);
      for (let m = 0; m < sampleLen; m++) {
        if (i === m) continue;
        let d2 = 0;
        for (let j = 0; j < features.length; j++) d2 += (XScaled[i][j] - XScaled[m][j]) ** 2;
        clusterDists[assignments[m]].push(Math.sqrt(d2));
      }
      const a =
        clusterDists[myC].length > 0
          ? clusterDists[myC].reduce((s, v) => s + v, 0) / clusterDists[myC].length
          : 0;
      let b = Infinity;
      for (let c = 0; c < k; c++) {
        if (c === myC || clusterDists[c].length === 0) continue;
        const avgD = clusterDists[c].reduce((s, v) => s + v, 0) / clusterDists[c].length;
        if (avgD < b) b = avgD;
      }
      const sil = b === Infinity ? 0 : (b - a) / Math.max(a, b, 1e-6);
      silSum += sil;
    }

    const unscaledCentroids = centroids.map((cent, c) => {
      const obj: Record<string, unknown> = { cluster: `Cluster ${c + 1}`, size: clusterSizes[c] };
      features.forEach((f, j) => {
        obj[f] = Number((cent[j] * stds[j] + means[j]).toFixed(2));
      });
      return obj;
    });

    return {
      modelType: 'kmeans',
      targetColumn: null,
      featureColumns: features,
      metrics: {
        clusters: k,
        samplesEvaluated: X.length,
        inertia: Number(inertia.toFixed(2)),
        silhouetteScore: Number((silSum / sampleLen).toFixed(3)),
        centroids: unscaledCentroids,
      },
      predictions: {
        scatter2D: X.slice(0, 180).map((row, idx) => ({
          x: row[0],
          y: row[1],
          cluster: `Cluster ${assignments[idx] + 1}`,
        })),
      },
      limitations:
        'Unsupervised spherical partitioning on standardized numeric features; cluster labels are statistical groupings, not ground-truth categories.',
    };
  }

  // Anomaly Detection (Standardized Euclidean distance from centroid)
  const { XScaled } = standardize(X);
  const scores = XScaled.map((vec, idx) => {
    const dist = Math.sqrt(vec.reduce((s, v) => s + v * v, 0) / vec.length);
    return { idx, dist };
  });
  const threshold = 2.0;
  const anomalies = scores
    .filter((s) => s.dist >= threshold)
    .sort((a, b) => b.dist - a.dist);

  return {
    modelType: 'anomaly_detection',
    targetColumn: null,
    featureColumns: features,
    metrics: {
      samplesEvaluated: X.length,
      thresholdScore: threshold,
      anomalyCount: anomalies.length,
      anomalyRatePct: Number(((anomalies.length / X.length) * 100).toFixed(2)),
    },
    predictions: {
      anomalies: anomalies.slice(0, 20).map((a) => {
        const rowData: Record<string, unknown> = {
          rowNumber: validIndices[a.idx] + 1,
          anomalyScore: Number(a.dist.toFixed(3)),
        };
        features.forEach((f, j) => {
          rowData[f] = X[a.idx][j];
        });
        return rowData;
      }),
    },
    limitations:
      'Flags multivariate points exceeding 2.0 standardized RMS distance from the dataset center; rare valid records may be flagged alongside errors.',
  };
}
