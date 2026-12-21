import { useEffect, useRef, useState } from "react";
import {
  ApiError,
  api,
  decimal,
  evaluationModes,
  type ModelMetrics,
  type Policy,
  type RiskReference,
} from "../../../shared/services/api";
import {
  ConfirmDialog,
  FieldError,
  describeFieldErrors,
} from "../../../components/common";
import { datasetSourceLabel } from "../../ai/_schema/schema";
import {
  policyConstraints,
  policyFieldLabels,
  policyFields,
  validatePolicyNumber,
  type NumericConstraint,
  type PolicyNumberKey,
} from "../_schema/schema";
import { savePolicy } from "../_services/services";

type Drafts = Partial<Record<PolicyNumberKey, string>>;
const toggleKeys = [
  "amountEnabled",
  "velocityEnabled",
  "deviceEnabled",
  "unusualEnabled",
  "cardEnabled",
] as const;
/** Ẩn ô nếu backend chưa trả trường (vd cardVelocityCount trên bản API cũ). */
const visibleFields = (policy: Policy) =>
  policyFields.filter((f) => policy[f.key] != null);
const draftsOf = (policy: Policy): Drafts =>
  Object.fromEntries(
    visibleFields(policy).map((f) => [f.key, String(policy[f.key])]),
  );

const cardRules: [string, string][] = [
  [
    "CARD_TESTING",
    "Dò thẻ: nhiều giao dịch nhỏ (≤ 5 USD) trên cùng thẻ trong 1 giờ → cần kiểm tra.",
  ],
  [
    "CARD_VELOCITY",
    "Tần suất thẻ: cùng thẻ có từ N giao dịch trong 1 giờ → cần kiểm tra.",
  ],
  [
    "MULTI_CARD_DEVICE",
    "Nhiều thẻ trên một thiết bị trong 24 giờ → cần kiểm tra. Chỉ áp dụng cho giao dịch không có thẻ (trực tuyến); máy POS tại điểm bán được miễn.",
  ],
  [
    "CNP_NO_3DS",
    "Trực tuyến, chưa xác thực 3-D Secure, từ hạn mức trở lên → cần kiểm tra.",
  ],
  [
    "CROSS_BORDER_CNP",
    "Trực tuyến với merchant ngoài Mỹ: chưa 3-D Secure → cần kiểm tra; đã 3-D Secure → chỉ theo dõi.",
  ],
  [
    "GEO_MISMATCH",
    "Lệch quốc gia: giao dịch trực tuyến có quốc gia truy cập khác quốc gia merchant và khác US → chỉ theo dõi, không tự tạo cảnh báo.",
  ],
];

