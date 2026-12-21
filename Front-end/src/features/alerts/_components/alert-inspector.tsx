import { useEffect, useRef, useState } from "react";
import { decisionLabel } from "../../../components/common";
import {
  ApiError,
  api,
  localDateTime,
  money,
  percent,
  watchlistKinds,
  type Evaluation,
} from "../../../shared/services/api";
import { RiskFindings } from "../../transactions/_components/risk-findings";
import {
  alertCommand,
  getAlert,
  resolutionLabels,
  stateLabels,
  type AlertDetail,
  type AlertEvent,
  type AlertTimeline,
  type AlertUser,
} from "../_services/services";
import {
  EventChanges,
  EvidenceList,
  PriorityBadge,
  actionLabels,
  alertSourceLabels,
  displayDate,
  eventLabels,
  formatDuration,
  useNow,
} from "./alert-helpers";

export function AlertInspector({
  id,
  onClose,
  onChanged,
}: {
  id: string;
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [detail, setDetail] = useState<AlertDetail | null>(null);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [users, setUsers] = useState<AlertUser[]>([]);
  const [events, setEvents] = useState<AlertEvent[]>([]);
  const [timelinePage, setTimelinePage] = useState(1);
  const [timelineTotal, setTimelineTotal] = useState(0);
  const [action, setAction] = useState("");
  const [reason, setReason] = useState("");
  const [owner, setOwner] = useState("");
  const [priority, setPriority] = useState("P1");
  const [until, setUntil] = useState("");
  const [waitingType, setWaitingType] = useState("ExternalInformation");
  const [closure, setClosure] = useState("InsufficientEvidence");
  const [evidenceRef, setEvidenceRef] = useState("");
  const [evidenceSource, setEvidenceSource] = useState("InternalRecord");
  const [evidenceDescription, setEvidenceDescription] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [syncError, setSyncError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [lastSync, setLastSync] = useState(0);
  const now = useNow(10000);
  const [stale, setStale] = useState(true);
  // Preserve requestId and exact payload for a deliberate retry after an uncertain network result.
  const pending = useRef<{
    command: string;
    body: Record<string, unknown>;
  } | null>(null);
  const [uncertain, setUncertain] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
    return () => dialog.current?.close();
  }, []);
  // Người phụ trách và giao dịch gốc không đổi trong lúc xử lý: tải một lần, không lặp theo chu kỳ.
  useEffect(() => {
    const controller = new AbortController();
    api<AlertUser[]>("/alerts/users", { signal: controller.signal })
      .then((people) => setUsers(people))
      .catch(() => {
        /* Danh sách phân công trống; lỗi đồng bộ hiển thị ở luồng chính. */
      });
    return () => controller.abort();
  }, []);
  const transactionId = detail?.alert.transactionId;
  useEffect(() => {
    if (!transactionId) return;
    const controller = new AbortController();
    api<Evaluation>(`/transactions/${transactionId}`, {
      signal: controller.signal,
    })
      .then((tx) => setEvaluation(tx))
      .catch(() => {
        /* Giữ phần cảnh báo; chi tiết giao dịch là thông tin phụ. */
      });
    return () => controller.abort();
  }, [transactionId]);
  useEffect(() => {
    let active = true;
    let controller: AbortController | null = null;
    const load = async () => {
      controller?.abort();
      const c = new AbortController();
      controller = c;
      try {
        const [result, timeline] = await Promise.all([
          getAlert(id, c.signal),
          api<AlertTimeline>(
            `/alerts/${id}/timeline?page=${timelinePage}&size=20`,
            { signal: c.signal },
          ),
        ]);
        if (active && !c.signal.aborted) {
          setDetail((old) =>
            !old || result.alert.version >= old.alert.version ? result : old,
          );
          setEvents(timeline.items);
          setTimelineTotal(timeline.total);
          setLastSync(Date.now());
          setStale(false);
          setSyncError("");
        }
      } catch (e) {
        if (active && !c.signal.aborted) {
          setStale(true);
          setSyncError((e as Error).message);
        }
      }
    };
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 10000);
    const focus = () => {
      if (!document.hidden) void load();
    };
    const offline = () => setStale(true);
    window.addEventListener("focus", focus);
    window.addEventListener("online", focus);
    window.addEventListener("offline", offline);
    document.addEventListener("visibilitychange", focus);
    return () => {
      active = false;
      controller?.abort();
      clearInterval(timer);
      window.removeEventListener("focus", focus);
      window.removeEventListener("online", focus);
      window.removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", focus);
    };
  }, [id, timelinePage, refresh]);
  async function send(retry = false) {
    if (!detail) return;
    let operation = retry ? pending.current : null;
    if (!operation) {
      const body: Record<string, unknown> = {
        requestId: crypto.randomUUID(),
        expectedVersion: detail.alert.version,
      };
      if (
        [
          "assign",
          "release",
          "priority",
          "escalate",
          "reopen",
          "wait",
        ].includes(action)
      )
        body.reason = reason;
      if (["assign", "reopen"].includes(action))
        body.ownerUserId = Number(owner);
      if (action === "priority") body.priority = priority;
      if (action === "wait") {
        body.waitingType = waitingType;
        body.waitingUntil = until ? new Date(until).toISOString() : null;
      }
      if (["close", "notes"].includes(action)) body.notes = reason;
      if (action === "close") {
        body.closureReasonCode = closure;
        body.resolution = (
          {
            InsufficientEvidence: "Unknown",
            ConflictingEvidence: "Disputed",
            FraudConfirmed: "Fraud",
            LegitimateConfirmed: "Legitimate",
          } as Record<string, string>
        )[closure];
        if (evidenceRef || evidenceDescription)
          body.evidence = [
            {
              sourceType: evidenceSource,
              reference: evidenceRef,
              description: evidenceDescription,
              capturedAt: detail.serverNow,
            },
          ];
      }
      operation = { command: action, body };
      pending.current = operation;
    }
    setBusy(true);
    setError("");
    try {
      const result = await alertCommand(id, operation.command, operation.body);
      setDetail((old) =>
        old && result.alert.version >= old.alert.version
          ? { ...old, alert: result.alert, allowedActions: [] }
          : old,
      );
      pending.current = null;
      setUncertain(false);
      setAction("");
      setReason("");
      setEvidenceRef("");
      setEvidenceDescription("");
      setRefresh((n) => n + 1);
      await onChanged();
    } catch (e) {
      if (e instanceof ApiError && e.status < 500) {
        pending.current = null;
        setUncertain(false);
        if (e.status === 409) {
          setAction("");
          setRefresh((n) => n + 1);
          setError(
            "Cảnh báo đã thay đổi. Đã yêu cầu tải lại; hãy kiểm tra trước khi thao tác tiếp. Ghi chú nháp vẫn được giữ.",
          );
        } else setError(e.message);
      } else {
        setUncertain(true);
        setStale(true);
        setError(
          "Chưa xác định kết quả thao tác. Có thể thử lại chính lệnh cũ bằng nút bên dưới; không gửi quyết định mới.",
        );
      }
    } finally {
      setBusy(false);
    }
  }
  const a = detail?.alert;
  const staleNow = stale || now - lastSync > 30000;
  const needsReason =
    !!action && !["claim", "start", "resume"].includes(action);
  const confirmed =
    closure === "FraudConfirmed" || closure === "LegitimateConfirmed";
  return (
    <dialog
      ref={dialog}
      className="modal detail alert-dialog"
      aria-labelledby="alert-title"
      onCancel={(e) => {
        if (busy || uncertain) e.preventDefault();
        else onClose();
      }}
    >
      <div className="modal-heading">
        <div>
          <h2 id="alert-title">Xử lý cảnh báo</h2>
          <p>{id}</p>
        </div>
        <button
          disabled={busy || uncertain}
          onClick={onClose}
          aria-label="Đóng cửa sổ"
        >
          ×
        </button>
      </div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {syncError && (
        <div className="error" role="alert">
          Lỗi đồng bộ: {syncError}
        </div>
      )}
      {uncertain && (
        <div className="notice">
          Giữ nguyên requestId cho lần thử lại.
          <button
            className="button"
            disabled={busy}
            onClick={() => void send(true)}
          >
            Thử lại lệnh cũ
          </button>
          <button
            className="button"
            disabled={busy}
            onClick={() => {
              pending.current = null;
              setUncertain(false);
              setAction("");
              setRefresh((n) => n + 1);
            }}
          >
            Đối soát trạng thái, bỏ lệnh chờ
          </button>
        </div>
      )}
      {a && detail && (
        <>
          <p className="alert-sync" role="status">
            {lastSync
              ? `Đồng bộ: ${displayDate(new Date(lastSync).toISOString())}`
              : "Chưa đồng bộ"}
            {staleNow && <strong> · Dữ liệu có thể đã cũ</strong>}
          </p>
          <div className="detail-summary">
            <div>
              <h3>
                {stateLabels[a.status]} · <PriorityBadge value={a.priority} />
              </h3>
              <p>Phụ trách: {detail.ownerName ?? "Chưa nhận"}</p>
              <p>
                Vòng xử lý {a.handlingEpisode} · Phiên bản {a.version}
              </p>
            </div>
            <span className="badge">
              {a.status === "Closed"
                ? resolutionLabels[a.resolution]
                : "Chưa kết luận"}
            </span>
          </div>
          <p className="helper">
            Hạn xử lí: {displayDate(a.dueAt)} · Tính liên tục 24/7
            <br />
            {a.status === "Closed"
              ? `Đóng: ${displayDate(a.closedAt!)} · ${a.closedWithinSla ? "Đúng hạn xử lí" : "Quá hạn xử lí"}`
              : (() => {
                  const left =
                    new Date(a.dueAt).getTime() -
                    (new Date(detail.serverNow).getTime() +
                      Math.max(0, now - lastSync));
                  return left <= 0
                    ? `Đã quá hạn xử lí ${formatDuration(left)}`
                    : `Còn ${formatDuration(left)} đến hạn xử lí`;
                })()}
            <br />
            Nguồn: {alertSourceLabels[a.sourceType] ?? a.sourceType} · Ưu tiên:{" "}
            {a.priorityReason}
          </p>
          {a.waitingUntil && (
            <p>
              Chờ đến {displayDate(a.waitingUntil)}: {a.waitingReason}
            </p>
          )}
          {a.escalationReason && <p>Chuyển cấp: {a.escalationReason}</p>}
          {a.closureNotes && <p>Lý do đóng: {a.closureNotes}</p>}
          {(detail.transactions?.length ?? 0) > 1 && (
            <details open>
              <summary>
                Case theo thẻ: {detail.transactions!.length} giao dịch
              </summary>
              <p className="helper">
                Giao dịch cần kiểm tra cùng thẻ được gom vào cảnh báo đang mở;
                kết luận khi đóng áp dụng cho cả case.
              </p>
              <ul className="case-transactions">
                {detail.transactions!.map((t) => (
                  <li key={t.transactionId}>
                    <strong>{money(t.amount, t.currency)}</strong> ·{" "}
                    {t.merchant} · {localDateTime(t.timestamp)} ·{" "}
                    {decisionLabel(t.decision)}
                    {t.primary
                      ? " · giao dịch chính"
                      : t.linkReason === "FraudReport"
                        ? " · gom do báo cáo gian lận"
                        : " · gom cùng thẻ"}
                    {t.hasFraudReport && " · có báo cáo gian lận"}
                    <br />
                    <small>{t.transactionId}</small>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {!!detail.watchlist?.length && (
            <details>
              <summary>Danh sách chặn/tin cậy do kết luận này tạo</summary>
              <ul className="case-transactions">
                {detail.watchlist.map((w) => (
                  <li key={w.id}>
                    <strong>
                      {w.listType === "Block" ? "Chặn" : "Tin cậy"}{" "}
                      {watchlistKinds[w.kind] ?? w.kind}
                    </strong>{" "}
                    · {w.valueHash.slice(0, 8)}… ·{" "}
                    {w.revokedAt
                      ? `đã thu hồi ${localDateTime(w.revokedAt)}`
                      : w.expiresAt
                        ? `hết hạn ${localDateTime(w.expiresAt)}`
                        : "không hết hạn"}
                  </li>
                ))}
              </ul>
              <p className="helper">
                Mở lại cảnh báo sẽ thu hồi các mục này. Chặn chỉ đưa giao dịch
                sau vào kiểm tra ưu tiên cao, không chặn tiền thật.
              </p>
            </details>
          )}
          {a.status === "Closed" && a.evidenceJson !== "[]" && (
            <details>
              <summary>Bằng chứng tham chiếu khi đóng</summary>
              <EvidenceList json={a.evidenceJson} />
            </details>
          )}
          {evaluation && (
            <details>
              <summary>
                Giao dịch và đánh giá gốc: {a.transactionId.slice(0, 8)}
              </summary>
              <p className="helper">
                {evaluation.userId} · {evaluation.merchant} ·{" "}
                {money(evaluation.amount, evaluation.currency)} ·{" "}
                {decisionLabel(evaluation.decision)} ·{" "}
                {evaluation.analysisStrategy === "RiskSignals"
                  ? "Phân nhóm dấu hiệu"
                  : percent(evaluation.finalScore ?? 0)}
                <br />
                Quyết định gốc được giữ nguyên. “Đề xuất chặn” không phải lệnh
                chặn tiền thật.
              </p>
              {evaluation.analysisStrategy === "RiskSignals" && (
                <RiskFindings findings={evaluation.riskFindings} />
              )}
              {evaluation.matches.map((m) => (
                <div className="match" key={m.code}>
                  <div>
                    <strong>{m.title}</strong>
                    <p>{m.evidence}</p>
                  </div>
                </div>
              ))}
              {evaluation.reviews.length > 0 && (
                <p className="notice">
                  Có review cũ, chưa xác minh theo quy trình Alert; không tự
                  dùng làm kết luận.
                </p>
              )}
            </details>
          )}
          {a.status !== "Closed" || detail.allowedActions.includes("reopen") ? (
            <form
              className="alert-command"
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              <label>
                Thao tác
                <select
                  aria-label="Thao tác"
                  value={action}
                  disabled={busy || uncertain}
                  onChange={(e) => setAction(e.target.value)}
                >
                  <option value="">Chọn thao tác…</option>
                  {detail.allowedActions.map((c) => (
                    <option key={c} value={c}>
                      {actionLabels[c]}
                    </option>
                  ))}
                </select>
              </label>
              {needsReason && (
                <label>
                  {action === "close"
                    ? "Căn cứ / lý do đóng"
                    : "Lý do / ghi chú"}
                  <textarea
                    required
                    minLength={5}
                    maxLength={1000}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Tối thiểu 5 ký tự; không nhập mật khẩu hoặc dữ liệu cá nhân thô"
                  />
                </label>
              )}
              {["assign", "reopen"].includes(action) && (
                <label>
                  Người phụ trách
                  <select
                    required
                    value={owner}
                    onChange={(e) => setOwner(e.target.value)}
                  >
                    <option value="">Chọn tài khoản</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.username} ({u.role})
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {action === "priority" && (
                <label>
                  Ưu tiên mới
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                  >
                    {["P1", "P2", "P3"].map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </label>
              )}
              {action === "wait" && (
                <>
                  <label>
                    Loại chờ
                    <select
                      value={waitingType}
                      onChange={(e) => setWaitingType(e.target.value)}
                    >
                      <option value="ExternalInformation">
                        Thông tin bổ sung
                      </option>
                      <option value="InternalReview">Đánh giá nội bộ</option>
                      <option value="Other">Khác</option>
                    </select>
                  </label>
                  <label>
                    Hẹn tiếp tục (giờ máy hiện tại, tối đa 7 ngày)
                    <input
                      type="datetime-local"
                      required
                      value={until}
                      onChange={(e) => setUntil(e.target.value)}
                    />
                  </label>
                  <p className="helper">
                    Thời gian chờ vẫn tính vào hạn xử lí. Hết hẹn chờ hoặc quá
                    hạn xử lí sẽ chuyển cấp.
                  </p>
                </>
              )}
              {action === "close" && (
                <>
                  <label>
                    Kết luận và lý do
                    <select
                      value={closure}
                      onChange={(e) => setClosure(e.target.value)}
                    >
                      <option value="InsufficientEvidence">
                        Chưa đủ bằng chứng — Unknown
                      </option>
                      <option value="ConflictingEvidence">
                        Bằng chứng mâu thuẫn — Disputed
                      </option>
                      <option value="FraudConfirmed">
                        Có căn cứ gian lận — Fraud
                      </option>
                      <option value="LegitimateConfirmed">
                        Có căn cứ hợp lệ — Legitimate
                      </option>
                    </select>
                  </label>
                  <p className="helper">
                    Không bị ép chọn hợp lệ khi chưa rõ. Kết luận xử lý không tự
                    chuyển sang huấn luyện AI.
                    {closure === "FraudConfirmed" &&
                      " Đóng là gian lận sẽ đưa mọi thẻ của case vào danh sách chặn (không hết hạn) và thiết bị giao dịch trực tuyến (30 ngày)."}
                    {closure === "LegitimateConfirmed" &&
                      " Đóng là hợp lệ sẽ tin cậy cặp thẻ + thiết bị trong 90 ngày: dấu hiệu truy cập/xuyên biên giới chỉ còn theo dõi, hạn mức và 3-D Secure vẫn kiểm tra."}
                  </p>
                  {confirmed && (
                    <fieldset>
                      <legend>Bằng chứng tham chiếu bắt buộc</legend>
                      <label>
                        Nguồn
                        <select
                          value={evidenceSource}
                          onChange={(e) => setEvidenceSource(e.target.value)}
                        >
                          <option value="InternalRecord">Hồ sơ nội bộ</option>
                          <option value="ManualInvestigation">
                            Điều tra thủ công
                          </option>
                          <option value="Other">Khác</option>
                        </select>
                      </label>
                      <label>
                        Mã tham chiếu
                        <input
                          required
                          maxLength={300}
                          value={evidenceRef}
                          onChange={(e) => setEvidenceRef(e.target.value)}
                        />
                      </label>
                      <label>
                        Mô tả căn cứ
                        <textarea
                          required
                          minLength={5}
                          maxLength={1000}
                          value={evidenceDescription}
                          onChange={(e) =>
                            setEvidenceDescription(e.target.value)
                          }
                        />
                      </label>
                    </fieldset>
                  )}
                </>
              )}
              <button
                className="button primary"
                disabled={
                  !action ||
                  !detail.allowedActions.includes(action) ||
                  busy ||
                  uncertain ||
                  staleNow ||
                  (needsReason && reason.trim().length < 5)
                }
              >
                {" "}
                {busy
                  ? "Đang lưu…"
                  : (actionLabels[action] ?? "Thực hiện")}{" "}
              </button>
            </form>
          ) : null}
          <h3>Lịch sử xử lý</h3>
          {events.map((e) => (
            <article className="review-entry" key={e.id}>
              <strong>
                {eventLabels[e.type] ?? e.type} · v{e.version}
              </strong>
              <p>{e.reason}</p>
              <small>
                {e.actorUserId ? `Tài khoản #${e.actorUserId}` : "Hệ thống"} ·{" "}
                {displayDate(e.at)}
              </small>
              <details>
                <summary>Trước / sau thao tác</summary>
                <EventChanges entry={e} />
              </details>
            </article>
          ))}
          <div className="pagination">
            <span>
              {timelineTotal} sự kiện · Trang {timelinePage}
            </span>
            <div>
              <button
                className="button"
                disabled={timelinePage === 1}
                onClick={() => setTimelinePage((p) => p - 1)}
              >
                Trước
              </button>
              <button
                className="button"
                disabled={timelinePage * 20 >= timelineTotal}
                onClick={() => setTimelinePage((p) => p + 1)}
              >
                Sau
              </button>
            </div>
          </div>
        </>
      )}
    </dialog>
  );
}
