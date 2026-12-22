export const QUALITY_DIMENSIONS = ['relevance', 'completeness', 'freshness', 'authenticity', 'coverage'] as const;
export type QualityDimension = (typeof QUALITY_DIMENSIONS)[number];

export type DimensionScore = {
  score: number | null;
  reason: string;
  missing?: string[];
};

export function weightedMean(weights: Record<string, number>, scores: Record<string, DimensionScore>) {
  const entries = Object.entries(weights);
  const totalWeight = entries.reduce((sum, [, weight]) => sum + weight, 0);
  if (entries.some(([, weight]) => !Number.isFinite(weight) || weight < 0) || totalWeight !== 100) return { complete: false, mean: null as number | null, reason: 'Weights must total 100' };
  let missing = false;
  let sum = 0;
  for (const [dimension, weight] of entries) {
    const value = scores[dimension]?.score;
    if (value === null || value === undefined || !Number.isFinite(value) || value < 0 || value > 100) missing = true;
    else sum += value * weight;
  }
  if (missing) return { complete: false, mean: null, reason: 'A required dimension is incomplete' };
  return { complete: true, mean: sum / 100, reason: 'Complete' };
}

export function deterministicScores(input: {
  hasDocuments: boolean;
  readyDocuments: boolean;
  mappedControls: number;
  expired: boolean;
  pinned: boolean;
}): Record<QualityDimension, DimensionScore> {
  return {
    relevance: {
      score: input.mappedControls > 0 ? 95 : 40,
      reason: input.mappedControls > 0 ? 'Mapped to at least one control' : 'No control mapping',
      missing: input.mappedControls > 0 ? [] : ['control mapping'],
    },
    completeness: {
      score: input.hasDocuments && input.readyDocuments ? 75 : 30,
      reason: input.hasDocuments ? 'Attached documents are present' : 'No documents attached',
      missing: input.readyDocuments ? [] : ['ready document'],
    },
    freshness: {
      score: input.expired ? 40 : 90,
      reason: input.expired ? 'Validity has ended' : 'Evidence is still in date',
    },
    authenticity: {
      score: input.pinned ? 85 : 50,
      reason: input.pinned ? 'Submission pins exact document versions' : 'No pinned submission yet',
    },
    coverage: {
      score: input.mappedControls > 0 && input.hasDocuments ? 70 : 35,
      reason: 'Coverage uses mapped controls and attached files',
      missing: input.mappedControls && input.hasDocuments ? [] : ['enforcement evidence', 'formal approval'],
    },
  };
}
