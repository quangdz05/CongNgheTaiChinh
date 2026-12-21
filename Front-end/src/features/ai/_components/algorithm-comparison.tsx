import { useCallback, useEffect, useState } from "react";
import { Empty, RefreshButton } from "../../../components/common";
import { decimal, localDateTime } from "../../../shared/services/api";
import { datasetSourceLabel } from "../_schema/schema";
import {
  getAlgorithmComparison,
  type AlgorithmComparison,
  type CardComparison,
  type CardComparisonResult,
  type Stat,
  type UlbComparison,
} from "../_services/services";

const generateCommand = String.raw`.venv\Scripts\python.exe ai-service\compare_card.py`;
const ulbCommand = String.raw`.venv\Scripts\python.exe ai-service\compare_ulb.py`;

/** Chỉ số hiển thị trong bảng so sánh thẻ; lowerIsBetter cho Brier. */
const cardMetrics: { key: string; label: string; title: string }[] = [
  {
    key: "prAuc",
    label: "PR-AUC",
    title: "Diện tích dưới đường Precision–Recall (chỉ số chính)",
  },
  { key: "f1", label: "F1", title: "Trung bình điều hoà precision và recall" },
  { key: "recall", label: "Recall", title: "Tỷ lệ gian lận bắt được" },
  {
    key: "precision",
    label: "Precision",
    title: "Tỷ lệ gắn cờ đúng là gian lận",
  },
  {
    key: "accuracy",
    label: "Accuracy",
    title: "Tỷ lệ dự đoán đúng — dễ gây hiểu nhầm khi dữ liệu mất cân bằng",
  },
  {
    key: "balancedAccuracy",
    label: "Balanced acc.",
    title: "Trung bình recall của hai lớp",
  },
  {
    key: "brier",
    label: "Brier",
    title: "Sai số bình phương của điểm (thấp hơn là tốt hơn)",
  },
  {
    key: "reviewRate",
    label: "Tỷ lệ cần kiểm tra",
    title: "Tỷ lệ giao dịch bị gắn cờ — khối lượng việc cho analyst",
  },
];
const ulbMetrics: { key: string; label: string }[] = [
  { key: "prAuc", label: "PR-AUC" },
  { key: "f1", label: "F1" },
  { key: "recall", label: "Recall" },
  { key: "precision", label: "Precision" },
  { key: "rocAuc", label: "ROC-AUC" },
  { key: "reviewRate", label: "Tỷ lệ cần kiểm tra" },
  { key: "fraudAmountRecall", label: "Tiền gian lận bắt được" },
];

function MeanStd({ stat, showMin }: { stat?: Stat; showMin?: boolean }) {
  if (!stat) return <span className="muted">—</span>;
  return (
    <span className="mean-std">
      {decimal(stat.mean)}
      <small> ± {decimal(stat.std)}</small>
      {showMin && stat.min != null && (
        <small className="stat-min">min {decimal(stat.min)}</small>
      )}
    </span>
  );
}
const interval = (pair?: [number, number]) =>
  pair ? `${decimal(pair[0])} – ${decimal(pair[1])}` : "—";

function sortByRank(results: CardComparisonResult[]) {
  return [...results].sort(
    (a, b) =>
      (a.rank ?? Number.MAX_SAFE_INTEGER) -
        (b.rank ?? Number.MAX_SAFE_INTEGER) ||
      (b.summary.prAuc?.mean ?? 0) - (a.summary.prAuc?.mean ?? 0),
  );
}

