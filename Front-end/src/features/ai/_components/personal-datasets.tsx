import { useCallback, useEffect, useState } from "react";
import {
  ApiError,
  api,
  apiBlob,
  decimal,
  localDateTime,
  money,
  post,
  saveBlob,
} from "../../../shared/services/api";
import { FieldError, describeFieldErrors } from "../../../components/common";
import {
  cardChannels,
  looksLikeRealCardNumber,
  merchantCategories,
  realCardMessage,
  transactionFieldLabels,
} from "../../transactions/_schema/schema";
import {
  statusLabels,
  workspaceBase as base,
  type Dataset,
  type Row,
} from "../_services/services";
import { ModelReport } from "./model-report";

const emptyRow = (): Row => ({
  userId: "",
  amount: 40,
  currency: "USD",
  merchant: "",
  category: "grocery",
  country: "US",
  deviceId: "",
  ipAddress: "",
  cardId: "",
  channel: "CARD_PRESENT",
  threeDsVerified: false,
  merchantCountry: "US",
  timestamp: new Date().toISOString(),
  label: null,
});

export function PersonalDatasets() {
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [id, setId] = useState("");
  const [detail, setDetail] = useState<Dataset | null>(null);
  const [name, setName] = useState("");
  const [samples, setSamples] = useState(1000);
  const [seed, setSeed] = useState(42);
  const [row, setRow] = useState<Row>(emptyRow);
  const [personalPrediction, setPersonalPrediction] = useState<{
    score: number;
    prediction: number;
    threshold: number;
  } | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [rowErrors, setRowErrors] = useState<Record<string, string[]>>({});
  const cardIsReal = looksLikeRealCardNumber(row.cardId);
  const rowErrorsFor = (key: string) =>
    key === "cardId" && cardIsReal ? [realCardMessage] : rowErrors[key];
  const list = useCallback(
    async () => setDatasets(await api<Dataset[]>(base + "/datasets")),
    [],
  );
  useEffect(() => {
    list().catch((e: Error) => setError(e.message));
  }, [list]);
  useEffect(() => {
    if (!id) {
      setDetail(null);
      return;
    }
    let active = true;
    const controller = new AbortController();
    const load = async () => {
      try {
        const d = await api<Dataset>(`${base}/datasets/${id}`, {
          signal: controller.signal,
        });
        if (active) setDetail(d);
      } catch (e) {
        if (active && !controller.signal.aborted)
          setError((e as Error).message);
      }
    };
    setDetail(null);
    setPersonalPrediction(null);
    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [id]);
  // Chỉ thăm dò khi đang huấn luyện; dừng ngay khi trạng thái đã kết thúc (ready/failed).
  const training = detail?.status === "training";
  useEffect(() => {
    if (!id || !training) return;
    let active = true;
    let inFlight = false;
    const controller = new AbortController();
    const timer = setInterval(async () => {
      if (document.hidden || inFlight) return;
      inFlight = true;
      try {
        const d = await api<Dataset>(`${base}/datasets/${id}`, {
          signal: controller.signal,
        });
        if (active) {
          setDetail(d);
          if (d.status !== "training") void list().catch(() => {});
        }
      } catch {
        /* Lỗi tạm thời: thử lại ở chu kỳ sau. */
      } finally {
        inFlight = false;
      }
    }, 3000);
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
    };
  }, [id, training, list]);
  const act = async (task: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setMessage("");
    setRowErrors({});
    try {
      await task();
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.fieldErrors).length) {
        setRowErrors(e.fieldErrors);
        setError(
          describeFieldErrors(e.fieldErrors, transactionFieldLabels, e.message),
        );
      } else setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const command = async (cmd: string, body: unknown, success: string) => {
    setPersonalPrediction(null);
    await post(`${base}/datasets/${id}/${cmd}`, body);
    setDetail(await api<Dataset>(`${base}/datasets/${id}`));
    await list();
    setMessage(success);
  };
  const disabled = busy || detail?.status === "training";
  return (
    <section className="panel workspace-panel">
      <h2>Bộ dữ liệu của tôi</h2>
      <p>
        Tạo bộ dữ liệu riêng bằng cách nhập giao dịch có nhãn hoặc sinh dữ liệu
        mô phỏng. Dữ liệu này tách khỏi lịch sử giao dịch trên website.
      </p>
      <details className="ai-explanation">
        <summary>Giải thích</summary>
        <p className="workspace-note">
          Dữ liệu tự sinh luôn được ghi là mô phỏng. Nhãn người dùng nhập chưa
          được xác minh độc lập. Train xong, Admin có thể làm mới danh sách và
          chọn áp dụng cho Hybrid ở phía trên. Train lại không tự đổi bản đang
          áp dụng.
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
      <form
        className="workspace-create"
        onSubmit={(e) => {
          e.preventDefault();
          void act(async () => {
            const d = await post<Dataset>(base + "/datasets", { name });
            await list();
            setId(d.id);
            setName("");
            setMessage(
              "Đã tạo bộ dữ liệu. Thêm giao dịch hoặc sinh dữ liệu bên dưới.",
            );
          });
        }}
      >
        <label>
          Tên bộ dữ liệu
          <input
            required
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ví dụ: Thử nghiệm giao dịch tháng 11"
          />
        </label>
        <button className="button primary" disabled={busy || !name.trim()}>
          Tạo bộ dữ liệu
        </button>
      </form>
      <label>
        Chọn bộ dữ liệu
        <select
          value={id}
          disabled={busy}
          onChange={(e) => {
            setId(e.target.value);
            setError("");
            setMessage("");
          }}
        >
          <option value="">Chọn bộ dữ liệu của bạn</option>
          {datasets.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      {!datasets.length && (
        <p className="helper">
          Bạn chưa tạo bộ dữ liệu nào. Đặt tên và nhấn Tạo bộ dữ liệu để bắt
          đầu.
        </p>
      )}
      {detail && (
        <>
          <h3>{detail.name}</h3>
          <p>
            <strong>{statusLabels[detail.status] || detail.status}</strong> ·{" "}
            {detail.rowCount} giao dịch · {detail.labelledCount} có nhãn ·{" "}
            {detail.fraudCount} nhãn gian lận
          </p>
          {detail.containsSynthetic && (
            <details className="ai-explanation">
              <summary>Giải thích</summary>
              <p className="helper">
                Bộ này có dữ liệu mô phỏng. Kết quả không chứng minh hiệu quả
                phát hiện gian lận thực tế.
              </p>
            </details>
          )}
          {detail.error && (
            <div className="error" role="alert">
              {detail.error}
            </div>
          )}
          <form
            className="workspace-generate"
            onSubmit={(e) => {
              e.preventDefault();
              void act(() =>
                command(
                  "generate",
                  { samples, seed },
                  "Đã sinh giao dịch mô phỏng cùng nhãn. Có thể tải CSV hoặc huấn luyện.",
                ),
              );
            }}
          >
            <h3>Sinh dữ liệu mô phỏng</h3>
            <div className="form-grid">
              <label>
                Số giao dịch từ 1000 đến 10000
                <input
                  type="number"
                  min={1000}
                  max={10000}
                  required
                  value={samples}
                  disabled={disabled}
                  onChange={(e) => setSamples(Number(e.target.value))}
                />
              </label>
              <label>
                Seed từ 0 đến 2147483647
                <input
                  type="number"
                  min={0}
                  max={2147483647}
                  required
                  value={seed}
                  disabled={disabled}
                  onChange={(e) => setSeed(Number(e.target.value))}
                />
              </label>
            </div>
            <details className="ai-explanation">
              <summary>Giải thích</summary>
              <p className="helper">
                Cùng seed cho cùng mẫu mô phỏng. Mỗi bộ được sinh một lần; có
                thể tiếp tục thêm giao dịch thủ công. Tối đa 10.000 giao dịch
                mỗi bộ.
              </p>
            </details>
            <button className="button" disabled={disabled}>
              Sinh giao dịch vào bộ này
            </button>
          </form>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (cardIsReal) {
                setError(realCardMessage);
                return;
              }
              void act(async () => {
                await command("rows", row, "Đã thêm giao dịch vào bộ dữ liệu.");
                setRow((r) => ({ ...r, timestamp: new Date().toISOString() }));
              });
            }}
          >
            <h3>Nhập một giao dịch</h3>
            <div className="form-grid">
              {(
                [
                  ["userId", "Mã người dùng"],
                  ["merchant", "Merchant"],
                  ["cardId", "Mã thẻ thử nghiệm (không nhập số thẻ thật)"],
                  ["deviceId", "Mã thiết bị"],
                  ["ipAddress", "Địa chỉ IP"],
                  ["country", "Quốc gia truy cập (hai chữ hoa)"],
                  ["merchantCountry", "Quốc gia merchant (hai chữ hoa)"],
                  ["timestamp", "Thời gian ISO 8601 có múi giờ"],
                ] as const
              ).map(([key, label]) => (
                <label key={key}>
                  {label}
                  <input
                    required
                    maxLength={
                      key === "timestamp"
                        ? 50
                        : key === "country" || key === "merchantCountry"
                          ? 2
                          : key === "cardId"
                            ? 64
                            : key === "userId"
                              ? 80
                              : key === "ipAddress"
                                ? 60
                                : 120
                    }
                    value={row[key]}
                    disabled={disabled}
                    placeholder={
                      key === "ipAddress"
                        ? "192.0.2.1"
                        : key === "cardId"
                          ? "tok_demo_01"
                          : undefined
                    }
                    title={
                      key === "country" || key === "merchantCountry"
                        ? "Mã quốc gia ISO gồm 2 chữ cái in hoa, ví dụ US"
                        : undefined
                    }
                    pattern={
                      key === "country" || key === "merchantCountry"
                        ? "[A-Z]{2}"
                        : undefined
                    }
                    aria-invalid={rowErrorsFor(key)?.length ? true : undefined}
                    aria-describedby={
                      rowErrorsFor(key)?.length ? `row-${key}-error` : undefined
                    }
                    onChange={(e) =>
                      setRow({
                        ...row,
                        [key]:
                          key === "country" || key === "merchantCountry"
                            ? e.target.value.toUpperCase()
                            : e.target.value,
                      })
                    }
                  />
                  <FieldError
                    id={`row-${key}-error`}
                    messages={rowErrorsFor(key)}
                  />
                </label>
              ))}
              <label>
                Số tiền USD
                <input
                  required
                  type="number"
                  min={0.01}
                  max={1e7}
                  step={0.01}
                  value={row.amount}
                  disabled={disabled}
                  onChange={(e) =>
                    setRow({ ...row, amount: Number(e.target.value) })
                  }
                />
              </label>
              <label>
                Nhóm merchant (MCC)
                <select
                  value={row.category}
                  disabled={disabled}
                  onChange={(e) => setRow({ ...row, category: e.target.value })}
                >
                  {merchantCategories.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Kênh thanh toán
                <select
                  value={row.channel}
                  disabled={disabled}
                  onChange={(e) =>
                    setRow({
                      ...row,
                      channel: e.target.value,
                      threeDsVerified:
                        e.target.value === "CARD_NOT_PRESENT" &&
                        row.threeDsVerified,
                    })
                  }
                >
                  {cardChannels.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              {row.channel === "CARD_NOT_PRESENT" && (
                <label className="checkbox-field">
                  <input
                    type="checkbox"
                    checked={row.threeDsVerified}
                    disabled={disabled}
                    onChange={(e) =>
                      setRow({ ...row, threeDsVerified: e.target.checked })
                    }
                  />
                  Đã xác thực 3-D Secure
                </label>
              )}
              <label>
                Nhãn kết luận
                <select
                  value={row.label == null ? "" : row.label}
                  disabled={disabled}
                  onChange={(e) =>
                    setRow({
                      ...row,
                      label:
                        e.target.value === "" ? null : Number(e.target.value),
                    })
                  }
                >
                  <option value="">Chưa xác định</option>
                  <option value="0">Hợp lệ</option>
                  <option value="1">Gian lận</option>
                </select>
              </label>
            </div>
            <details className="ai-explanation">
              <summary>Giải thích</summary>
              <p className="helper">
                Chỉ gán nhãn khi có căn cứ. Mẫu Chưa xác định vẫn được lưu nhưng
                không dùng để train.
              </p>
            </details>
            <button className="button" disabled={disabled}>
              Thêm giao dịch
            </button>
            {detail.status === "ready" && (
              <button
                className="button"
                type="button"
                disabled={disabled}
                onClick={() =>
                  void act(async () => {
                    setPersonalPrediction(null);
                    setPersonalPrediction(
                      await post(`${base}/datasets/${id}/predict`, row),
                    );
                  })
                }
              >
                Chấm thử với mô hình của bộ này
              </button>
            )}
            {personalPrediction && (
              <p className="workspace-result" role="status">
                Điểm {decimal(personalPrediction.score)} · Ngưỡng{" "}
                {decimal(personalPrediction.threshold)} · Dự đoán{" "}
                {personalPrediction.prediction === 1 ? "gian lận" : "hợp lệ"}.
                Chấm thử không lưu thêm giao dịch.
              </p>
            )}
          </form>
          <div className="workspace-actions">
            <button
              className="button primary"
              disabled={disabled || detail.labelledCount < 500}
              onClick={() =>
                void act(() =>
                  command(
                    "train",
                    {},
                    "Đã bắt đầu huấn luyện nền. Kết quả sẽ tự cập nhật tại đây.",
                  ),
                )
              }
            >
              {detail.status === "training"
                ? "Đang huấn luyện…"
                : "Huấn luyện bộ dữ liệu này"}
            </button>
            <button
              className="button"
              disabled={busy || detail.rowCount === 0}
              onClick={() =>
                void act(async () => {
                  const { blob, filename } = await apiBlob(
                    `${base}/datasets/${id}/csv`,
                  );
                  saveBlob(blob, filename ?? "fraudshield-dataset.csv");
                })
              }
            >
              Tải bộ dữ liệu CSV
            </button>
            <button
              className="button"
              disabled={disabled}
              onClick={() => {
                if (
                  window.confirm(
                    `Xóa bộ dữ liệu "${detail.name}" và mô hình riêng của bộ này?`,
                  )
                )
                  void act(async () => {
                    await api(`${base}/datasets/${id}`, { method: "DELETE" });
                    setId("");
                    await list();
                    setMessage("Đã xóa bộ dữ liệu.");
                  });
              }}
            >
              Xóa bộ dữ liệu
            </button>
          </div>
          <details className="ai-explanation">
            <summary>Giải thích</summary>
            <p className="helper">
              Cần ít nhất 500 mẫu có nhãn, đủ cả hai lớp trong từng tập train,
              validation và test theo thời gian. Có thể rời tab rồi quay lại xem
              tiến độ.
            </p>
          </details>
          {detail.metrics && <ModelReport report={detail.metrics} />}
          {!!detail.preview?.length && (
            <>
              <h3>20 giao dịch được thêm gần nhất</h3>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Người dùng</th>
                      <th scope="col">Số tiền</th>
                      <th scope="col">Thời gian</th>
                      <th scope="col">Nhãn</th>
                      <th scope="col">Nguồn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.preview.map((r, i) => (
                      <tr key={i}>
                        <td>{r.userId}</td>
                        <td>{money(r.amount, r.currency)}</td>
                        <td>{localDateTime(r.timestamp)}</td>
                        <td>
                          {r.label == null
                            ? "Chưa xác định"
                            : r.label === 1
                              ? "Gian lận"
                              : "Hợp lệ"}
                        </td>
                        <td>
                          {r.origin === "synthetic" ? "Mô phỏng" : "Nhập tay"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
