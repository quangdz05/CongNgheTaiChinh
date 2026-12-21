import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Clock3,
  ShieldCheck,
} from "lucide-react";
import { Empty, aiStatusLabel } from "../../../components/common";
import {
  evaluationModes,
  money,
  percent,
  type Policy,
} from "../../../shared/services/api";
import type { AlertStats } from "../../alerts/_services/services";
import { channelLabel } from "../../transactions/_schema/schema";
import type { DashboardStats } from "../_services/services";

export type ApiHealth = "checking" | "connected" | "disconnected";
const count = (v: number | null | undefined) =>
  v == null ? "—" : v.toLocaleString("vi-VN");

/** Thanh tỷ lệ gắn cờ (cần kiểm tra/đề xuất chặn) trên tổng của một nhóm. */
function FlaggedRow({
  label,
  total,
  flagged,
}: {
  label: string;
  total: number;
  flagged: number;
}) {
  const rate = total ? flagged / total : 0;
  const text = `${label}: ${count(total)} giao dịch, ${count(flagged)} có cờ kiểm tra (${percent(rate)})`;
  return (
    <li className="breakdown-row" title={text}>
      <span className="breakdown-label">{label}</span>
      <span className="breakdown-track" aria-hidden="true">
        <span style={{ width: `${Math.max(rate * 100, total ? 1 : 0)}%` }} />
      </span>
      <span className="breakdown-value">
        {count(flagged)}/{count(total)} <small>({percent(rate)})</small>
      </span>
      <span className="sr-only">{text}</span>
    </li>
  );
}

