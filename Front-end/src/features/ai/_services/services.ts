import {
  api,
  post,
  type AiAssessment,
  type RiskFinding,
} from "../../../shared/services/api";

/** Kết quả POST /compare/{id}; aiStatus "SchemaMismatch" khi bản ghi cũ/không phải USD. */
export type Comparison = {
  analysisStrategy: string;
  ruleScore: number | null;
  ruleDecision: string | null;
  historicalDecision?: string | null;
  historicalFinalScore?: number | null;
  mlScore: number | null;
  modelVersion: string | null;
  aiAssessment: AiAssessment | null;
  hybridScore: number | null;
  hybridDecision: string | null;
  riskFindings?: RiskFinding[];
  aiStatus: "Available" | "Unavailable" | "SchemaMismatch" | string;
  policyVersion?: number;
  note?: string;
  message?: string;
};
export const compareTransaction = (id: string) =>
  post<Comparison>("/compare/" + id, {});

export type Stat = { mean: number; std: number; min?: number; max?: number };
export type CardComparisonResult = {
  name: string;
  description?: string;
  kind: "model" | "baseline" | string;
  rank?: number | null;
  stabilityScore?: number | null;
  summary: Partial<Record<string, Stat>>;
  bootstrap?: {
    prAuc95?: [number, number];
    f195?: [number, number];
    rounds?: number;
  } | null;
  fitSeconds?: number | null;
};
export type CardComparison = {
  source?: string;
  protocol?: string;
  generatedAt?: string;
  dataSeeds?: number[];
  samplesPerSeed?: number;
  primaryMetric?: string;
  selection?: { rule?: string; recommended?: string; reason?: string } | null;
  results: CardComparisonResult[];
  limitations?: string[];
  runtime?: Record<string, string>;
};
export type UlbComparison = {
  source?: string;
  protocol?: string;
  seeds?: number[];
  results: {
    name: string;
    description?: string;
    seeds?: number[];
    summary: Partial<Record<string, Stat>>;
    fitSeconds?: number;
  }[];
  best?: { name: string; by?: string } | null;
  limitations?: string[];
};
export type AlgorithmComparison = {
  card: CardComparison | null;
  ulb: UlbComparison | null;
};
export const getAlgorithmComparison = (signal?: AbortSignal) =>
  api<AlgorithmComparison>("/ai/workspace/comparison", { signal });

/** Gốc API workspace AI (forward tới ai-service /v1/workspace). */
export const workspaceBase = "/ai/workspace";
export type Report = {
  modelVersion: string;
  datasetSource: string;
  trainedAt: string;
  split: { train: number; validation: number; test: number; method: string };
  testMetrics: {
    precision: number;
    recall: number;
    f1: number;
    prAuc: number;
    rocAuc: number;
    threshold: number;
    confusionMatrix: number[][];
  };
  originalRows?: number;
  duplicatesRemoved?: number;
};
export type Dataset = {
  id: string;
  name: string;
  status: string;
  rowCount: number;
  labelledCount: number;
  fraudCount: number;
  containsSynthetic: boolean;
  error: string | null;
  metrics: Report | null;
  preview?: Row[];
};
export type Row = {
  userId: string;
  amount: number;
  currency: string;
  merchant: string;
  category: string;
  country: string;
  deviceId: string;
  ipAddress: string;
  cardId: string;
  channel: string;
  threeDsVerified: boolean;
  merchantCountry: string;
  timestamp: string;
  label: number | null;
  origin?: string;
};
export type Sample = {
  id: number;
  features: Record<string, number>;
  label: number;
};
export const statusLabels: Record<string, string> = {
  draft: "Bản nháp",
  training: "Đang huấn luyện",
  ready: "Đã huấn luyện",
  failed: "Chưa huấn luyện được",
};

/** Điều kiện của cổng áp dụng mô hình cho Hybrid (ai-service/hybrid_models.py promotion_checks). */
export type PromotionCheck = {
  code: string;
  label: string;
  passed: boolean;
  detail: string;
};
export type ModelOption = {
  datasetId: string | null;
  name: string;
  modelVersion: string | null;
  checks?: PromotionCheck[];
  eligible?: boolean;
  selectedAt?: string;
  selectedBy?: string;
  reason?: string;
};
export type HybridModel = {
  active: ModelOption;
  canManage: boolean;
  requirements?: { minTestFraud: number; maxReviewRate: number };
  options: ModelOption[];
};
