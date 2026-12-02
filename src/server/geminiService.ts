import { GoogleGenAI, Type } from '@google/genai';
import type { AnalyticalQuerySpec, DatasetProfile } from './analyticsEngine.ts';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim() === '') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface GeneratedInsightItem {
  title: string;
  category: string;
  explanation: string;
  evidenceText: string;
  relevantColumns: string[];
  significance: string;
  nextAction: string;
}

export async function generateDatasetInsights(
  datasetName: string,
  profile: DatasetProfile
): Promise<{ insights: GeneratedInsightItem[]; usedLlm: boolean; providerNote: string }> {
  const ai = getGeminiClient();

  const compactProfile = {
    datasetName,
    rowCount: profile.rowCount,
    columnCount: profile.columnCount,
    duplicateCount: profile.duplicateCount,
    missingCellCount: profile.missingCellCount,
    qualityScore: profile.qualityScore,
    columns: profile.columns.map((c) => ({
      name: c.name,
      dataType: c.dataType,
      missingCount: c.missingCount,
      uniqueCount: c.uniqueCount,
      mean: c.stats.mean,
      median: c.stats.median,
      stdDev: c.stats.stdDev,
      min: c.stats.min,
      max: c.stats.max,
      outlierCount: c.stats.outlierCount,
      topValues: c.stats.topValues?.slice(0, 4),
    })),
    strongCorrelations: profile.correlations.strongPairs,
  };

  if (!ai) {
    // Explicitly labelled deterministic statistical fallback when GEMINI_API_KEY is unset
    const fallbackInsights: GeneratedInsightItem[] = [];

    if (profile.correlations.strongPairs.length > 0) {
      const top = profile.correlations.strongPairs[0];
      fallbackInsights.push({
        title: `Strong Linear Relationship Between ${top.colA} and ${top.colB}`,
        category: 'Correlation',
        explanation: `${top.colA} and ${top.colB} show a ${top.r > 0 ? 'positive' : 'negative'} Pearson correlation (r = ${top.r}). Note that statistical correlation indicates co-movement and does not establish causation.`,
        evidenceText: `Pearson r = ${top.r} across ${profile.rowCount} records`,
        relevantColumns: [top.colA, top.colB],
        significance: 'Strong relationships help prioritize predictive features and identify key operational drivers.',
        nextAction: `Plot a scatter chart of ${top.colA} vs ${top.colB} in Visualisation Studio.`,
      });
    }

    const outlierCols = profile.columns.filter((c) => (c.stats.outlierCount || 0) > 0);
    if (outlierCols.length > 0) {
      const c = outlierCols[0];
      fallbackInsights.push({
        title: `Outliers Detected in ${c.name}`,
        category: 'Anomaly',
        explanation: `Column "${c.name}" contains ${c.stats.outlierCount} statistical outlier(s) outside the 1.5x IQR range (Q1=${c.stats.q1}, Q3=${c.stats.q3}, max=${c.stats.max}).`,
        evidenceText: `${c.stats.outlierCount} outlier(s), mean=${c.stats.mean}, median=${c.stats.median}`,
        relevantColumns: [c.name],
        significance: 'Extreme values can skew averages and linear regression fits.',
        nextAction: `Inspect or winsorize "${c.name}" in Data Cleaning Studio.`,
      });
    }

    if (profile.missingCellCount > 0 || profile.duplicateCount > 0) {
      fallbackInsights.push({
        title: 'Data Completeness & Duplicate Audit',
        category: 'Data Quality',
        explanation: `The dataset has ${profile.missingCellCount} missing cell(s) and ${profile.duplicateCount} duplicate row(s), yielding an overall quality score of ${profile.qualityScore}%.`,
        evidenceText: `${profile.missingCellCount} missing cells, ${profile.duplicateCount} duplicates, ${profile.rowCount} total rows`,
        relevantColumns: profile.columns.filter((c) => c.missingCount > 0).map((c) => c.name),
        significance: 'Unaddressed missingness or duplicates can bias downstream aggregates and ML metrics.',
        nextAction: 'Apply duplicate removal and mean/median/mode imputation in Data Cleaning Studio.',
      });
    }

    const catCol = profile.columns.find((c) => c.dataType === 'categorical' && (c.stats.topValues?.length || 0) > 1);
    if (catCol && catCol.stats.topValues) {
      const topCat = catCol.stats.topValues[0];
      fallbackInsights.push({
        title: `Leading Segment in ${catCol.name}: ${topCat.value}`,
        category: 'Distribution',
        explanation: `"${topCat.value}" is the most frequent category in ${catCol.name} with ${topCat.count} records (${((topCat.count / Math.max(1, profile.rowCount)) * 100).toFixed(1)}% share) across ${catCol.uniqueCount} unique categories.`,
        evidenceText: `${topCat.count} of ${profile.rowCount} rows`,
        relevantColumns: [catCol.name],
        significance: 'Understanding dominant segments prevents imbalanced analysis across smaller groups.',
        nextAction: `Group key numeric metrics by ${catCol.name} in Visualisation Studio.`,
      });
    }

    return {
      insights: fallbackInsights,
      usedLlm: false,
      providerNote: 'Deterministic Local Statistical Analysis (Gemini API key not configured in environment).',
    };
  }

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Analyze these deterministic dataset statistics for "${datasetName}" and generate 5 grounded analytical insights.

STRICT RULES:
1. Every number, mean, count, correlation coefficient, or range you cite MUST come verbatim from the JSON statistics below. Never invent or estimate numbers.
2. Explicitly distinguish correlation from causation whenever discussing correlations.
3. If sample size or evidence is insufficient for a causal claim, explicitly state that limitation.
4. Return concise, executive-ready insights.

DATASET PROFILE JSON:
${JSON.stringify(compactProfile)}`,
    config: {
      systemInstruction:
        'You are a rigorous principal data analyst. You only report exact numbers present in the provided statistics and clearly distinguish correlation from causation.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            category: { type: Type.STRING },
            explanation: { type: Type.STRING },
            evidenceText: { type: Type.STRING },
            relevantColumns: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            significance: { type: Type.STRING },
            nextAction: { type: Type.STRING },
          },
          required: [
            'title',
            'category',
            'explanation',
            'evidenceText',
            'relevantColumns',
            'significance',
            'nextAction',
          ],
        },
      },
    },
  });

  const parsed = JSON.parse((response.text || '[]').trim()) as GeneratedInsightItem[];
  return {
    insights: parsed,
    usedLlm: true,
    providerNote: 'Grounded AI analysis powered by Gemini (using exact computed dataset statistics).',
  };
}

export async function planAnalyticalQuery(
  question: string,
  profile: DatasetProfile
): Promise<{ spec: AnalyticalQuerySpec; usedLlm: boolean }> {
  const ai = getGeminiClient();
  const columnNames = profile.columns.map((c) => `${c.name} (${c.dataType})`);
  const numericCols = profile.columns.filter((c) => c.dataType === 'numeric').map((c) => c.name);
  const catCols = profile.columns.filter((c) => c.dataType === 'categorical').map((c) => c.name);

  if (!ai) {
    // Deterministic keyword parser fallback when API key is not configured
    const q = question.toLowerCase();
    const matchedCols = profile.columns
      .filter((c) => q.includes(c.name.toLowerCase().replace(/_/g, ' ')) || q.includes(c.name.toLowerCase()))
      .map((c) => c.name);

    if (q.includes('outlier') || q.includes('unusual') || q.includes('anomal')) {
      return { spec: { operation: 'outlier_check', chartType: 'bar' }, usedLlm: false };
    }
    if (q.includes('correlat') || q.includes('relationship') || q.includes(' vs ')) {
      return {
        spec: {
          operation: 'correlation',
          targetColumn: matchedCols.find((c) => numericCols.includes(c)) || numericCols[0],
          groupByColumn: matchedCols.filter((c) => numericCols.includes(c))[1] || numericCols[1],
          chartType: 'scatter',
        },
        usedLlm: false,
      };
    }
    if (q.includes('top') || q.includes('highest') || q.includes('best') || q.includes('average') || q.includes('by ')) {
      return {
        spec: {
          operation: q.includes('bottom') || q.includes('lowest') ? 'bottom_n' : 'top_n',
          targetColumn: matchedCols.find((c) => numericCols.includes(c)) || numericCols[0],
          groupByColumn: matchedCols.find((c) => catCols.includes(c)) || catCols[0],
          metric: q.includes('total') || q.includes('sum') ? 'sum' : 'avg',
          limit: 6,
          chartType: 'bar',
        },
        usedLlm: false,
      };
    }
    return { spec: { operation: 'summary_stats', chartType: 'none' }, usedLlm: false };
  }

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Map the user's question about a dataset into a validated structured query specification.

Available Columns: ${columnNames.join(', ')}
Numeric Columns: ${numericCols.join(', ')}
Categorical Columns: ${catCols.join(', ')}

User Question: "${question}"`,
    config: {
      systemInstruction:
        'Convert the natural-language question into a safe, structured analytical operation using ONLY exact column names from the list provided.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          operation: {
            type: Type.STRING,
            description:
              'One of: top_n, bottom_n, group_aggregate, summary_stats, correlation, outlier_check, filter_count',
          },
          targetColumn: { type: Type.STRING },
          groupByColumn: { type: Type.STRING },
          metric: { type: Type.STRING, description: 'One of: sum, avg, count, min, max' },
          filterColumn: { type: Type.STRING },
          filterValue: { type: Type.STRING },
          limit: { type: Type.INTEGER },
          chartType: { type: Type.STRING, description: 'One of: bar, line, pie, scatter, none' },
        },
        required: ['operation'],
      },
    },
  });

  const spec = JSON.parse((response.text || '{}').trim()) as AnalyticalQuerySpec;
  return { spec, usedLlm: true };
}

export async function explainComputedQueryResult(
  question: string,
  datasetName: string,
  computedResult: Record<string, unknown>
): Promise<{ answer: string; usedLlm: boolean }> {
  const ai = getGeminiClient();

  if (!ai) {
    return {
      answer: `[Deterministic Local Analysis — Gemini API key unavailable]\n\nBased on direct computation over "${datasetName}", here are the verified results:\n${JSON.stringify(computedResult, null, 2)}`,
      usedLlm: false,
    };
  }

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Answer the user's question about dataset "${datasetName}" using ONLY the exact computed JSON results below.

User Question: "${question}"

Computed Analytical Output (100% deterministic):
${JSON.stringify(computedResult)}

Instructions:
- Cite the exact numbers from the computed output.
- Explain the finding clearly in plain, actionable language (2-4 concise paragraphs or bullet points).
- Never invent extra numbers or extrapolate beyond the computed output.
- Distinguish correlation from causation if discussing relationships.`,
    config: {
      systemInstruction:
        'You are InsightFlow Data Assistant. Explain exact computed Python/TypeScript analytics results clearly and concisely without fabricating data.',
    },
  });

  return {
    answer: (response.text || 'Unable to generate explanation.').trim(),
    usedLlm: true,
  };
}
