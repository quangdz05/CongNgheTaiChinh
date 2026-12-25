import { useCallback, useEffect, useState } from "react";
import { Empty, RefreshButton } from "../../../components/common";
import {
  api,
  localDateTime,
  percent,
  riskGroups,
} from "../../../shared/services/api";

export type RuleEffectivenessRow = {
  code: string;
  title: string;
  group: string;
  source: string;
  reviewTriggers: number;
  observeTriggers: number;
  triggerRate: number;
  fraud: number;
  legitimate: number;
  unclear: number;
  open: number;
  precision: number | null;
  precisionLow: number | null;
  precisionHigh: number | null;
  soleCatches: number;
  fraudShare: number | null;
  observedFraud: number;
  assessment: string;
};
export type RuleEffectivenessReport = {
  days: number;
  generatedAt: string;
  minConcluded: number;
  evaluations: number;
  reviewDecisions: number;
  confirmedFraud: number;
  missedFraud: number;
  concludedLegitimate: number;
  unclear: number;
  rules: RuleEffectivenessRow[];
};

const assessments: Record<
  string,
  { label: string; tone: string; hint: string }
> = {
  InsufficientData: {
    label: "Chưa đủ mẫu",
    tone: "neutral",
    hint: "Cần thêm cảnh báo có kết luận gian lận/hợp lệ trước khi đánh giá.",
  },
  LowPrecision: {
    label: "Báo nhầm nhiều",
    tone: "bad",
    hint: "Kể cả ước lượng lạc quan, precision vẫn dưới 10%: cân nhắc nới ngưỡng hoặc hạ xuống chỉ theo dõi.",
  },
  NoUniqueCatch: {
    label: "Không bắt riêng",
    tone: "warn",
    hint: "Mọi gian lận luật này bắt đều có luật khác bắt; cân nhắc gộp hoặc nới ngưỡng.",
  },
  Effective: {
    label: "Hiệu quả",
    tone: "good",
    hint: "Precision ≥ 30% ngay cả với ước lượng thận trọng: nên giữ.",
  },
  Inconclusive: {
    label: "Chưa rõ ràng",
    tone: "warn",
    hint: "Đủ mẫu nhưng khoảng tin cậy còn rộng; tiếp tục theo dõi.",
  },
};
const sourceLabels: Record<string, string> = {
  rule: "Luật",
  watchlist: "Danh sách chặn",
  model: "AI",
};
const ratio = (v: number | null) => (v == null ? "—" : percent(v));