export function Rules({
  policy,
  canEdit,
  onSaved,
  modelMetrics,
}: {
  policy: Policy;
  canEdit: boolean;
  onSaved: (p: Policy) => void;
  modelMetrics?: ModelMetrics | null;
}) {
  const [p, setP] = useState(policy),
    [drafts, setDrafts] = useState<Drafts>(() => draftsOf(policy)),
    [error, setError] = useState(""),
    [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({}),
    [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(policy);
  const [pending, setPending] = useState<Policy | null>(null);
  const [references, setReferences] = useState<RiskReference[]>([]);
  const [referenceError, setReferenceError] = useState("");
  const [localModelMetrics, setLocalModelMetrics] =
    useState<ModelMetrics | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const activeModelMetrics = modelMetrics ?? localModelMetrics;
  useEffect(() => {
    let active = true;
    if (!modelMetrics)
      api<ModelMetrics>("/ai/metrics")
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
    setDrafts(draftsOf(policy));
    setFieldErrors({});
  }, [policy]);
  const signalMode = p.analysisStrategy === "RiskSignals";
  const fields = visibleFields(saved);
  const dirty =
    p.analysisStrategy !== saved.analysisStrategy ||
    (p.evaluationMode ?? "RulesOnly") !==
      (saved.evaluationMode ?? "RulesOnly") ||
    toggleKeys.some((key) => p[key] !== saved[key]) ||
    fields.some((f) => (drafts[f.key] ?? "") !== String(saved[f.key]));
  const localErrors = Object.fromEntries(
    fields
      .map((f) => [f.key, validatePolicyNumber(f.key, drafts[f.key] ?? "")])
      .filter(([, message]) => message),
  ) as Record<string, string>;
  const errorsFor = (key: string) =>
    localErrors[key] ? [localErrors[key]] : fieldErrors[key];
  const reset = () => {
    setP(saved);
    setDrafts(draftsOf(saved));
    setFieldErrors({});
    setError("");
  };
  const groups: [string, string][] = [
    ["behaviour", "Hành vi giao dịch"],
    ["linkage", "Liên kết tài khoản"],
    ["card", "Dấu hiệu thẻ"],
  ];
  return (
    <section className="panel rules-panel">
      <div className="panel-heading">
        <div>
          <h2>Cấu hình chính sách</h2>
          <p>
            Phiên bản {saved.version} · Cập nhật bởi {saved.updatedBy || "—"} ·
            Thay đổi chỉ áp dụng cho giao dịch mới.
          </p>
        </div>
        <span className="badge neutral">
          {canEdit ? "Có quyền chỉnh sửa" : "Chỉ xem"}
        </span>
      </div>
      <form
        ref={formRef}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!canEdit || !dirty || !signalMode || busy) return;
          if (Object.keys(localErrors).length) {
            setError(
              describeFieldErrors(
                Object.fromEntries(
                  Object.entries(localErrors).map(([k, v]) => [k, [v]]),
                ),
                policyFieldLabels,
                "Dữ liệu chưa hợp lệ.",
              ),
            );
            formRef.current
              ?.querySelector<HTMLInputElement>('[aria-invalid="true"]')
              ?.focus();
            return;
          }
          const numbers = Object.fromEntries(
            fields.map((f) => [f.key, Number(drafts[f.key])]),
          );
          setError("");
          setPending({ ...p, ...numbers });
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
        <label>
          Chế độ đánh giá cho mọi giao dịch mới
          <select
            value={p.evaluationMode ?? "RulesOnly"}
            disabled={!canEdit || busy}
            aria-describedby="evaluation-mode-note"
            onChange={(e) => setP({ ...p, evaluationMode: e.target.value })}
          >
            {Object.entries(evaluationModes).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <p id="evaluation-mode-note" className="helper">
          {(p.evaluationMode ?? "RulesOnly") === "Shadow"
            ? "Shadow: luật quyết định; AI vẫn chấm và lưu điểm để so sánh với kết luận cảnh báo (Tổng quan → Hiệu quả phát hiện), không đổi kết quả và AI lỗi cũng không tạo cảnh báo. Nên chạy shadow đủ lâu trước khi bật Hybrid."
            : (p.evaluationMode ?? "RulesOnly") === "Hybrid"
              ? "Hybrid: cần kiểm tra khi luật HOẶC điểm AI vượt ngưỡng validation; AI không khả dụng thì chuyển kiểm tra thủ công."
              : "Chỉ luật: không gọi AI."}{" "}
          Người gửi giao dịch không tự chọn chế độ; chỉ Admin được chỉ định
          riêng cho từng giao dịch và kết quả được đánh dấu tách khỏi số liệu
          theo chính sách.
        </p>
        {!signalMode && (
          <p className="notice">
            Chính sách cũ (chấm điểm) đang được hiển thị để đối chiếu. Muốn lưu
            phiên bản mới, chọn “Phân nhóm dấu hiệu và bằng chứng”. Kết quả lịch
            sử được giữ nguyên.
          </p>
        )}
        <div className="policy-threshold">
          {activeModelMetrics?.validationMetrics?.threshold != null ? (
            <p>
              Ngưỡng AI tham khảo (validation) của mô hình{" "}
              {activeModelMetrics.modelVersion}:{" "}
              <strong>
                {decimal(activeModelMetrics.validationMetrics.threshold)}
              </strong>{" "}
              · Nguồn: {datasetSourceLabel(activeModelMetrics.datasetSource)}.
              Ngưỡng đi cùng mô hình, không nhập ở đây; chi tiết giao dịch lưu
              ngưỡng thực sự đã dùng.
            </p>
          ) : (
            <p>
              Chưa tải được ngưỡng AI của mô hình. Hybrid chuyển “Cần kiểm tra”
              nếu AI không cung cấp ngưỡng hợp lệ.
            </p>
          )}
        </div>
        <details className="policy-explanation">
          <summary>Cách chính sách hoạt động</summary>
          <div className="notice">
            <p>
              Một giao dịch có thể thuộc nhiều nhóm dấu hiệu. Luật HOẶC AI yêu
              cầu kiểm tra → “Cần kiểm tra” và tạo cảnh báo. Không tự động chặn
              theo số tiền, giờ hay loại merchant; không trộn điểm luật với AI.
            </p>
            <p>
              Các giá trị là tham số thử nghiệm, cần kiểm định báo nhầm và bỏ
              sót trên dữ liệu có nhãn. Nguồn tham khảo hỗ trợ nhóm dấu hiệu,
              không chứng minh ngưỡng đang nhập. “Cho phép” nghĩa là chưa có cờ
              kiểm tra theo chính sách hiện tại.
            </p>
            <p>
              Mã thẻ, kênh, 3-D Secure, thiết bị, IP và quốc gia do người nhập
              cung cấp hoặc sinh mô phỏng, chưa được xác minh độc lập.
            </p>
          </div>
        </details>
        {groups.map(([group, title]) => (
          <fieldset className="policy-group" key={group}>
            <legend>{title}</legend>
            <div className="form-grid">
              {fields
                .filter((f) => f.group === group)
                .map(({ key, label, help }) => {
                  const c: NumericConstraint = policyConstraints[key];
                  const errors = errorsFor(key);
                  return (
                    <label key={key}>
                      {label}
                      <input
                        type="number"
                        inputMode={c.integer ? "numeric" : "decimal"}
                        min={c.min}
                        max={c.max}
                        step={c.step}
                        aria-invalid={errors?.length ? true : undefined}
                        aria-describedby={
                          `rule-${key}-description` +
                          (errors?.length ? ` rule-${key}-error` : "")
                        }
                        value={drafts[key] ?? ""}
                        disabled={!canEdit || busy}
                        required
                        onChange={(e) => {
                          setDrafts((d) => ({ ...d, [key]: e.target.value }));
                          if (fieldErrors[key])
                            setFieldErrors((all) => {
                              const next = { ...all };
                              delete next[key];
                              return next;
                            });
                        }}
                      />
                      <small id={`rule-${key}-description`}>
                        {help} Khoảng hợp lệ:{" "}
                        {c.minExclusive
                          ? `> 0 đến ${c.max.toLocaleString("vi-VN")}`
                          : `${c.min.toLocaleString("vi-VN")}–${c.max.toLocaleString("vi-VN")}`}
                        .
                      </small>
                      <FieldError id={`rule-${key}-error`} messages={errors} />
                    </label>
                  );
                })}
            </div>
          </fieldset>
        ))}
        <div className="rule-toggles">
          {(
            [
              ["amountEnabled", "Kiểm tra hạn mức nghiệp vụ"],
              ["velocityEnabled", "Phát hiện chuỗi giao dịch"],
              ["deviceEnabled", "Kiểm tra truy cập và liên kết tài khoản"],
              ["unusualEnabled", "So sánh giá trị với lịch sử cá nhân"],
              [
                "cardEnabled",
                "Dấu hiệu thẻ: dò thẻ, tần suất thẻ, nhiều thẻ, 3-D Secure, xuyên biên giới, lệch quốc gia",
              ],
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
        <details className="policy-explanation">
          <summary>Các luật dấu hiệu thẻ</summary>
          <dl className="card-rule-list">
            {cardRules.map(([code, text]) => (
              <div key={code}>
                <dt>
                  <code>{code}</code>
                </dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        </details>
        <div aria-live="assertive">
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
        </div>
        <details className="risk-references">
          <summary>Nguồn tham khảo và đối chiếu luật</summary>
          <p className="helper">
            Nguồn quốc tế dùng để tham khảo phương pháp, không phải quy định bắt
            buộc ở Việt Nam và không chứng nhận hiệu quả phát hiện gian lận của
            dự án.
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
                onClick={reset}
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
            setFieldErrors({});
            try {
              const result = await savePolicy(pending);
              setSaved(result);
              setP(result);
              setDrafts(draftsOf(result));
              onSaved(result);
            } catch (e) {
              if (e instanceof ApiError) {
                setFieldErrors(e.fieldErrors);
                setError(
                  describeFieldErrors(
                    e.fieldErrors,
                    policyFieldLabels,
                    e.message,
                  ),
                );
              } else setError((e as Error).message);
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
