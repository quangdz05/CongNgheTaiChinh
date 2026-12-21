import {
  decimal,
  type AiAssessment,
  type AiExplanation,
} from "../../../shared/services/api";
import { featureLabel, thresholdMethodLabel } from "../_schema/schema";

/** Câu kết luận duy nhất cho điểm AI so với ngưỡng (so trên giá trị gốc, hiển thị 3 chữ số). */
export function aiVerdict(score: number, threshold: number): string {
  let digits = 3;
  while (digits < 6 && decimal(score, digits) === decimal(threshold, digits))
    digits++;
  return score >= threshold
    ? `Điểm AI ${decimal(score, digits)} ≥ ngưỡng ${decimal(threshold, digits)} → cần kiểm tra`
    : `Điểm AI ${decimal(score, digits)} < ngưỡng ${decimal(threshold, digits)} → AI không yêu cầu kiểm tra`;
}

export function AiExplanations({
  items,
}: {
  items: AiExplanation[] | null | undefined;
}) {
  if (!items?.length) return null;
  return (
    <div className="ai-explanations">
      <h4>Yếu tố ảnh hưởng</h4>
      <ul>
        {items.map((x) => (
          <li key={x.feature}>
            <span>
              {featureLabel(x.feature)}
              <small> = {decimal(x.value, 2)}</small>
            </span>
            <strong className={x.contribution > 0 ? "text-amber" : "muted"}>
              {x.contribution > 0 ? "↑ đẩy điểm lên" : "↓ kéo điểm xuống"} (
              {x.contribution > 0 ? "+" : ""}
              {decimal(x.contribution)})
            </strong>
          </li>
        ))}
      </ul>
      <p className="helper">
        Mức đóng góp gần đúng của từng đặc trưng cho lần chấm này; không phải
        kết luận nguyên nhân gian lận.
      </p>
    </div>
  );
}

/** Tóm tắt một lần chấm AI: câu kết luận, phương pháp ngưỡng, mô hình và yếu tố ảnh hưởng. */
export function AiAssessmentSummary({
  assessment,
}: {
  assessment: AiAssessment;
}) {
  return (
    <div className="ai-assessment">
      <p className="ai-verdict">
        <strong>
          {aiVerdict(assessment.score, assessment.decisionThreshold)}
        </strong>
      </p>
      <p className="helper">
        Mô hình {assessment.modelVersion} · Feature schema{" "}
        {assessment.featureSchemaVersion || "—"} · Ngưỡng:{" "}
        {thresholdMethodLabel(assessment.thresholdMethod)}. Điểm AI chưa được
        hiệu chuẩn thành xác suất.
      </p>
      <AiExplanations items={assessment.explanations} />
    </div>
  );
}
