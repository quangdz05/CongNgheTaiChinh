export type Match = {
  code: string;
  title: string;
  score: number;
  evidence: string;
  critical: boolean;
};
export type RiskReference = {
  id: string;
  title: string;
  url: string;
  scope: string;
};
export type RiskFinding = {
  code: string;
  group: string;
  title: string;
  evidence: string;
  source: string;
  action: string;
  references?: RiskReference[];
  validationStatus?: string;
  inputTrust?: string;
};
/** Nhãn nhóm dấu hiệu dùng chung cho bảng, chi tiết và cảnh báo. */
export const riskGroups: Record<string, string> = {
  frequency: "Tần suất",
  value: "Giá trị",
  context: "Truy cập",
  linkage: "Liên kết tài khoản",
  card: "Dấu hiệu thẻ",
  data_quality: "Chất lượng dữ liệu",
  model: "Tín hiệu AI",
  watchlist: "Danh sách chặn/tin cậy",
};
/** Chế độ đánh giá là chính sách hệ thống (Policy.evaluationMode). */
export const evaluationModes: Record<string, string> = {
  RulesOnly: "Chỉ luật",
  Shadow: "Luật + AI chạy shadow",
  Hybrid: "Hybrid (luật hoặc AI)",
};
export const modeSources: Record<string, string> = {
  Policy: "theo chính sách",
  Override: "Admin chỉ định riêng",
  Request: "người gửi chọn (bản ghi cũ)",
};
export type FraudReport = {
  id: string;
  transactionId: string;
  source: string;
  reference: string;
  notes: string;
  reportedAt: string;
  createdAt: string;
  createdByUserId: number;
  alertId: string;
  decisionAtReport: string;
};
export const fraudReportSources: Record<string, string> = {
  CardholderDispute: "Chủ thẻ khiếu nại",
  Chargeback: "Chargeback",
  IssuerNotice: "Ngân hàng phát hành thông báo",
  Other: "Khác",
};
export type WatchlistEntry = {
  id: string;
  kind: string;
  valueHash: string;
  listType: string;
  reason: string;
  sourceAlertId: string | null;
  createdByUserId: number | null;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  revokedByUserId: number | null;
  revokeReason: string | null;
};
export const watchlistKinds: Record<string, string> = {
  Card: "Thẻ",
  Device: "Thiết bị",
  CardDevice: "Cặp thẻ + thiết bị",
};
export type Review = {
  id: string;
  isFraud: boolean;
  notes: string;
  reviewer: string;
  reviewedAt: string;
};
export type AiExplanation = {
  feature: string;
  value: number;
  contribution: number;
};
export type AiAssessment = {
  score: number;
  decisionThreshold: number;
  thresholdMethod: string;
  modelVersion: string;
  featureSchemaVersion: string;
  explanations?: AiExplanation[] | null;
};
export type Evaluation = {
  id: string;
  userId: string;
  amount: number;
  currency: string;
  merchant: string;
  category: string;
  country: string;
  deviceHash: string;
  ipHash: string;
  cardHash: string;
  channel: string;
  threeDsVerified: boolean;
  merchantCountry: string;
  timestamp: string;
  mode: string;
  ruleScore: number | null;
  mlScore: number | null;
  finalScore: number | null;
  decision: string;
  aiStatus: string;
  modelVersion: string | null;
  aiAssessment: AiAssessment | null;
  ruleVersion: number;
  latencyMs: number;
  matches: Match[];
  features: Record<string, number>;
  reviews: Review[];
  analysisStrategy: string;
  riskFindings: RiskFinding[];
  featureSchemaVersion?: string | null;
  modeSource?: string;
  alertId?: string | null;
  fraudReport?: FraudReport | null;
};
export type Policy = {
  id: number;
  version: number;
  highAmount: number;
  criticalAmount: number;
  velocityCount: number;
  sharedDeviceUsers: number;
  reviewThreshold: number;
  blockThreshold: number;
  mlWeight: number;
  amountEnabled: boolean;
  velocityEnabled: boolean;
  deviceEnabled: boolean;
  unusualEnabled: boolean;
  updatedBy: string;
  analysisStrategy: string;
  burstWindowSeconds: number;
  burstCount: number;
  minimumHistory: number;
  amountDeviationThreshold: number;
  sharedIpUsers: number;
  cardEnabled: boolean;
  cardTestingCount: number;
  cardsPerDevice: number;
  cnpReviewAmount: number;
  cardVelocityCount?: number;
  evaluationMode?: string;
  updatedAt?: string;
};
export type TransactionSummary = Pick<
  Evaluation,
  | "id"
  | "userId"
  | "amount"
  | "currency"
  | "merchant"
  | "timestamp"
  | "finalScore"
  | "decision"
  | "analysisStrategy"
  | "riskFindings"
> & {
  channel?: string | null;
  threeDsVerified?: boolean | null;
  merchantCountry?: string | null;
  category?: string | null;
};
type MetricSet = {
  precision?: number;
  recall?: number;
  f1?: number;
  prAuc?: number;
  rocAuc?: number;
  threshold?: number;
  reviewRate?: number;
  confusionMatrix?: number[][];
};
type MeanStd = { mean: number; std: number; min?: number; max?: number };
/** Nội dung metrics.json của mô hình thẻ (GET /ai/metrics); trường mới đều tùy chọn. */
export type ModelMetrics = {
  modelVersion?: string;
  featureSchemaVersion?: string;
  datasetSource?: string;
  trainedAt?: string;
  split?: { train: number; validation: number; test: number; method?: string };
  fraudRate?: number;
  validationMetrics?: MetricSet;
  testMetrics?: MetricSet;
  thresholdSelection?: { method?: string; objective?: string };
  limitations?: string[];
  algorithm?: string | null;
  bootstrap?: {
    prAuc95?: [number, number];
    f195?: [number, number];
    rounds?: number;
  } | null;
  rulesBaseline?: {
    precision?: number;
    recall?: number;
    f1?: number;
    prAuc?: number;
    reviewRate?: number;
    threshold?: number;
  } | null;
  seedStability?: {
    seeds?: number[];
    f1?: MeanStd;
    prAuc?: MeanStd;
    threshold?: MeanStd;
  } | null;
  brier?: number | null;
};
export type AuditEntry = {
  id: number;
  actor: string;
  action: string;
  details: string;
  at: string;
};