export function Overview({
  stats,
  alertStats,
  policy,
  aiStatus,
  apiHealth,
  loading,
  pageDataLoading,
  pageDataError,
}: {
  stats: DashboardStats | null;
  alertStats: AlertStats | null;
  policy: Policy | null;
  aiStatus: string;
  apiHealth: ApiHealth;
  loading: boolean;
  pageDataLoading: boolean;
  pageDataError: boolean;
}) {
  const show = (v: number | null | undefined) => (loading ? "—" : count(v));
  const legacy = stats?.legacyTransactions ?? 0;
  const byChannel = stats?.byChannel ?? [];
  const byThreeDs = stats?.byThreeDs ?? [];
  const detection = loading ? undefined : stats?.detection;
  const maxDaily = Math.max(1, ...(stats?.daily.map((x) => x.total) ?? [1]));
  const kpis = [
    {
      label: "Tổng tiền giao dịch (USD)",
      value: stats ? money(stats.amount, "USD") : "—",
      meta:
        legacy > 0
          ? `${count(legacy)} giao dịch cũ bằng VND không cộng vào tổng USD`
          : "Chỉ tính giao dịch bằng USD",
    },
    {
      label: "Cảnh báo chưa đóng",
      value: show(stats?.pending),
      meta:
        stats?.pendingAmount != null
          ? `Giá trị đang chờ xử lí: ${money(stats.pendingAmount, "USD")}`
          : "Giá trị đang chờ: —",
    },
    {
      label: "Kết luận gian lận / hợp lệ",
      value: `${show(stats?.confirmedFraud)} / ${show(stats?.confirmedLegitimate)}`,
      meta: "Theo kết luận đóng cảnh báo có căn cứ",
    },
    {
      label: "Tỷ lệ cần kiểm tra",
      value:
        stats?.reviewRate != null && !loading ? percent(stats.reviewRate) : "—",
      meta: "(Cần kiểm tra + đề xuất chặn) / tổng giao dịch",
    },
  ];
  return (
    <>
      <div className="stats-grid">
        {[
          {
            label: "Giao dịch đã phân tích",
            value: stats?.total,
            Icon: ArrowLeftRight,
            meta: "Theo lịch sử lưu trữ",
            tone: "blue",
            target: "#/transactions",
          },
          {
            label: "Cho phép",
            value: stats?.allow,
            Icon: CheckCircle2,
            meta: "Chưa có cờ kiểm tra theo chính sách",
            tone: "green",
            target: "#/transactions?decision=ALLOW",
          },
          {
            label: "Cần kiểm tra",
            value: stats?.review,
            Icon: AlertTriangle,
            meta: "Luật hoặc AI gắn cờ",
            tone: "amber",
            target: "#/transactions?decision=REVIEW",
          },
          {
            label: "Cảnh báo đang mở",
            value: alertStats?.openAlerts,
            Icon: Clock3,
            meta: `${alertStats?.overdue ?? "—"} quá hạn xử lí · gồm đang chờ / chuyển cấp`,
            tone: "sky",
            target: "#/alerts",
          },
        ].map((x) => (
          <button
            type="button"
            className={"stat-card " + x.tone}
            key={x.label}
            onClick={() => {
              location.hash = x.target;
            }}
          >
            <div>
              <span>{x.label}</span>
              <span className={"stat-icon " + x.tone} aria-hidden="true">
                <x.Icon size={18} />
              </span>
            </div>
            <strong>{show(x.value)}</strong>
            <small>
              {x.meta} <span aria-hidden="true">→</span>
            </small>
          </button>
        ))}
      </div>
      <div className="kpi-strip">
        {kpis.map((k) => (
          <div className="kpi" key={k.label}>
            <small>{k.label}</small>
            <strong>{k.value}</strong>
            <span>{k.meta}</span>
          </div>
        ))}
      </div>
      <div className="overview-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Giao dịch theo ngày (UTC)</h2>
              <p>10 ngày gần nhất · Tối đa 10.000 bản ghi gần nhất</p>
            </div>
            <span className="subtle">{stats?.daily.length ?? "—"} ngày</span>
          </div>
          {pageDataLoading ? (
            <div className="empty" role="status">
              Đang tải hoạt động…
            </div>
          ) : pageDataError && !stats ? (
            <div className="empty">
              Không tải được hoạt động. Chọn Làm mới để thử lại.
            </div>
          ) : stats?.daily.length ? (
            <div className="chart">
              {stats.daily.slice(-10).map((d) => (
                <div
                  className="chart-column"
                  key={d.date}
                  tabIndex={0}
                  title={`Ngày ${d.date} (UTC): tổng ${d.total} giao dịch, ${d.flagged} có cờ kiểm tra`}
                  aria-label={`Ngày ${d.date} (UTC): tổng ${d.total} giao dịch, ${d.flagged} có cờ kiểm tra`}
                >
                  <div className="chart-value">{d.total}</div>
                  <div
                    className="bar-stack"
                    style={{
                      height: `${Math.max(6, (d.total / maxDaily) * 155)}px`,
                    }}
                  >
                    <div
                      style={{
                        height: `${(d.total ? d.flagged / d.total : 0) * 100}%`,
                      }}
                    />
                  </div>
                  <span>{d.date.slice(5)}</span>
                </div>
              ))}
            </div>
          ) : (
            <Empty
              text="Chưa có hoạt động"
              detail="Tạo dữ liệu mô phỏng hoặc gửi giao dịch đầu tiên."
            />
          )}
          <div className="legend">
            <span>
              <i />
              Tổng giao dịch
            </span>
            <span>
              <i />
              Có cờ kiểm tra
            </span>
          </div>
        </section>
        <section className="panel system-panel">
          <div className="panel-heading">
            <div>
              <h2>Trạng thái hệ thống</h2>
              <p>Các thành phần đang phục vụ</p>
            </div>
            <ShieldCheck size={21} aria-hidden="true" />
          </div>
          <div className="system-row">
            <span>API ASP.NET Core</span>
            <span
              className={`api-health is-${apiHealth}`}
              role="status"
              aria-live="polite"
            >
              <i aria-hidden="true" />
              {apiHealth === "checking"
                ? "Đang kiểm tra…"
                : apiHealth === "connected"
                  ? "Đã kết nối"
                  : "Mất kết nối"}
            </span>
          </div>
          <div className="system-row">
            <span>Bộ luật nghiệp vụ</span>
            <strong>{policy ? `v${policy.version}` : "—"}</strong>
          </div>
          <div className="system-row">
            <span>Chế độ đánh giá</span>
            <strong>
              {policy
                ? (evaluationModes[policy.evaluationMode ?? "RulesOnly"] ??
                  policy.evaluationMode)
                : "—"}
            </strong>
          </div>
          <div className="system-row">
            <span>Dịch vụ AI (chấm điểm)</span>
            <strong
              className={aiStatus === "Ready" ? "text-green" : "text-amber"}
            >
              {aiStatusLabel(aiStatus)}
            </strong>
          </div>
          <div className="system-row">
            <span>Độ trễ lõi trung bình</span>
            <strong>{stats?.averageLatencyMs.toFixed(1) ?? "—"} ms</strong>
          </div>
          <a
            className="legacy-block-link"
            href="#/transactions?decision=BLOCK"
            title="“Đề xuất chặn” chỉ có ở kết quả chấm điểm cũ; không phải gian lận đã xác nhận."
          >
            Đề xuất chặn (lịch sử chấm điểm cũ):{" "}
            {pageDataLoading || pageDataError ? "—" : count(stats?.block)}
          </a>
          <details className="system-explanation">
            <summary>Giải thích</summary>
            <p className="helper">
              “Đề xuất chặn” không phải gian lận đã xác nhận; nhãn gian lận chỉ
              ghi nhận khi đóng cảnh báo có căn cứ. Độ trễ gồm chờ xử lý, chưa
              gồm lưu DB và mạng.
            </p>
          </details>
        </section>
      </div>
      {detection && (
        <section className="panel detection-panel">
          <div className="panel-heading">
            <div>
              <h2>Hiệu quả phát hiện</h2>
              <p>
                Nhãn từ cảnh báo đã đóng là gian lận, gồm gian lận báo cáo sau
                (chargeback, khiếu nại)
              </p>
            </div>
          </div>
          <dl className="detail-facts">
            <div>
              <dt>Recall ước lượng</dt>
              <dd>
                {detection.estimatedRecall == null
                  ? "Chưa có nhãn"
                  : percent(detection.estimatedRecall)}
              </dd>
            </div>
            <div>
              <dt>Gian lận đã xác nhận</dt>
              <dd>{count(detection.confirmedFraud)}</dd>
            </div>
            <div>
              <dt>Bắt được lúc đánh giá</dt>
              <dd>{count(detection.caught)}</dd>
            </div>
            <div>
              <dt>Lọt qua (ALLOW)</dt>
              <dd>{count(detection.missed)}</dd>
            </div>
            <div>
              <dt>Báo cáo gian lận</dt>
              <dd>
                {count(detection.reports.total)} ·{" "}
                {count(detection.reports.onAllow)} trên giao dịch cho phép ·{" "}
                {count(detection.reports.open)} đang điều tra
              </dd>
            </div>
          </dl>
          {detection.shadow.total > 0 ? (
            <>
              <h3>So sánh luật và AI (chế độ shadow)</h3>
              <dl className="detail-facts">
                <div>
                  <dt>Giao dịch shadow / AI trả điểm</dt>
                  <dd>
                    {count(detection.shadow.total)} /{" "}
                    {count(detection.shadow.aiAvailable)}
                  </dd>
                </div>
                <div>
                  <dt>Luật gắn cờ / AI gắn cờ</dt>
                  <dd>
                    {count(detection.shadow.ruleFlagged)} /{" "}
                    {count(detection.shadow.aiFlagged)}
                  </dd>
                </div>
                <div>
                  <dt>Cả hai · chỉ AI · chỉ luật</dt>
                  <dd>
                    {count(detection.shadow.both)} ·{" "}
                    {count(detection.shadow.aiOnly)} ·{" "}
                    {count(detection.shadow.ruleOnly)}
                  </dd>
                </div>
                <div>
                  <dt>Gian lận xác nhận: luật bắt / AI bắt</dt>
                  <dd>
                    {count(detection.shadow.fraudByRules)} /{" "}
                    {count(detection.shadow.fraudByAi)} trên{" "}
                    {count(detection.shadow.confirmedFraud)}
                  </dd>
                </div>
              </dl>
              <p className="helper">
                “Chỉ AI” cho biết Hybrid sẽ tạo thêm bao nhiêu cảnh báo; “AI
                bắt” trên gian lận xác nhận cho biết AI có bắt thêm được gian
                lận mà luật bỏ sót hay không.
              </p>
            </>
          ) : (
            <p className="helper">
              Chưa có giao dịch chạy chế độ shadow. Admin chọn “Luật + AI chạy
              shadow” ở trang Luật nghiệp vụ để thu thập số liệu so sánh trước
              khi bật Hybrid.
            </p>
          )}
          <p className="helper">
            Recall chỉ là ước lượng: gian lận chưa bị báo cáo thì không đếm
            được, và nhãn không đưa vào huấn luyện tự động.
          </p>
        </section>
      )}
      {(!!byChannel.length || !!byThreeDs.length) && (
        <section className="panel breakdown-panel">
          <div className="panel-heading">
            <div>
              <h2>Phân bố theo kênh và 3-D Secure</h2>
              <p>Số giao dịch có cờ kiểm tra trên tổng của từng nhóm</p>
            </div>
          </div>
          <div className="breakdown-grid">
            {!!byChannel.length && (
              <div>
                <h3>Kênh thanh toán</h3>
                <ul>
                  {byChannel.map((c) => (
                    <FlaggedRow
                      key={c.channel}
                      label={channelLabel(c.channel)}
                      total={c.total}
                      flagged={c.flagged}
                    />
                  ))}
                </ul>
              </div>
            )}
            {!!byThreeDs.length && (
              <div>
                <h3>3-D Secure (chỉ giao dịch trực tuyến)</h3>
                <ul>
                  {byThreeDs.map((c) => (
                    <FlaggedRow
                      key={String(c.verified)}
                      label={
                        c.verified
                          ? "Đã xác thực 3-D Secure"
                          : "Chưa xác thực 3-D Secure"
                      }
                      total={c.total}
                      flagged={c.flagged}
                    />
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}
    </>
  );
}