/** Biểu đồ cột ngang PR-AUC trung bình, thanh sai số ±1 độ lệch chuẩn giữa các seed dữ liệu. */
function PrAucChart({
  results,
  recommended,
}: {
  results: CardComparisonResult[];
  recommended?: string;
}) {
  const rows = results.filter((r) => r.summary.prAuc);
  if (!rows.length) return null;
  const pct = (v: number) => `${Math.min(100, Math.max(0, v * 100))}%`;
  return (
    <figure className="algo-chart">
      <figcaption>
        PR-AUC trung bình trên các seed dữ liệu (thanh mảnh = ± 1 độ lệch
        chuẩn). Thang 0 – 1, càng dài càng tốt.
      </figcaption>
      <ul
        role="img"
        aria-label={`Biểu đồ PR-AUC: ${rows
          .map(
            (r) =>
              `${r.name} ${decimal(r.summary.prAuc!.mean)} ± ${decimal(r.summary.prAuc!.std)}`,
          )
          .join("; ")}`}
      >
        {rows.map((r) => {
          const s = r.summary.prAuc!;
          const baseline = r.kind === "baseline";
          const label = `${r.name}: PR-AUC ${decimal(s.mean)} ± ${decimal(s.std)}`;
          return (
            <li key={r.name} title={label}>
              <span className="algo-chart-name">
                {r.name}
                {baseline && <small> (mốc so sánh)</small>}
                {r.name === recommended && <small> ★ đề xuất</small>}
              </span>
              <span className="algo-chart-track" aria-hidden="true">
                <span
                  className={
                    "algo-chart-bar" +
                    (baseline ? " is-baseline" : "") +
                    (r.name === recommended ? " is-recommended" : "")
                  }
                  style={{ width: pct(s.mean) }}
                />
                {s.std > 0 && (
                  <span
                    className="algo-chart-error"
                    style={{
                      left: pct(s.mean - s.std),
                      width: `calc(${pct(Math.min(1, s.mean + s.std))} - ${pct(s.mean - s.std)})`,
                    }}
                  />
                )}
              </span>
              <span className="algo-chart-value">
                {decimal(s.mean)} <small>± {decimal(s.std)}</small>
              </span>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

function CardSection({ card }: { card: CardComparison }) {
  const rows = sortByRank(card.results ?? []);
  const recommended = card.selection?.recommended;
  return (
    <section className="panel workspace-panel algo-section">
      <div className="panel-heading">
        <div>
          <h2>So sánh thuật toán trên giao dịch thẻ (schema 2)</h2>
          <p>
            Nguồn: {datasetSourceLabel(card.source)} ·{" "}
            {card.dataSeeds?.length ?? "—"} seed dữ liệu
            {card.samplesPerSeed
              ? ` × ${card.samplesPerSeed.toLocaleString("vi-VN")} giao dịch`
              : ""}{" "}
            · Tạo lúc {localDateTime(card.generatedAt)}
          </p>
        </div>
      </div>
      {recommended && (
        <div className="algo-recommendation" role="note">
          <small>Thuật toán đề xuất</small>
          <strong>{recommended}</strong>
          {card.selection?.reason && <p>{card.selection.reason}</p>}
          {card.selection?.rule && (
            <p className="helper">Quy tắc chọn: {card.selection.rule}</p>
          )}
        </div>
      )}
      <div className="notice algo-accuracy-note">
        <p>
          <strong>Vì sao không chọn theo accuracy?</strong> Gian lận chỉ chiếm
          vài phần trăm giao dịch, nên mốc “Luôn hợp lệ” không bắt được gian lận
          nào mà accuracy vẫn rất cao. Độ ổn định và tin cậy được đánh giá bằng
          PR-AUC và F1 trung bình, cùng độ lệch chuẩn giữa các seed dữ liệu
          (lệch càng nhỏ càng ổn định) và khoảng tin cậy bootstrap 95%.
        </p>
      </div>
      <PrAucChart results={rows} recommended={recommended} />
      <div className="table-scroll">
        <table className="algo-table">
          <caption className="sr-only">
            Bảng so sánh thuật toán và mốc so sánh, sắp theo hạng; mỗi ô là
            trung bình ± độ lệch chuẩn qua các seed dữ liệu
          </caption>
          <thead>
            <tr>
              <th scope="col">Hạng</th>
              <th scope="col">Thuật toán</th>
              <th scope="col" title="Điểm ổn định (cao hơn là ổn định hơn)">
                Ổn định
              </th>
              {cardMetrics.map((m) => (
                <th scope="col" key={m.key} title={m.title}>
                  {m.label}
                </th>
              ))}
              <th scope="col" title="Khoảng tin cậy bootstrap 95% của PR-AUC">
                PR-AUC 95% CI
              </th>
              <th scope="col" title="Khoảng tin cậy bootstrap 95% của F1">
                F1 95% CI
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.name}
                className={r.name === recommended ? "is-recommended" : ""}
              >
                <td>{r.rank ?? "—"}</td>
                <th scope="row">
                  <strong>{r.name}</strong>
                  {r.kind === "baseline" ? (
                    <span className="chip">Mốc so sánh</span>
                  ) : (
                    r.name === recommended && (
                      <span className="chip chip-ok">Đề xuất</span>
                    )
                  )}
                  {r.description && <small>{r.description}</small>}
                </th>
                <td>{decimal(r.stabilityScore)}</td>
                {cardMetrics.map((m) => (
                  <td key={m.key}>
                    <MeanStd
                      stat={r.summary[m.key]}
                      showMin={m.key === "prAuc" || m.key === "f1"}
                    />
                  </td>
                ))}
                <td>{interval(r.bootstrap?.prAuc95)}</td>
                <td>{interval(r.bootstrap?.f195)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details className="ai-explanation">
        <summary>Quy trình đánh giá và giới hạn</summary>
        {card.protocol && <p className="helper">{card.protocol}</p>}
        {!!card.limitations?.length && (
          <ul className="helper">
            {card.limitations.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        )}
        {card.runtime && (
          <p className="helper">
            Môi trường:{" "}
            {Object.entries(card.runtime)
              .map(([k, v]) => `${k} ${v}`)
              .join(" · ")}
          </p>
        )}
      </details>
    </section>
  );
}

function UlbSection({ ulb }: { ulb: UlbComparison }) {
  const rows = [...(ulb.results ?? [])].sort(
    (a, b) => (b.summary.prAuc?.mean ?? 0) - (a.summary.prAuc?.mean ?? 0),
  );
  return (
    <section className="panel workspace-panel algo-section">
      <div className="panel-heading">
        <div>
          <h2>Tham khảo: so sánh trên dữ liệu thực ULB</h2>
          <p>
            Thẻ châu Âu 2013, đặc trưng PCA V1–V28 — không dùng cho Hybrid.
            {ulb.best?.name && (
              <>
                {" "}
                Tốt nhất theo PR-AUC trung bình:{" "}
                <strong>{ulb.best.name}</strong>.
              </>
            )}
          </p>
        </div>
      </div>
      <div className="table-scroll">
        <table className="algo-table">
          <caption className="sr-only">
            So sánh thuật toán trên ULB; trung bình ± độ lệch chuẩn qua các seed
          </caption>
          <thead>
            <tr>
              <th scope="col">Thuật toán</th>
              {ulbMetrics.map((m) => (
                <th scope="col" key={m.key}>
                  {m.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.name}
                className={r.name === ulb.best?.name ? "is-recommended" : ""}
              >
                <th scope="row">
                  <strong>{r.name}</strong>
                  {r.name === ulb.best?.name && (
                    <span className="chip chip-ok">Tốt nhất</span>
                  )}
                </th>
                {ulbMetrics.map((m) => (
                  <td key={m.key}>
                    <MeanStd stat={r.summary[m.key]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!!ulb.limitations?.length && (
        <details className="ai-explanation">
          <summary>Giới hạn</summary>
          <ul className="helper">
            {ulb.limitations.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

export function AlgorithmComparisonPanel() {
  const [data, setData] = useState<AlgorithmComparison | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((n) => n + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    getAlgorithmComparison(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((e: Error) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [revision]);
  return (
    <div className="algo-comparison">
      <div className="algo-toolbar">
        <p className="helper">
          So sánh nhiều thuật toán với cùng quy trình (chia theo thời gian,
          ngưỡng chọn trên validation, lặp nhiều seed dữ liệu) để chọn mô hình
          có kết quả ổn định, đáng tin cậy nhất.
        </p>
        <RefreshButton loading={loading} onClick={reload} />
      </div>
      {error && (
        <div className="error" role="alert">
          Không tải được kết quả so sánh: {error}
        </div>
      )}
      {loading && !data && (
        <p role="status" className="empty">
          Đang tải kết quả so sánh…
        </p>
      )}
      {!loading && !error && data && !data.card && !data.ulb && (
        <Empty
          text="Chưa có kết quả so sánh thuật toán"
          detail={`Chạy lệnh ${generateCommand} từ thư mục gốc dự án (và tùy chọn ${ulbCommand} cho ULB), rồi bấm Làm mới.`}
        />
      )}
      {data?.card ? (
        <CardSection card={data.card} />
      ) : (
        data?.ulb && (
          <p className="notice">
            Chưa có so sánh trên giao dịch thẻ. Chạy{" "}
            <code>{generateCommand}</code> để tạo.
          </p>
        )
      )}
      {data?.ulb && <UlbSection ulb={data.ulb} />}
    </div>
  );
}