/** Hiệu quả từng luật: đo bằng kết luận cảnh báo đã đóng. Chỉ hỗ trợ quyết định, không tự sửa luật. */
export function RuleEffectiveness() {
  const [days, setDays] = useState(90),
    [report, setReport] = useState<RuleEffectivenessReport | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const load = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError("");
      try {
        const result = await api<RuleEffectivenessReport>(
          `/rules/effectiveness?days=${days}`,
          { signal },
        );
        if (!signal?.aborted) setReport(result);
      } catch (e) {
        if (!signal?.aborted) setError((e as Error).message);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [days],
  );
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);
  return (
    <section className="panel effectiveness-panel">
      <div className="panel-heading">
        <div>
          <h2>Hiệu quả theo từng luật</h2>
          <p>
            Đo bằng kết luận của cảnh báo đã đóng (áp dụng cho cả case).
            Precision = gian lận / (gian lận + hợp lệ); “Chưa rõ” đếm riêng.
          </p>
        </div>
        <RefreshButton
          loading={loading}
          label="Làm mới"
          onClick={() => load()}
        />
      </div>
      <div className="effectiveness-body">
        <label className="effectiveness-window">
          Khoảng thời gian (theo thời điểm giao dịch)
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          >
            <option value={30}>30 ngày</option>
            <option value={90}>90 ngày</option>
            <option value={365}>365 ngày</option>
            <option value={0}>Toàn bộ</option>
          </select>
        </label>
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        {report && (
          <dl className="detail-facts">
            <div>
              <dt>Giao dịch đánh giá</dt>
              <dd>{report.evaluations.toLocaleString("vi-VN")}</dd>
            </div>
            <div>
              <dt>Cần kiểm tra</dt>
              <dd>{report.reviewDecisions.toLocaleString("vi-VN")}</dd>
            </div>
            <div>
              <dt>Gian lận đã xác nhận</dt>
              <dd>
                {report.confirmedFraud} ({report.missedFraud} lọt qua ALLOW)
              </dd>
            </div>
            <div>
              <dt>Hợp lệ / chưa rõ</dt>
              <dd>
                {report.concludedLegitimate} / {report.unclear}
              </dd>
            </div>
          </dl>
        )}
      </div>
      {report && report.rules.length > 0 && (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Luật / dấu hiệu</th>
                <th scope="col">Gắn cờ kiểm tra</th>
                <th scope="col">Gian lận · hợp lệ · chưa rõ · đang mở</th>
                <th scope="col">Precision (KTC 95%)</th>
                <th scope="col">Bắt riêng</th>
                <th scope="col">Phần gian lận bắt được</th>
                <th scope="col">Chỉ theo dõi</th>
                <th scope="col">Đánh giá</th>
              </tr>
            </thead>
            <tbody>
              {report.rules.map((r) => {
                const a = assessments[r.assessment] ?? {
                  label: r.assessment,
                  tone: "neutral",
                  hint: "",
                };
                return (
                  <tr key={r.code}>
                    <td>
                      <strong>{r.title}</strong>
                      <small>
                        {r.code} · {sourceLabels[r.source] ?? r.source} ·{" "}
                        {riskGroups[r.group] ?? r.group}
                      </small>
                    </td>
                    <td>
                      <strong>{r.reviewTriggers}</strong>
                      <small>{percent(r.triggerRate)} giao dịch</small>
                    </td>
                    <td>
                      {r.fraud} · {r.legitimate} · {r.unclear} · {r.open}
                    </td>
                    <td>
                      <strong>{ratio(r.precision)}</strong>
                      {r.precision != null && (
                        <small>
                          {ratio(r.precisionLow)}–{ratio(r.precisionHigh)} ·{" "}
                          {r.fraud + r.legitimate} mẫu
                        </small>
                      )}
                    </td>
                    <td>{r.soleCatches}</td>
                    <td>{ratio(r.fraudShare)}</td>
                    <td>
                      {r.observeTriggers}
                      {r.observedFraud > 0 && (
                        <small>{r.observedFraud} là gian lận</small>
                      )}
                    </td>
                    <td>
                      <span
                        className={`effectiveness-badge is-${a.tone}`}
                        title={a.hint}
                      >
                        {a.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {!loading && !error && report && !report.rules.length && (
        <Empty
          text="Chưa có dấu hiệu nào trong khoảng thời gian này"
          detail="Bảng tính từ các giao dịch đánh giá bằng phân nhóm dấu hiệu."
        />
      )}
      {report && (
        <details className="effectiveness-body effectiveness-help">
          <summary>Cách đọc bảng</summary>
          <ul>
            <li>
              <strong>Bắt riêng</strong>: số vụ gian lận chỉ luật này yêu cầu
              kiểm tra. Bằng 0 nghĩa là bỏ luật vẫn không mất vụ nào đã xác
              nhận.
            </li>
            <li>
              <strong>Phần gian lận bắt được</strong>: tỷ lệ trên toàn bộ gian
              lận đã xác nhận, kể cả vụ lọt qua phát hiện nhờ báo cáo gian lận.
            </li>
            <li>
              <strong>Chỉ theo dõi</strong>: số lần dấu hiệu xuất hiện ở mức
              theo dõi; nếu nhiều trong đó là gian lận, cân nhắc nâng lên cần
              kiểm tra.
            </li>
            <li>
              Đánh giá chỉ đưa ra khi có từ {report.minConcluded} cảnh báo kết
              luận gian lận/hợp lệ, dựa trên khoảng tin cậy Wilson 95%. Mốc 10%
              và 30% là quy ước hỗ trợ xem xét, quyết định sửa luật vẫn thuộc
              Admin.
            </li>
            <li>
              Hạn chế: chỉ giao dịch có cảnh báo mới có kết luận; gian lận chưa
              bị báo cáo thì không đếm được. Tính lúc{" "}
              {localDateTime(report.generatedAt)}.
            </li>
          </ul>
        </details>
      )}
    </section>
  );
}