let sessionController = new AbortController();
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public fieldErrors: Record<string, string[]> = {},
  ) {
    super(message);
  }
}
export function resetApiSession() {
  sessionController.abort();
  sessionController = new AbortController();
}
export const sessionExpiredMessage =
  "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại";

/** "Policy.CardTestingCount", "$.amount", "Transaction.UserId" → "cardTestingCount" / "amount" / "userId". */
export function normalizeFieldKey(key: string): string {
  const last =
    key
      .replace(/^\$\.?/, "")
      .split(".")
      .pop() ?? key;
  const clean = last.replace(/\[\d+\]$/, "");
  return clean ? clean[0].toLowerCase() + clean.slice(1) : key;
}

function readFieldErrors(raw: unknown): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  if (!raw || typeof raw !== "object") return result;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const messages = (Array.isArray(value) ? value : [value])
      .filter((m) => m != null && String(m).trim())
      .map(String);
    if (!messages.length) continue;
    const field = normalizeFieldKey(key);
    result[field] = [...(result[field] ?? []), ...messages];
  }
  return result;
}

async function errorFromResponse(res: Response): Promise<ApiError> {
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    title?: string;
    code?: string;
    errors?: unknown;
  };
  const fieldErrors = readFieldErrors(data.errors);
  const messages = Object.values(fieldErrors).flat();
  let message = data.error;
  if (!message && messages.length)
    message = `Dữ liệu chưa hợp lệ: ${messages.slice(0, 3).join("; ")}${messages.length > 3 ? ` (và ${messages.length - 3} lỗi khác)` : ""}`;
  if (!message && res.status === 400) message = "Dữ liệu chưa hợp lệ.";
  if (!message && res.status === 401) message = sessionExpiredMessage;
  if (!message && res.status === 403)
    message = "Tài khoản không có quyền thực hiện thao tác này.";
  if (!message && res.status === 404) message = "Không tìm thấy dữ liệu.";
  if (!message && data.title) message = data.title;
  return new ApiError(
    message || `Yêu cầu thất bại (mã ${res.status})`,
    res.status,
    data.code ?? (messages.length ? "VALIDATION_FAILED" : undefined),
    fieldErrors,
  );
}

async function request(
  path: string,
  options: RequestInit = {},
): Promise<Response> {
  const token = sessionStorage.getItem("fs-token");
  const signal = options.signal
    ? AbortSignal.any([sessionController.signal, options.signal])
    : sessionController.signal;
  const res = await fetch("/api" + path, {
    ...options,
    signal,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...options.headers,
    },
  });
  if (
    res.status === 401 &&
    path !== "/auth/login" &&
    token === sessionStorage.getItem("fs-token")
  ) {
    sessionStorage.removeItem("fs-token");
    window.dispatchEvent(
      new CustomEvent("fs-logout", { detail: { reason: "expired" } }),
    );
  }
  if (!res.ok) throw await errorFromResponse(res);
  return res;
}

export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const res = await request(path, options);
  return res.json();
}

/** Tải file (CSV…) với cùng xác thực, xử lý 401 và lỗi như api(). */
export async function apiBlob(
  path: string,
  options: RequestInit = {},
): Promise<{ blob: Blob; filename: string | null }> {
  const res = await request(path, options);
  const disposition = res.headers.get("Content-Disposition") ?? "";
  const match =
    /filename\*=UTF-8''([^;]+)/i.exec(disposition) ??
    /filename="?([^";]+)"?/i.exec(disposition);
  let filename: string | null = null;
  if (match) {
    try {
      filename = decodeURIComponent(match[1]);
    } catch {
      filename = match[1];
    }
  }
  return { blob: await res.blob(), filename };
}

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const post = <T>(path: string, body: unknown) =>
  api<T>(path, { method: "POST", body: JSON.stringify(body) });

/** Định dạng tiền theo đúng loại tiền của bản ghi (USD mặc định; dữ liệu cũ có thể là VND). */
export const money = (v: number, currency = "USD") => {
  const code = (currency || "USD").toUpperCase();
  try {
    return new Intl.NumberFormat(code === "VND" ? "vi-VN" : "en-US", {
      style: "currency",
      currency: code,
      maximumFractionDigits: code === "VND" ? 0 : 2,
    }).format(v);
  } catch {
    return `${v.toLocaleString("vi-VN")} ${code}`;
  }
};
export const percent = (v: number) => Math.round(v * 100) + "%";
/** Số thập phân kiểu Việt Nam, mặc định 3 chữ số (điểm AI, ngưỡng, chỉ số mô hình). */
export const decimal = (v: number | null | undefined, digits = 3) =>
  v == null || !Number.isFinite(v)
    ? "—"
    : v.toLocaleString("vi-VN", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });
export const localDateTime = (value: string | null | undefined) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("vi-VN");
};
