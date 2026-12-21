import { AlertTriangle } from "lucide-react";
import { useState } from "react";
import { DecisionBadge, Modal } from "../../../components/common";
import {
  decimal,
  evaluationModes,
  localDateTime,
  modeSources,
  money,
  percent,
  type Evaluation,
  type FraudReport,
} from "../../../shared/services/api";
import { AiAssessmentSummary } from "../../ai/_components/ai-assessment";
import { featureLabel } from "../../ai/_schema/schema";
import {
  categoryLabel,
  channelLabel,
  countryLabel,
  transactionConstraints,
} from "../_schema/schema";
import { FraudReportSection } from "./fraud-report";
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
  const [report, setReport] = useState<FraudReport | null | undefined>(
    t.fraudReport,
  );
  const alertId = report?.alertId ?? t.alertId;
  const isUsd = (t.currency || "USD").toUpperCase() === "USD";
  const crossBorder =
    isUsd &&
    !!t.merchantCountry &&
    t.merchantCountry !== transactionConstraints.issuerCountry;
  const schema =
    t.featureSchemaVersion ?? t.aiAssessment?.featureSchemaVersion ?? null;
  const facts: [string, string][] = [
    ["Thời gian", localDateTime(t.timestamp)],
    ["Nhóm merchant", categoryLabel(t.category)],
    [
      "Kênh thanh toán",
      t.cardHash ? channelLabel(t.channel) : "Giao dịch cũ, chưa có kênh",
    ],
    [
      "3-D Secure",
      !t.cardHash
        ? "—"
        : t.channel === "CARD_NOT_PRESENT"
          ? t.threeDsVerified
            ? "Đã xác thực"
            : "Chưa xác thực"
          : "Không áp dụng (có thẻ tại điểm bán)",
    ],
    ["Quốc gia truy cập", `${t.country || "—"} · ${countryLabel(t.country)}`],
    [
      "Quốc gia merchant",
      t.merchantCountry
        ? `${t.merchantCountry} · ${countryLabel(t.merchantCountry)}${crossBorder ? " (xuyên biên giới)" : ""}`
        : "—",
    ],
    [
      "Chế độ đánh giá",
      `${evaluationModes[t.mode] ?? t.mode} · ${modeSources[t.modeSource ?? "Request"] ?? t.modeSource}`,
    ],
    ["Mã thẻ (HMAC)", t.cardHash ? `${t.cardHash.slice(0, 8)}…` : "—"],
    ["Feature schema", schema ?? "—"],
  ];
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
          <h2>{money(t.amount, t.currency)}</h2>
        </div>
        <DecisionBadge value={t.decision} />
      </div>
      <dl className="detail-facts">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {t.country &&
        t.merchantCountry &&
        t.country !== t.merchantCountry &&
        t.channel === "CARD_NOT_PRESENT" && (
          <p className="helper">
            Quốc gia truy cập ({t.country}) khác quốc gia merchant (
            {t.merchantCountry}).
          </p>
        )}
      {schema === "1" && (
        <p className="notice">
          Bản ghi cũ dùng feature schema 1
          {!isUsd ? ` và tiền ${t.currency}` : ""}: không chấm lại được bằng mô
          hình hiện tại (schema 2, USD).
        </p>
      )}
      {(alertId || t.decision !== "ALLOW") && (
        <button
          type="button"
          className="button primary detail-alert-action"
          onClick={onOpenAlerts}
        >
          Mở cảnh báo / case của giao dịch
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
                "Điểm AI",
                t.mlScore == null ? "Chưa đánh giá" : decimal(t.mlScore),
              ],
              [
                "Ngưỡng AI đã dùng",
                t.aiAssessment == null
                  ? "Không có snapshot"
                  : decimal(t.aiAssessment.decisionThreshold),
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
                t.mlScore == null ? "Chưa đánh giá" : decimal(t.mlScore),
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
      {t.mode === "Shadow" && (
        <p className="helper">
          Chế độ shadow: điểm AI chỉ được ghi nhận để so sánh với luật, không
          ảnh hưởng quyết định.
        </p>
      )}
      {t.aiAssessment ? (
        <AiAssessmentSummary assessment={t.aiAssessment} />
      ) : (
        (t.mode === "Hybrid" || t.mode === "Shadow") && (
          <p className="helper">
            AI không trả kết quả cho giao dịch này ({t.aiStatus}); quyết định
            dựa trên luật.
          </p>
        )
      )}
      {t.analysisStrategy === "RiskSignals" ? (
        <RiskFindings findings={t.riskFindings} />
      ) : (
        <>
          <h3>Căn cứ nghiệp vụ</h3>
          {t.matches.length ? (
            t.matches.map((m) => (
              <div className="match" key={m.code}>
                <AlertTriangle size={17} aria-hidden="true" />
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
            <div key={k} title={k}>
              <span>{featureLabel(k)}</span>
              <strong>{decimal(Number(v), 2)}</strong>
            </div>
          ))}
        </div>
      </details>
      <details>
        <summary>Giải thích</summary>
        <p className="helper">
          {t.mode} · AI: {t.aiStatus} · Luật v{t.ruleVersion}
          {t.modelVersion ? " · " + t.modelVersion : ""}
          <br />
          {t.analysisStrategy === "RiskSignals"
            ? "Hybrid yêu cầu kiểm tra khi luật HOẶC AI gắn cờ, không cộng điểm. Điểm AI không phải kết luận loại gian lận."
            : "Kết quả lịch sử theo cách chấm điểm cũ. Điểm rủi ro không phải xác suất gian lận đã hiệu chuẩn."}
        </p>
        {t.decision !== "ALLOW" && (
          <p className="helper">
            Nhận việc và ghi kết luận tại cảnh báo riêng. Khi chưa đủ bằng
            chứng, có thể chờ hoặc đóng với kết luận “Chưa đủ bằng chứng”.
          </p>
        )}
      </details>
      <FraudReportSection
        transactionId={t.id}
        decision={t.decision}
        report={report}
        onReported={setReport}
      />
      {t.reviews.length > 0 && (
        <h3>Kết luận cũ — chưa xác minh theo quy trình cảnh báo</h3>
      )}
      {t.reviews.map((r) => (
        <div className="review-entry" key={r.id}>
          <strong>
            {r.isFraud ? "Gian lận được ghi nhận" : "Giao dịch hợp lệ"}
          </strong>
          <p>{r.notes}</p>
          <small>
            {r.reviewer} · {localDateTime(r.reviewedAt)}
          </small>
        </div>
      ))}
    </Modal>
  );
}
