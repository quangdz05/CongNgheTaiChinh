import { useEffect, useRef, useState } from "react";
import {
  Badge,
  DecisionBadge,
  Empty,
  aiStatusLabel,
} from "../../../components/common";
import {
  api,
  decimal,
  localDateTime,
  money,
  percent,
  type ModelMetrics,
  type TransactionSummary,
} from "../../../shared/services/api";
import {
  datasetSourceLabel,
  featureSchemaVersion,
  thresholdMethodLabel,
} from "../_schema/schema";
import { compareTransaction, type Comparison } from "../_services/services";
import { AiAssessmentSummary } from "./ai-assessment";
import { AlgorithmComparisonPanel } from "./algorithm-comparison";
import { HybridModelSelector, RealDataModel } from "./ai-workspace";
import { ConfusionMatrix, metricColumns } from "./model-report";
import { PersonalDatasets } from "./personal-datasets";

type TabKey = "native" | "algorithms" | "datasets" | "real";
const tabs: readonly (readonly [TabKey, string])[] = [
  ["native", "AI giao dịch thẻ"],
  ["algorithms", "So sánh thuật toán"],
  ["datasets", "Bộ dữ liệu của tôi"],
  ["real", "Dữ liệu thực ULB"],
];

/** Các chỉ số mới (tùy chọn) trong metrics.json: thuật toán, bootstrap, mốc luật, độ ổn định seed, Brier. */
function ExtraMetrics({ metrics }: { metrics: ModelMetrics }) {
  const { bootstrap, rulesBaseline, seedStability } = metrics;
  if (
    !metrics.algorithm &&
    !bootstrap &&
    !rulesBaseline &&
    !seedStability &&
    metrics.brier == null
  )
    return null;
  const range = (pair?: [number, number]) =>
    pair ? `${decimal(pair[0])} – ${decimal(pair[1])}` : "—";
  return (
    <dl className="extra-metrics">
      {metrics.algorithm && (
        <div>
          <dt>Thuật toán</dt>
          <dd>{metrics.algorithm}</dd>
        </div>
      )}
      {metrics.brier != null && (
        <div>
          <dt title="Sai số bình phương của điểm; thấp hơn là tốt hơn">
            Brier (test)
          </dt>
          <dd>{decimal(metrics.brier)}</dd>
        </div>
      )}
      {bootstrap && (
        <div>
          <dt>Bootstrap 95% ({bootstrap.rounds ?? "—"} lần)</dt>
          <dd>
            PR-AUC {range(bootstrap.prAuc95)} · F1 {range(bootstrap.f195)}
          </dd>
        </div>
      )}
      {seedStability && (
        <div>
          <dt>
            Độ ổn định qua {seedStability.seeds?.length ?? "—"} seed dữ liệu
          </dt>
          <dd>
            PR-AUC {decimal(seedStability.prAuc?.mean)} ±{" "}
            {decimal(seedStability.prAuc?.std)} · F1{" "}
            {decimal(seedStability.f1?.mean)} ± {decimal(seedStability.f1?.std)}{" "}
            · Ngưỡng {decimal(seedStability.threshold?.mean)} ±{" "}
            {decimal(seedStability.threshold?.std)}
          </dd>
        </div>
      )}
      {rulesBaseline && (
        <div>
          <dt>Mốc so sánh: chỉ dùng luật mặc định</dt>
          <dd>
            Precision {decimal(rulesBaseline.precision)} · Recall{" "}
            {decimal(rulesBaseline.recall)} · F1 {decimal(rulesBaseline.f1)} ·
            PR-AUC {decimal(rulesBaseline.prAuc)} · Tỷ lệ cần kiểm tra{" "}
            {rulesBaseline.reviewRate == null
              ? "—"
              : percent(rulesBaseline.reviewRate)}
          </dd>
        </div>
      )}
    </dl>
  );
}

