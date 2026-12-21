import {
  apiBlob,
  saveBlob,
  type AuditEntry,
} from "../../../shared/services/api";

export type { AuditEntry };

/** GET /api/dashboard. Trường sau `rings` là mới (contract §1), có thể thiếu với API cũ. */
export type DashboardStats = {
  total: number;
  sampled: number;
  /** Tổng tiền chỉ của giao dịch USD. */
  amount: number;
  allow: number;
  review: number;
  block: number;
  /** Số Alert chưa đóng. */
  pending: number;
  confirmedFraud: number;
  averageLatencyMs: number;
  daily: { date: string; total: number; flagged: number }[];
  rings: { device: string; users: string[]; transactions: number }[];
  amountByCurrency?: { currency: string; count: number; amount: number }[];
  legacyTransactions?: number;
  pendingAmount?: number;
  confirmedLegitimate?: number;
  reviewRate?: number;
  byChannel?: { channel: string; total: number; flagged: number }[];
  byThreeDs?: { verified: boolean; total: number; flagged: number }[];
  detection?: DetectionStats;
};
/** Hiệu quả phát hiện: nhãn = giao dịch thuộc cảnh báo đã đóng là gian lận (gồm gian lận đến sau). */
export type DetectionStats = {
  confirmedFraud: number;
  /** Gian lận đã bị gắn cờ kiểm tra lúc đánh giá. */
  caught: number;
  /** Gian lận lọt qua (quyết định ALLOW, phát hiện nhờ báo cáo sau). */
  missed: number;
  estimatedRecall: number | null;
  reports: { total: number; onAllow: number; open: number };
  shadow: {
    total: number;
    aiAvailable: number;
    ruleFlagged: number;
    aiFlagged: number;
    both: number;
    aiOnly: number;
    ruleOnly: number;
    confirmedFraud: number;
    fraudByRules: number;
    fraudByAi: number;
  };
};

export async function exportTransactionsCsv(signal?: AbortSignal) {
  const { blob, filename } = await apiBlob("/transactions/export", { signal });
  saveBlob(blob, filename ?? "fraudshield-transactions.csv");
}
