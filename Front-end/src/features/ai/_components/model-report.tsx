import { decimal, localDateTime } from "../../../shared/services/api";
import { confusionLabels, datasetSourceLabel } from "../_schema/schema";
import type { Report } from "../_services/services";

export const metricColumns = [
  ["precision", "Precision"],
  ["recall", "Recall"],
  ["f1", "F1"],
  ["prAuc", "PR-AUC (AP)"],
  ["rocAuc", "ROC-AUC"],
] as const;

/** Ma trận nhầm lẫn [[TN, FP], [FN, TP]]: nhãn tiếng Việt, mã gốc trong tooltip. */
export function ConfusionMatrix({ matrix }: { matrix?: number[][] | null }) {
  const values = matrix?.flat() ?? [];
  return (
    <div className="matrix">
      {confusionLabels.map(([code, label, tooltip], i) => (
        <div key={code} title={tooltip}>
          <small>
            {label} <abbr title={tooltip}>({code})</abbr>
          </small>
          <strong>{values[i]?.toLocaleString("vi-VN") ?? "—"}</strong>
        </div>
      ))}
    </div>
  );
}

/** Báo cáo mô hình của một bộ dữ liệu (ULB hoặc bộ dữ liệu cá nhân). */
export function ModelReport({ report }: { report: Report }) {
  return (
    <div className="workspace-report">
      <p>
        <strong>{report.modelVersion}</strong>
      </p>
      <p className="helper">
        {datasetSourceLabel(report.datasetSource)} · Huấn luyện lúc{" "}
        {localDateTime(report.trainedAt)}
      </p>
      <div className="metric-grid">
        {metricColumns.map(([key, label]) => (
          <div key={key}>
            <small>{label}</small>
            <strong>{decimal(report.testMetrics?.[key])}</strong>
          </div>
        ))}
      </div>
      <p>
        Train / validation / test:{" "}
        <strong>
          {report.split.train.toLocaleString("vi-VN")} /{" "}
          {report.split.validation.toLocaleString("vi-VN")} /{" "}
          {report.split.test.toLocaleString("vi-VN")}
        </strong>
      </p>
      <details className="ai-explanation">
        <summary>Giải thích</summary>
        <p className="helper">
          Chia theo thời gian; ngưỡng {decimal(report.testMetrics?.threshold)}{" "}
          chọn trên validation. AP là average precision. Điểm AI chưa được hiệu
          chuẩn thành xác suất thực tế.
        </p>
      </details>
      <ConfusionMatrix matrix={report.testMetrics?.confusionMatrix} />
    </div>
  );
}