export function AiPanel({
  status: initialStatus,
  metrics: initialMetrics,
  rows,
}: {
  status: string;
  metrics: ModelMetrics | null;
  rows: TransactionSummary[];
}) {
  const [tab, setTab] = useState<TabKey>("native");
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [modelRevision, setModelRevision] = useState(0);
  const [currentModel, setCurrentModel] = useState<{
    status: string;
    metrics: ModelMetrics | null;
  } | null>(null);
  const status = currentModel?.status ?? initialStatus;
  const metrics = currentModel ? currentModel.metrics : initialMetrics;
  useEffect(() => {
    if (tab !== "native") return;
    const controller = new AbortController();
    setCurrentModel({ status: "Loading", metrics: null });
    Promise.all([
      api<{ status: string }>("/ai/status", { signal: controller.signal }),
      api<ModelMetrics>("/ai/metrics", { signal: controller.signal }),
    ])
      .then(([s, m]) => {
        if (!controller.signal.aborted)
          setCurrentModel({ status: s.status, metrics: m });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setCurrentModel({ status: "Unavailable", metrics: null });
      });
    return () => controller.abort();
  }, [tab, modelRevision]);
  const [id, setId] = useState(""),
    [comparison, setComparison] = useState<Comparison | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <>
      <HybridModelSelector onApplied={() => setModelRevision((r) => r + 1)} />
      <div
        className="workspace-tabs"
        role="tablist"
        aria-label="Mô hình và dữ liệu AI"
      >
        {tabs.map(([key, label], index) => (
          <button
            key={key}
            ref={(el) => {
              tabRefs.current[index] = el;
            }}
            id={`ai-tab-${key}`}
            role="tab"
            aria-selected={tab === key}
            aria-controls={`ai-panel-${key}`}
            tabIndex={tab === key ? 0 : -1}
            className={tab === key ? "active" : ""}
            onClick={() => setTab(key)}
            onKeyDown={(e) => {
              const next =
                e.key === "ArrowRight"
                  ? (index + 1) % tabs.length
                  : e.key === "ArrowLeft"
                    ? (index + tabs.length - 1) % tabs.length
                    : e.key === "Home"
                      ? 0
                      : e.key === "End"
                        ? tabs.length - 1
                        : null;
              if (next == null) return;
              e.preventDefault();
              setTab(tabs[next][0]);
              tabRefs.current[next]?.focus();
              tabRefs.current[next]?.scrollIntoView({
                block: "nearest",
                inline: "nearest",
              });
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {tabs
        .filter(([key]) => key !== tab)
        .map(([key]) => (
          <div
            key={key}
            hidden
            id={`ai-panel-${key}`}
            role="tabpanel"
            aria-labelledby={`ai-tab-${key}`}
          />
        ))}
      <div
        id={`ai-panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`ai-tab-${tab}`}
        tabIndex={0}
      >
        {tab === "real" ? (
          <RealDataModel />
        ) : tab === "algorithms" ? (
          <AlgorithmComparisonPanel />
        ) : tab === "datasets" ? (
          <PersonalDatasets />
        ) : (
          <div className="ai-layout">
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>Mô hình giao dịch thẻ</h2>
                  <p>
                    Mô hình riêng dùng 17 đặc trưng thẻ (feature schema{" "}
                    {metrics?.featureSchemaVersion ?? featureSchemaVersion}),
                    không phải mô hình ULB.
                  </p>
                </div>
                <Badge
                  value={status === "Ready" ? "ready" : "offline"}
                  label={`AI: ${aiStatusLabel(status)}`}
                />
              </div>
              {metrics ? (
                <>
                  <div className="model-meta">
                    <strong>{metrics.modelVersion}</strong>
                    <span>{datasetSourceLabel(metrics.datasetSource)}</span>
                    <span>
                      Huấn luyện lúc {localDateTime(metrics.trainedAt)}
                    </span>
                  </div>
                  {metrics.featureSchemaVersion &&
                    metrics.featureSchemaVersion !== featureSchemaVersion && (
                      <p className="notice">
                        Mô hình dùng feature schema{" "}
                        {metrics.featureSchemaVersion}, khác schema{" "}
                        {featureSchemaVersion} của giao dịch thẻ hiện tại.
                      </p>
                    )}
                  {metrics.datasetSource === "synthetic" && (
                    <p className="helper">
                      Dữ liệu mô phỏng: số liệu không đại diện hiệu quả thực tế.
                    </p>
                  )}
                  <div className="metric-grid">
                    {metricColumns.map(([k, label]) => (
                      <div key={k}>
                        <small>{label}</small>
                        <strong>{decimal(metrics.testMetrics?.[k])}</strong>
                      </div>
                    ))}
                  </div>
                  <ExtraMetrics metrics={metrics} />
                  <h3>Ma trận nhầm lẫn trên tập test</h3>
                  <ConfusionMatrix
                    matrix={metrics.testMetrics?.confusionMatrix}
                  />
                  <details className="ai-explanation">
                    <summary>Giải thích</summary>
                    <p className="helper">
                      Train / validation / test:{" "}
                      {metrics.split?.train?.toLocaleString("vi-VN")} /{" "}
                      {metrics.split?.validation?.toLocaleString("vi-VN")} /{" "}
                      {metrics.split?.test?.toLocaleString("vi-VN")}. Ngưỡng
                      chọn trên validation:{" "}
                      {decimal(metrics.validationMetrics?.threshold)} (
                      {metrics.thresholdSelection?.method
                        ? thresholdMethodLabel(
                            `validation_f1_${metrics.thresholdSelection.method}`,
                          )
                        : "tối đa F1"}
                      ). Hybrid yêu cầu kiểm tra khi luật HOẶC AI vượt ngưỡng
                      của chính mô hình, không trộn điểm.
                    </p>
                  </details>
                </>
              ) : (
                <Empty
                  text="Chưa có mô hình sẵn sàng"
                  detail="Huấn luyện bằng ai-service/train.py, sau đó khởi động AI API. Chế độ chỉ dùng luật (RulesOnly) vẫn hoạt động."
                />
              )}
            </section>
            <section className="panel compare-panel">
              <div className="panel-heading">
                <div>
                  <h2>So sánh trên cùng giao dịch</h2>
                  <p>Dùng đặc trưng đã lưu, không thêm dữ liệu vào lịch sử.</p>
                </div>
              </div>
              <select
                aria-label="Giao dịch để so sánh"
                value={id}
                disabled={busy}
                onChange={(e) => {
                  setId(e.target.value);
                  setComparison(null);
                }}
              >
                <option value="">Chọn giao dịch</option>
                {rows.map((t) => (
                  <option value={t.id} key={t.id}>
                    {t.userId} · {money(t.amount, t.currency)}
                  </option>
                ))}
              </select>
              <button
                className="button primary wide"
                disabled={!id || busy}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    setComparison(await compareTransaction(id));
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? "Đang so sánh…" : "So sánh luật và AI"}
              </button>
              {error && (
                <div className="error" role="alert">
                  {error}
                </div>
              )}
              {comparison && (
                <div className="compare-result" aria-live="polite">
                  {comparison.aiStatus === "SchemaMismatch" && (
                    <p className="notice">
                      {comparison.message ||
                        "Giao dịch được đánh giá bằng feature schema cũ/không phải USD; không thể chấm lại bằng mô hình hiện tại."}
                    </p>
                  )}
                  <p>
                    Luật:{" "}
                    <strong>
                      {comparison.analysisStrategy === "RiskSignals"
                        ? "Theo dấu hiệu đã lưu"
                        : "Điểm luật lịch sử: " +
                          percent(comparison.ruleScore ?? 0)}
                    </strong>{" "}
                    ·{" "}
                    {comparison.ruleDecision ? (
                      <DecisionBadge value={comparison.ruleDecision} />
                    ) : (
                      "Chỉ đọc lịch sử"
                    )}
                  </p>
                  {comparison.aiAssessment ? (
                    <AiAssessmentSummary assessment={comparison.aiAssessment} />
                  ) : (
                    <p>
                      AI:{" "}
                      <strong>
                        {comparison.aiStatus === "SchemaMismatch"
                          ? "Không chấm lại (khác feature schema/loại tiền)"
                          : comparison.mlScore == null
                            ? "Không khả dụng"
                            : decimal(comparison.mlScore)}
                      </strong>
                    </p>
                  )}
                  {comparison.analysisStrategy === "LegacyScore" &&
                    comparison.historicalDecision && (
                      <p>
                        Kết quả lịch sử:{" "}
                        <DecisionBadge value={comparison.historicalDecision} />{" "}
                        · Điểm cuối đã lưu:{" "}
                        {percent(comparison.historicalFinalScore ?? 0)}
                      </p>
                    )}
                  <p>
                    Hybrid:{" "}
                    <strong>
                      {comparison.analysisStrategy === "RiskSignals"
                        ? "Luật hoặc AI yêu cầu kiểm tra"
                        : comparison.hybridScore == null
                          ? "Chưa đánh giá"
                          : percent(comparison.hybridScore)}
                    </strong>{" "}
                    ·{" "}
                    {comparison.hybridDecision ? (
                      <DecisionBadge value={comparison.hybridDecision} />
                    ) : (
                      "—"
                    )}
                  </p>
                  {comparison.note && <small>{comparison.note}</small>}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </>
  );
}
