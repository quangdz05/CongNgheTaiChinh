import { ConfirmDialog, RefreshButton } from "../../../components/common";
import { useCallback, useEffect, useState } from "react";
import { api, decimal, post } from "../../../shared/services/api";
import {
  workspaceBase as base,
  type HybridModel,
  type Report,
  type Sample,
} from "../_services/services";
import { ModelReport } from "./model-report";

export function HybridModelSelector({ onApplied }: { onApplied: () => void }) {
  const [pending, setPending] = useState<{
    datasetId: string | null;
    name: string;
    modelVersion: string | null;
  } | null>(null);
  const [reason, setReason] = useState("");
  const [state, setState] = useState<HybridModel | null>(null);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await api<HybridModel>(base + "/hybrid-model");
      setState(result);
      setSelected(result.active.datasetId ?? "");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const options = state?.options ?? [];
  const selectedActive =
    state?.active.datasetId &&
    !options.some((o) => o.datasetId === state.active.datasetId);
  const candidate = options.find((o) => o.datasetId === selected);
  const blocked = !!candidate && candidate.eligible === false;
  const reasonOk = reason.trim().length >= 10 && reason.trim().length <= 500;
  return (
    <section className="panel workspace-panel hybrid-model-panel">
      <h2>Mô hình áp dụng cho Hybrid</h2>
      {state && (
        <p role="status">
          Đang áp dụng: <strong>{state.active.name}</strong>
          {state.active.modelVersion && <> · {state.active.modelVersion}</>}
          {state.active.selectedBy && (
            <>
              {" "}
              · chọn bởi {state.active.selectedBy}
              {state.active.reason && <>: “{state.active.reason}”</>}
            </>
          )}
        </p>
      )}
      <details className="ai-explanation">
        <summary>Giải thích</summary>
        <p className="helper">
          Áp dụng cho các giao dịch Hybrid mới của toàn hệ thống và chức năng so
          sánh. Kết quả giao dịch cũ giữ nguyên. RulesOnly không dùng AI. Ngưỡng
          AI tự động đi cùng mô hình đang áp dụng; luật giữ bằng chứng riêng,
          không trộn điểm.
        </p>
      </details>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {message && (
        <p className="workspace-result" role="status">
          {message}
        </p>
      )}
      {state?.canManage ? (
        <>
          <label>
            Chọn mô hình đã huấn luyện
            <select
              value={selected}
              disabled={busy || loading}
              onChange={(e) => {
                setSelected(e.target.value);
                setMessage("");
              }}
            >
              <option value="">Mô hình thẻ mặc định</option>
              {selectedActive && (
                <option value={state.active.datasetId!}>
                  {state.active.name} · Bản đang áp dụng
                </option>
              )}
              {options.map((o) => (
                <option key={o.datasetId} value={o.datasetId!}>
                  {o.name} · {o.modelVersion}
                  {o.eligible === false ? " · chưa đủ điều kiện" : ""}
                </option>
              ))}
            </select>
          </label>
          {candidate?.checks && (
            <ul className="promotion-checks" aria-label="Điều kiện áp dụng">
              {candidate.checks.map((c) => (
                <li
                  key={c.code}
                  className={c.passed ? "text-green" : "text-amber"}
                >
                  {c.passed ? "Đạt" : "Chưa đạt"}: {c.label} — {c.detail}
                </li>
              ))}
            </ul>
          )}
          <p className="helper">
            Cổng áp dụng: tập test có đủ gian lận, PR-AUC cao hơn mốc điểm luật
            và tỷ lệ cần kiểm tra trong khả năng xử lý. Nên chạy chế độ shadow
            trước khi bật Hybrid.
          </p>
          <label>
            Lý do thay đổi (bắt buộc, ghi nhật ký)
            <textarea
              value={reason}
              maxLength={500}
              disabled={busy || loading}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <details className="ai-explanation">
            <summary>Giải thích</summary>
            <p className="helper">
              Danh sách gồm các bộ dữ liệu của bạn đã train xong. Mô hình ULB
              dùng đặc trưng khác nên không thể áp dụng. Dữ liệu mô phỏng hoặc
              nhãn nhập tay chưa chứng minh hiệu quả thực tế.
            </p>
          </details>
          <div className="workspace-actions">
            <button
              className="button primary"
              disabled={
                busy ||
                loading ||
                blocked ||
                !reasonOk ||
                !!(selectedActive && selected === state.active.datasetId)
              }
              title={
                blocked
                  ? "Mô hình chưa đạt cổng áp dụng"
                  : !reasonOk
                    ? "Cần ghi lý do 10–500 ký tự"
                    : undefined
              }
              onClick={() =>
                setPending({
                  datasetId: selected || null,
                  name:
                    options.find((o) => o.datasetId === selected)?.name ??
                    "Mô hình thẻ mặc định",
                  modelVersion:
                    options.find((o) => o.datasetId === selected)
                      ?.modelVersion ?? null,
                })
              }
            >
              Áp dụng cho Hybrid toàn hệ thống
            </button>
            <RefreshButton
              loading={loading}
              disabled={busy}
              label="Làm mới danh sách"
              onClick={load}
            />
          </div>
        </>
      ) : state ? (
        <p className="helper">Chỉ Admin được đổi mô hình áp dụng cho Hybrid.</p>
      ) : loading ? (
        <p role="status">Đang tải mô hình…</p>
      ) : null}
      {!state && (error || loading) && (
        <RefreshButton loading={loading} label="Thử lại" onClick={load} />
      )}
      {pending && (
        <ConfirmDialog
          title="Xác nhận áp dụng mô hình"
          busy={busy}
          confirmLabel={
            busy ? "Đang áp dụng…" : "Áp dụng cho Hybrid toàn hệ thống"
          }
          onClose={() => setPending(null)}
          onConfirm={async () => {
            if (!state?.canManage || busy) return;

            setBusy(true);
            setError("");
            setMessage("");
            try {
              const result = await post<HybridModel>(base + "/hybrid-model", {
                datasetId: pending.datasetId,
                reason: reason.trim(),
              });
              setState(result);
              setReason("");
              setSelected(result.active.datasetId ?? "");
              onApplied();
              setMessage(
                "Đã áp dụng mô hình cho Hybrid. Hệ thống giữ bản sao này đến khi Admin chọn lại.",
              );
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
              setPending(null);
            }
          }}
        >
          <p>
            Áp dụng mô hình “{pending.name}”
            {pending.modelVersion && <> ({pending.modelVersion})</>} cho Hybrid
            toàn hệ thống?
          </p>
          <p>Phạm vi: giao dịch Hybrid mới và chức năng so sánh.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}

export function RealDataModel() {
  const [report, setReport] = useState<Report | null>(null);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [selected, setSelected] = useState("");
  const [input, setInput] = useState("");
  const [result, setResult] = useState<{
    score: number;
    prediction: number;
    threshold: number;
  } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      api<Report>(base + "/ulb", { signal: controller.signal }),
      api<Sample[]>(base + "/ulb/samples", { signal: controller.signal }),
    ])
      .then(([r, s]) => {
        setReport(r);
        setSamples(s);
      })
      .catch((e: Error) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, []);
  return (
    <section className="panel workspace-panel">
      <h2>Mô hình từ dữ liệu thực ULB</h2>
      <p>
        Giao dịch thẻ châu Âu đã ẩn danh, có nhãn hợp lệ và gian lận. Mô hình
        này dùng Time, Amount và V1–V28.
      </p>
      <details className="ai-explanation">
        <summary>Giải thích</summary>
        <p className="workspace-note">
          Các cột PCA không có trên form giao dịch thẻ. Chấm dữ liệu ULB tại
          đây; giao dịch thẻ tiếp tục dùng mô hình riêng ở tab bên cạnh.
        </p>
      </details>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {!report && !error && <p role="status">Đang tải mô hình…</p>}
      {report && (
        <>
          <p>
            {report.originalRows?.toLocaleString()} giao dịch gốc · Đã loại{" "}
            {report.duplicatesRemoved?.toLocaleString()} dòng trùng hoàn toàn
            trước khi chia tập.
          </p>
          <ModelReport report={report} />
          <h3>Chấm thử giao dịch ULB</h3>
          <details className="ai-explanation">
            <summary>Giải thích</summary>
            <p className="helper">
              20 mẫu minh họa lấy từ test, có cả hai lớp; không đại diện tỷ lệ
              gian lận của toàn bộ dữ liệu. Nhãn không được gửi vào mô hình.
            </p>
          </details>
          <label>
            Mẫu từ tập test
            <select
              value={selected}
              onChange={(e) => {
                const sample = samples.find(
                  (s) => String(s.id) === e.target.value,
                );
                setSelected(e.target.value);
                setInput(
                  sample ? JSON.stringify(sample.features, null, 2) : "",
                );
                setResult(null);
              }}
            >
              <option value="">Chọn mẫu để chấm hoặc nhập JSON bên dưới</option>
              {samples.map((s, i) => (
                <option key={s.id} value={s.id}>
                  Mẫu {i + 1} · Amount {s.features.Amount} · Time{" "}
                  {s.features.Time}
                </option>
              ))}
            </select>
          </label>
          <label>
            Đặc trưng giao dịch dưới dạng JSON
            <textarea
              rows={7}
              value={input}
              placeholder={'{"Time": 0, "V1": 0, …, "V28": 0, "Amount": 100}'}
              onChange={(e) => {
                setInput(e.target.value);
                setSelected("");
                setResult(null);
              }}
            />
          </label>
          <button
            className="button primary"
            disabled={busy || !input.trim()}
            onClick={async () => {
              setBusy(true);
              setError("");
              setResult(null);
              try {
                setResult(
                  await post(base + "/ulb/predict", {
                    features: JSON.parse(input),
                  }),
                );
              } catch (e) {
                setError(
                  e instanceof SyntaxError
                    ? "JSON chưa đúng định dạng. Hãy chọn một mẫu hoặc kiểm tra nội dung."
                    : (e as Error).message,
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Đang chấm…" : "Chấm bằng mô hình dữ liệu thực"}
          </button>
          {result && (
            <div className="workspace-result" role="status">
              <p>
                Điểm rủi ro: <strong>{decimal(result.score)}</strong> · Ngưỡng:{" "}
                {decimal(result.threshold)}
              </p>
              <p>
                Dự đoán:{" "}
                <strong>
                  {result.prediction === 1 ? "Gian lận" : "Hợp lệ"}
                </strong>
                {selected && (
                  <>
                    {" "}
                    · Nhãn dữ liệu:{" "}
                    <strong>
                      {samples.find((s) => String(s.id) === selected)?.label ===
                      1
                        ? "Gian lận"
                        : "Hợp lệ"}
                    </strong>
                  </>
                )}
              </p>
              <details className="ai-explanation">
                <summary>Giải thích</summary>
                <p className="helper">
                  Đây là phân loại của mô hình ULB, không tạo giao dịch hoặc
                  cảnh báo trong hệ thống.
                </p>
              </details>
            </div>
          )}
        </>
      )}
    </section>
  );
}
