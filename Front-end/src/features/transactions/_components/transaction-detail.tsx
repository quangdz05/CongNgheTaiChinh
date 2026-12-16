import { AlertTriangle } from "lucide-react";
import { DecisionBadge, Modal } from "../../../components/common";
import { money, percent, type Evaluation } from "../../../shared/services/api";
import { RiskFindings } from "./risk-findings";
export function Detail({
  item: t,
  onClose,
  onOpenAlerts,
}: {
  item: Evaluation;
  onClose: () => void;
  onOpenAlerts: () => void;
}) {
  return (
    <Modal
      title="Chi tiết giao dịch"
      labelledBy="transaction-detail-title"
      busy={false}
      onClose={onClose}
      className="detail"
    >
      <p className="helper detail-id">{t.id}</p>
      <div className="detail-summary">
        <div>
          <small>
            {t.userId} · {t.merchant}
          </small>
          <h2>{money(t.amount)}</h2>
        </div>
        <DecisionBadge value={t.decision} />
      </div>
      {t.decision !== "ALLOW" && (
        <button
          type="button"
          className="button primary detail-alert-action"
          onClick={onOpenAlerts}
        >
          Mở cảnh báo của giao dịch
        </button>
      )}
      <div className="detail-scores">
        {(t.analysisStrategy === "RiskSignals"
          ? [
              [
                "Nhóm cần kiểm tra",
                String(
                  new Set(
                    t.riskFindings
                      .filter((f) => f.action === "REVIEW")
                      .map((f) => f.group),
                  ).size,
                ),
              ],
              [
                "Điểm AI riêng",
                t.mlScore == null ? "Chưa đánh giá" : String(t.mlScore),
              ],
              [
                "Ngưỡng AI đã dùng",
                t.aiAssessment == null
                  ? "Không có snapshot ngưỡng"
                  : String(t.aiAssessment.decisionThreshold),
              ],
              [
                "Xử lý",
                t.decision === "REVIEW"
                  ? "Kiểm tra thủ công"
                  : "Chưa có cờ kiểm tra",
              ],
            ]
          : [
              ["Điểm luật", percent(t.ruleScore ?? 0)],
              [
                "Điểm ML",
                t.mlScore == null ? "Chưa đánh giá" : percent(t.mlScore),
              ],
              ["Điểm cuối", percent(t.finalScore ?? 0)],
            ]
        ).map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      {t.analysisStrategy === "RiskSignals" ? (
        <RiskFindings findings={t.riskFindings} />
      ) : (
        <>
          <h3>Căn cứ nghiệp vụ</h3>
          {t.matches.length ? (
            t.matches.map((m) => (
              <div className="match" key={m.code}>
                <AlertTriangle size={17} />
                <div>
                  <strong>{m.title}</strong>
                  <p>{m.evidence}</p>
                </div>
                <span>{percent(m.score)}</span>
              </div>
            ))
          ) : (
            <p className="helper">
              Không có luật kích hoạt. Điều này không đảm bảo giao dịch an toàn
              tuyệt đối.
            </p>
          )}
        </>
      )}
      <details>
        <summary>Đặc trưng đã dùng để đánh giá</summary>
        <div className="feature-grid">
          {Object.entries(t.features).map(([k, v]) => (
            <div key={k}>
              <span>{k}</span>
              <strong>{Number(v).toFixed(2)}</strong>
            </div>
          ))}
        </div>
      </details>
      <details>
        <summary>Giải thích</summary>
        <p className="helper">
          {t.mode} · AI: {t.aiStatus} · Luật v{t.ruleVersion}{" "}
          {t.modelVersion ? "· " + t.modelVersion : ""}
          <br />
          {t.analysisStrategy === "RiskSignals"
            ? "Phân nhóm dấu hiệu · Hybrid dùng luật HOẶC AI để yêu cầu kiểm tra, không cộng điểm. Điểm AI không phải kết luận loại gian lận."
            : "Kết quả lịch sử theo cách chấm điểm cũ. Điểm rủi ro không phải xác suất gian lận đã hiệu chuẩn."}
        </p>
        {t.aiAssessment && (
          <p className="helper">
            Ngưỡng từ mô hình {t.aiAssessment.modelVersion} · Phương pháp:{" "}
            {t.aiAssessment.thresholdMethod === "validation_f1_unique_scores"
              ? "Tối đa F1 trên validation"
              : "Ngưỡng validation đã lưu trong artifact cũ; chưa ghi phương pháp chọn"}
            . Điểm AI chưa được hiệu chuẩn thành xác suất.
          </p>
        )}
        {t.decision !== "ALLOW" && (
          <div className="notice">
            <p>
              Nhận việc và ghi kết luận tại cảnh báo riêng. Khi chưa đủ bằng
              chứng, có thể chờ hoặc đóng Unknown.
            </p>
          </div>
        )}
      </details>
      {t.reviews.length > 0 && (
        <h3>Kết luận cũ — chưa xác minh theo quy trình Alert</h3>
      )}
      {t.reviews.map((r) => (
        <div className="review-entry" key={r.id}>
          <strong>
            {r.isFraud ? "Gian lận được ghi nhận" : "Giao dịch hợp lệ"}
          </strong>
          <p>{r.notes}</p>
          <small>
            {r.reviewer} · {new Date(r.reviewedAt).toLocaleString("vi-VN")}
          </small>
        </div>
      ))}
    </Modal>
  );
}
