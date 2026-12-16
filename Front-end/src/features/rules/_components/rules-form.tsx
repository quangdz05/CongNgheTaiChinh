import { useEffect, useState } from "react";
import {
  api,
  type Policy,
  type RiskReference,
} from "../../../shared/services/api";
import { ConfirmDialog } from "../../../components/common";
import { savePolicy } from "../_services/services";
export function Rules({
  policy,
  canEdit,
  onSaved,
  modelMetrics,
}: {
  policy: Policy;
  canEdit: boolean;
  onSaved: (p: Policy) => void;
  modelMetrics?: {
    modelVersion?: string;
    datasetSource?: string;
    validationMetrics?: { threshold?: number };
  } | null;
}) {
  const [p, setP] = useState(policy),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(policy);
  const [pending, setPending] = useState<Policy | null>(null);
  const [references, setReferences] = useState<RiskReference[]>([]);
  const [referenceError, setReferenceError] = useState("");
  const [localModelMetrics, setLocalModelMetrics] =
    useState<typeof modelMetrics>(null);
  const activeModelMetrics = modelMetrics ?? localModelMetrics;
  useEffect(() => {
    let active = true;
    if (!modelMetrics)
      api<NonNullable<typeof modelMetrics>>("/ai/metrics")
        .then((r) => {
          if (active) setLocalModelMetrics(r);
        })
        .catch(() => {
          if (active) setLocalModelMetrics(null);
        });
    return () => {
      active = false;
    };
  }, [modelMetrics]);
  useEffect(() => {
    let active = true;
    api<{ references: RiskReference[] }>("/rules/references")
      .then((r) => {
        if (active) setReferences(r.references);
      })
      .catch(() => {
        if (active)
          setReferenceError(
            "Chưa tải được nguồn tham khảo. Hãy tải lại trang.",
          );
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    setP(policy);
    setSaved(policy);
  }, [policy]);
  const signalMode = p.analysisStrategy === "RiskSignals";
  const signalFields: [keyof Policy, string, string][] = [
    [
      "burstWindowSeconds",
      "Cửa sổ chuỗi giao dịch (giây)",
      "Đếm giao dịch cùng người dùng, gồm giao dịch hiện tại. Lịch sử tham chiếu tối đa 24 giờ.",
    ],
    [
      "burstCount",
      "Số giao dịch trong chuỗi cần kiểm tra",
      "Nếu đủ lịch sử, chỉ gắn cờ khi vượt cả ngưỡng này và mức cao nhất của các cửa sổ trước chuỗi. Nếu thiếu lịch sử, ghi rõ chưa kết luận bất thường.",
    ],
    [
      "minimumHistory",
      "Số giao dịch tham chiếu tối thiểu",
      "Dùng để đánh giá độ lệch giá trị và tần suất cá nhân. Thiếu lịch sử sẽ có nhãn thông tin riêng, không tự kết luận rủi ro.",
    ],
    [
      "amountDeviationThreshold",
      "Độ lệch giá trị tối thiểu (z-score)",
      "So với trung bình và độ lệch chuẩn của giao dịch trước đó trong 24 giờ. Nhạy với lịch sử ít biến động; cần kiểm định bằng dữ liệu có nhãn.",
    ],
    [
      "highAmount",
      "Hạn mức kiểm tra nghiệp vụ (VND)",
      "Chỉ dùng khi bật kiểm tra hạn mức. Do đơn vị vận hành xác định, không phải ngưỡng gian lận phổ quát.",
    ],
    [
      "sharedDeviceUsers",
      "Số người dùng chung thiết bị",
      "Số người dùng phân biệt trong 24 giờ, gồm người dùng hiện tại. Đạt ngưỡng sẽ yêu cầu xác minh liên kết tài khoản.",
    ],
    [
      "sharedIpUsers",
      "Số người dùng chung IP để theo dõi",
      "IP chung có thể do NAT hoặc Wi-Fi công cộng. Dấu hiệu này riêng lẻ không tạo yêu cầu kiểm tra.",
    ],
  ];
  const legacyFields: [keyof Policy, string][] = [
    ["highAmount", "Giá trị cao VND"],
    ["criticalAmount", "Giá trị nghiêm trọng VND"],
    ["velocityCount", "Số giao dịch trước đó trong 1 giờ"],
    ["sharedDeviceUsers", "Số người dùng chung thiết bị"],
    ["reviewThreshold", "Ngưỡng REVIEW"],
    ["blockThreshold", "Ngưỡng BLOCK"],
    ["mlWeight", "Trọng số ML trong Hybrid"],
  ];
  const fields: [keyof Policy, string, string?][] = signalMode
    ? signalFields
    : legacyFields;
  const editableKeys = [
    ...signalFields.map(([key]) => key),
    ...legacyFields.map(([key]) => key),
    "analysisStrategy",
    "amountEnabled",
    "velocityEnabled",
    "deviceEnabled",
    "unusualEnabled",
  ] as (keyof Policy)[];
  const dirty = editableKeys.some((key) => p[key] !== saved[key]);
  return (
    <section className="panel rules-panel">
      <div className="panel-heading">
        <div>
          <h2>Cấu hình chính sách</h2>
          <p>Phiên bản {p.version} · Thay đổi chỉ áp dụng cho giao dịch mới.</p>
        </div>
        <span className="badge neutral">
          {canEdit ? "Có quyền chỉnh sửa" : "Chỉ xem"}
        </span>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canEdit && dirty && signalMode && !busy) setPending({ ...p });
        }}
      >
        <label>
          Phương pháp đánh giá
          <select
            value={p.analysisStrategy}
            disabled={!canEdit || busy}
            onChange={(e) => setP({ ...p, analysisStrategy: e.target.value })}
          >
            <option value="RiskSignals">
              Phân nhóm dấu hiệu và bằng chứng
            </option>
            <option value="LegacyScore" disabled>
              Chấm điểm cũ chỉ để đọc lịch sử
            </option>
          </select>
        </label>
        {signalMode && (
          <div className="policy-threshold">
            {activeModelMetrics?.validationMetrics?.threshold != null ? (
              <p>
                Ngưỡng validation tham khảo của mô hình{" "}
                {activeModelMetrics.modelVersion}:{" "}
                <strong>
                  {activeModelMetrics.validationMetrics.threshold}
                </strong>
                . Nguồn:{" "}
                {activeModelMetrics.datasetSource === "synthetic"
                  ? "mô phỏng"
                  : activeModelMetrics.datasetSource}
                . Khi đổi mô hình, ngưỡng thay đổi theo; chi tiết giao dịch lưu
                ngưỡng thực sự đã dùng.
              </p>
            ) : (
              <p>
                Chưa tải được ngưỡng validation của mô hình. Hybrid chuyển
                REVIEW nếu AI không cung cấp ngưỡng hợp lệ.
              </p>
            )}
          </div>
        )}
        <details className="policy-explanation">
          <summary>Cách chính sách hoạt động</summary>
          {signalMode && (
            <div className="notice">
              <p>
                Một giao dịch có thể thuộc nhiều nhóm dấu hiệu. Có dấu hiệu yêu
                cầu kiểm tra từ luật HOẶC AI → REVIEW và tạo cảnh báo. Không tự
                động BLOCK theo số tiền, giờ giao dịch hay loại merchant; không
                trộn điểm luật với AI.
              </p>
              <p>
                Các giá trị khởi tạo là tham số thử nghiệm. Nguồn tham khảo hỗ
                trợ nhóm dấu hiệu, không chứng minh các ngưỡng đang nhập. Cần
                kiểm định báo nhầm và bỏ sót trên dữ liệu có nhãn theo từng nhóm
                khách hàng. ALLOW nghĩa là chưa có cờ kiểm tra theo chính sách
                hiện tại.
              </p>
              <p>
                Thiết bị, IP và quốc gia đang do người nhập cung cấp hoặc sinh
                mô phỏng. Quốc gia giao dịch không phải vị trí đăng nhập đã xác
                minh; dự án chưa thu thập dấu vân tay thiết bị, GPS hoặc quan hệ
                chủ tài khoản.
              </p>
            </div>
          )}
          {!signalMode && (
            <p className="notice">
              Chính sách cũ đang được hiển thị để đối chiếu. Muốn lưu phiên bản
              mới, chọn Phân nhóm dấu hiệu và bằng chứng. Kết quả lịch sử được
              giữ nguyên.
            </p>
          )}
          {signalMode && (
            <div className="notice">
              <p>
                Hybrid luôn gọi AI sau khi kiểm tra luật, kể cả khi luật đã yêu
                cầu REVIEW. Ngưỡng AI tự động lấy từ cùng mô hình dự đoán, không
                nhập trong chính sách và không trộn điểm.
              </p>

              <p>
                Ngưỡng được chọn bằng F1 trên validation trong pipeline VND;
                artifact cũ có thể chưa ghi phương pháp chọn. Kết quả này chưa
                xác nhận hiệu quả thực tế hoặc toàn bộ Hybrid.
              </p>
            </div>
          )}
          <p className="helper">
            {signalMode
              ? "Dấu hiệu, nguồn tham khảo và phiên bản chính sách được lưu cùng giao dịch. Lịch sử tối đa 24 giờ chưa đại diện hành vi dài hạn. So đỉnh lịch sử có thể bỏ sót hành vi xấu đã lặp lại; z-score nhạy với lịch sử ít biến động. Các luật không tự xác định loại gian lận."
              : "Kết quả cũ có luật giờ UTC và điểm merchant giả định. Phương pháp mới bỏ hai luật này khỏi quyết định nghiệp vụ. Các đặc trưng của mô hình AI giữ nguyên schema để tương thích artifact đã train."}
          </p>
        </details>
        <div className="form-grid">
          {fields.map(([key, label, description]) => (
            <label key={key}>
              {label}
              <input
                type="number"
                step={
                  key.toLowerCase().includes("threshold") || key === "mlWeight"
                    ? 0.001
                    : 1
                }
                aria-describedby={
                  description ? `rule-${key}-description` : undefined
                }
                value={Number(p[key])}
                disabled={!canEdit || busy}
                required
                onChange={(e) => setP({ ...p, [key]: Number(e.target.value) })}
              />
              {description && (
                <small id={`rule-${key}-description`}>{description}</small>
              )}
            </label>
          ))}
        </div>
        <div className="rule-toggles">
          {(
            [
              ["amountEnabled", "Kiểm tra hạn mức nghiệp vụ"],
              ["velocityEnabled", "Phát hiện chuỗi giao dịch"],
              ["deviceEnabled", "Kiểm tra truy cập và liên kết tài khoản"],
              ["unusualEnabled", "So sánh giá trị với lịch sử cá nhân"],
            ] as const
          ).map(([key, label]) => (
            <label key={key}>
              <input
                type="checkbox"
                checked={p[key]}
                disabled={!canEdit || busy}
                onChange={(e) => setP({ ...p, [key]: e.target.checked })}
              />
              {label}
              <small aria-hidden="true">{p[key] ? "Bật" : "Tắt"}</small>
            </label>
          ))}
        </div>

        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        <details className="risk-references">
          <summary>Nguồn tham khảo và đối chiếu luật</summary>
          <p className="helper">
            Rà soát ngày 12/11/2026. Nguồn quốc tế dùng để tham khảo phương
            pháp, không phải quy định bắt buộc ở Việt Nam. Bản luật AML Việt Nam
            không phải chứng nhận hiệu quả phát hiện gian lận của dự án.
          </p>
          {references.map((r) => (
            <p key={r.id}>
              <a href={r.url} target="_blank" rel="noreferrer">
                {r.title}
              </a>
              <br />
              {r.scope}
            </p>
          ))}
          {referenceError && <p role="alert">{referenceError}</p>}
        </details>
        {canEdit && (
          <div className="rule-actions">
            <span role="status">{dirty ? "Có thay đổi chưa lưu" : ""}</span>
            <div className="actions">
              <button
                type="button"
                className="button"
                disabled={busy || !dirty}
                onClick={() => {
                  setP(saved);
                  setError("");
                }}
              >
                Hoàn tác
              </button>
              <button
                className="button primary"
                disabled={busy || !dirty || !signalMode}
              >
                Lưu phiên bản mới
              </button>
            </div>
          </div>
        )}
      </form>
      {pending && (
        <ConfirmDialog
          title="Xác nhận lưu luật"
          confirmLabel={busy ? "Đang lưu…" : "Lưu phiên bản mới"}
          busy={busy}
          onClose={() => setPending(null)}
          onConfirm={async () => {
            if (!canEdit || busy) return;
            setBusy(true);
            setError("");
            try {
              const result = await savePolicy(pending);
              setSaved(result);
              setP(result);
              onSaved(result);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
              setPending(null);
            }
          }}
        >
          <p>Phiên bản {saved.version + 1} sẽ áp dụng cho mọi giao dịch mới.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}
