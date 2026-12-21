import { ArrowUpRight } from "lucide-react";
import { DecisionBadge } from "../../../components/common";
import {
  money,
  percent,
  riskGroups,
  type TransactionSummary,
} from "../../../shared/services/api";
import { CardBadges } from "./card-badges";
export function TransactionTable({
  rows,
  onOpen,
}: {
  rows: TransactionSummary[];
  onOpen: (id: string) => void;
}) {
  return (
    <div className="table-scroll">
      <table>
        <caption className="sr-only">
          Danh sách giao dịch và kết quả phân tích
        </caption>
        <thead>
          <tr>
            <th scope="col">GIAO DỊCH / NGƯỜI DÙNG</th>
            <th scope="col">SỐ TIỀN</th>
            <th scope="col">KÊNH / 3-D SECURE</th>
            <th scope="col">DẤU HIỆU / ĐÁNH GIÁ</th>
            <th scope="col">QUYẾT ĐỊNH</th>
            <th scope="col">THỜI GIAN</th>
            <th scope="col">
              <span className="sr-only">Chi tiết</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr
              key={t.id}
              onClick={(e) => {
                e.currentTarget.focus();
                onOpen(t.id);
              }}
              tabIndex={0}
              aria-label={`Xem chi tiết giao dịch ${t.id}, người dùng ${t.userId}`}
              onKeyDown={(e) => {
                if (
                  e.target === e.currentTarget &&
                  (e.key === "Enter" || e.key === " ")
                ) {
                  e.preventDefault();
                  onOpen(t.id);
                }
              }}
            >
              <td>
                <strong>{t.userId}</strong>
                <small>
                  {t.merchant} · {t.id.slice(0, 8)}
                </small>
              </td>
              <td className="amount">{money(t.amount, t.currency)}</td>
              <td>
                <CardBadges
                  channel={t.channel}
                  threeDsVerified={t.threeDsVerified}
                  merchantCountry={t.merchantCountry}
                  currency={t.currency}
                />
              </td>
              <td>
                {t.analysisStrategy === "RiskSignals" ? (
                  <div className="risk-tags">
                    {[
                      ...new Set(
                        (t.riskFindings ?? [])
                          .filter((f) => f.action === "REVIEW")
                          .map((f) => f.group),
                      ),
                    ].map((g) => (
                      <span className="badge review" key={g}>
                        {riskGroups[g] ?? g}
                      </span>
                    ))}
                    {!(t.riskFindings ?? []).some(
                      (f) => f.action === "REVIEW",
                    ) && <small>Chưa có cờ kiểm tra</small>}
                    {(t.riskFindings ?? []).some(
                      (f) => f.code === "LIMITED_HISTORY",
                    ) && <small>Chưa đủ lịch sử</small>}
                  </div>
                ) : (
                  <>
                    <small>Chấm điểm cũ</small>
                    <span className="score">
                      <span className="score-track">
                        <i
                          className={t.decision.toLowerCase()}
                          style={{
                            width: percent(t.finalScore ?? 0),
                          }}
                        />
                      </span>
                      {percent(t.finalScore ?? 0)}
                    </span>
                  </>
                )}
              </td>
              <td>
                <DecisionBadge value={t.decision} />
              </td>
              <td className="muted">
                {new Date(t.timestamp).toLocaleString("vi-VN")}
              </td>
              <td>
                <button
                  type="button"
                  className="button icon-button"
                  aria-label="Xem chi tiết"
                  title="Xem chi tiết"
                  onClick={(e) => {
                    e.stopPropagation();
                    e.currentTarget.focus();
                    onOpen(t.id);
                  }}
                >
                  <ArrowUpRight size={17} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
