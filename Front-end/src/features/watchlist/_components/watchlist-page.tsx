import { useCallback, useEffect, useState } from "react";
import {
  ConfirmDialog,
  Empty,
  FieldError,
  RefreshButton,
} from "../../../components/common";
import {
  ApiError,
  localDateTime,
  watchlistKinds,
  type WatchlistEntry,
} from "../../../shared/services/api";
import { looksLikeRealCardNumber } from "../../transactions/_schema/schema";
import {
  addWatchlist,
  listWatchlist,
  revokeWatchlist,
} from "../_services/services";

const listLabel = (w: WatchlistEntry) =>
  `${w.listType === "Block" ? "Chặn" : "Tin cậy"} ${(watchlistKinds[w.kind] ?? w.kind).toLocaleLowerCase("vi-VN")}`;

/** Danh sách chặn/tin cậy: sinh khi đóng cảnh báo (gian lận → chặn, hợp lệ → tin cậy) hoặc Admin chặn tay.
 * Mục chặn chỉ đưa giao dịch sau vào kiểm tra ưu tiên cao, không từ chối giao dịch. */
export function WatchlistPage({ canManage }: { canManage: boolean }) {
  const [active, setActive] = useState<"true" | "false" | "">("true"),
    [rows, setRows] = useState<WatchlistEntry[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [kind, setKind] = useState("Card"),
    [value, setValue] = useState(""),
    [reason, setReason] = useState(""),
    [expiresAt, setExpiresAt] = useState(""),
    [busy, setBusy] = useState(false),
    [formError, setFormError] = useState(""),
    [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({}),
    [revoking, setRevoking] = useState<WatchlistEntry | null>(null),
    [revokeReason, setRevokeReason] = useState(""),
    [revokeError, setRevokeError] = useState("");
  const load = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError("");
      try {
        const result = await listWatchlist(
          active === "" ? null : active === "true",
          signal,
        );
        if (!signal?.aborted) setRows(result);
      } catch (e) {
        if (!signal?.aborted) setError((e as Error).message);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [active],
  );
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);
  const panLike = kind === "Card" && looksLikeRealCardNumber(value);
  return (
    <>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Danh sách chặn và tin cậy</h2>
            <p>
              Đóng cảnh báo là gian lận → chặn thẻ (không hết hạn) và thiết bị
              trực tuyến (30 ngày). Đóng là hợp lệ → tin cậy cặp thẻ + thiết bị
              (90 ngày). Mở lại cảnh báo sẽ thu hồi.
            </p>
          </div>
          <RefreshButton
            loading={loading}
            label="Làm mới"
            onClick={() => load()}
          />
        </div>
        <label className="audit-filter">
          Trạng thái
          <select
            value={active}
            onChange={(e) => setActive(e.target.value as typeof active)}
          >
            <option value="true">Đang hiệu lực</option>
            <option value="false">Đã thu hồi hoặc hết hạn</option>
            <option value="">Tất cả</option>
          </select>
        </label>
        {error && (
          <div className="error audit-filter" role="alert">
            {error}
          </div>
        )}
        {message && (
          <p className="workspace-result audit-filter" role="status">
            {message}
          </p>
        )}
        {rows.map((w) => (
          <div className="audit-row watchlist-row" key={w.id}>
            <div>
              <strong>{listLabel(w)}</strong> ·{" "}
              <code>{w.valueHash.slice(0, 12)}…</code>
              <p>{w.reason}</p>
              <p className="helper">
                Tạo {localDateTime(w.createdAt)}
                {w.sourceAlertId
                  ? ` · từ cảnh báo ${w.sourceAlertId.slice(0, 8)}`
                  : " · thêm thủ công"}
                {" · "}
                {w.revokedAt
                  ? `thu hồi ${localDateTime(w.revokedAt)}: ${w.revokeReason ?? ""}`
                  : w.expiresAt
                    ? `hết hạn ${localDateTime(w.expiresAt)}`
                    : "không hết hạn"}
              </p>
            </div>
            {canManage && !w.revokedAt && (
              <button
                type="button"
                className="button"
                onClick={() => {
                  setRevoking(w);
                  setRevokeReason("");
                  setRevokeError("");
                }}
              >
                Thu hồi
              </button>
            )}
          </div>
        ))}
        {!loading && !error && !rows.length && (
          <Empty
            text="Chưa có mục nào"
            detail="Mục được tạo khi đóng cảnh báo có kết luận gian lận hoặc hợp lệ."
          />
        )}
      </section>
      {canManage && (
        <section className="panel workspace-panel watchlist-form">
          <h2>Chặn thủ công</h2>
          <p className="helper">
            Dùng khi ngân hàng phát hành báo mất thẻ hoặc thiết bị bị chiếm
            quyền. Chỉ nhập mã thẻ thử nghiệm — không nhập số thẻ thật; giá trị
            được HMAC trước khi lưu.
          </p>
          <form
            className="form-grid"
            onSubmit={async (event) => {
              event.preventDefault();
              if (busy || panLike) return;
              setBusy(true);
              setFormError("");
              setFieldErrors({});
              setMessage("");
              try {
                await addWatchlist({
                  kind,
                  value: value.trim(),
                  reason: reason.trim(),
                  expiresAt: expiresAt
                    ? new Date(expiresAt).toISOString()
                    : null,
                });
                setValue("");
                setReason("");
                setExpiresAt("");
                setMessage("Đã thêm vào danh sách chặn.");
                await load();
              } catch (e) {
                setFormError((e as Error).message);
                if (e instanceof ApiError) setFieldErrors(e.fieldErrors);
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Loại
              <select
                value={kind}
                disabled={busy}
                onChange={(e) => setKind(e.target.value)}
              >
                <option value="Card">Thẻ</option>
                <option value="Device">Thiết bị</option>
              </select>
            </label>
            <label>
              {kind === "Card" ? "Mã thẻ thử nghiệm" : "Mã thiết bị"}
              <input
                required
                maxLength={kind === "Card" ? 64 : 100}
                value={value}
                disabled={busy}
                aria-invalid={panLike || undefined}
                aria-describedby="watchlist-value-error"
                onChange={(e) => setValue(e.target.value)}
              />
              <FieldError
                id="watchlist-value-error"
                messages={
                  panLike
                    ? ["Có vẻ là số thẻ thật — hãy dùng mã thẻ thử nghiệm."]
                    : fieldErrors.value
                }
              />
            </label>
            <label>
              Hết hạn (để trống = không hết hạn)
              <input
                type="datetime-local"
                value={expiresAt}
                disabled={busy}
                onChange={(e) => setExpiresAt(e.target.value)}
              />
              <FieldError
                id="watchlist-expires-error"
                messages={fieldErrors.expiresAt}
              />
            </label>
            <label className="span-2">
              Lý do
              <textarea
                required
                minLength={5}
                maxLength={500}
                value={reason}
                disabled={busy}
                onChange={(e) => setReason(e.target.value)}
              />
              <FieldError
                id="watchlist-reason-error"
                messages={fieldErrors.reason}
              />
            </label>
            {formError && (
              <div className="error span-2" role="alert">
                {formError}
              </div>
            )}
            <button
              type="submit"
              className="button primary"
              disabled={busy || panLike}
            >
              {busy ? "Đang thêm…" : "Thêm vào danh sách chặn"}
            </button>
          </form>
        </section>
      )}
      {revoking && (
        <ConfirmDialog
          title="Thu hồi mục danh sách"
          confirmLabel={busy ? "Đang thu hồi…" : "Thu hồi"}
          busy={busy}
          onClose={() => setRevoking(null)}
          onConfirm={async () => {
            if (busy) return;
            if (revokeReason.trim().length < 5) {
              setRevokeError("Cần ghi lý do thu hồi (ít nhất 5 ký tự).");
              return;
            }
            setBusy(true);
            setError("");
            try {
              await revokeWatchlist(revoking.id, revokeReason.trim());
              setMessage("Đã thu hồi mục danh sách.");
              setRevoking(null);
              await load();
            } catch (e) {
              setError((e as Error).message);
              setRevoking(null);
            } finally {
              setBusy(false);
            }
          }}
        >
          <p>
            Thu hồi “{listLabel(revoking)}” {revoking.valueHash.slice(0, 12)}…?
            Giao dịch mới sẽ không còn bị đánh dấu theo mục này.
          </p>
          <label>
            Lý do thu hồi (ít nhất 5 ký tự)
            <textarea
              value={revokeReason}
              maxLength={500}
              aria-describedby="watchlist-revoke-error"
              onChange={(e) => setRevokeReason(e.target.value)}
            />
            <FieldError
              id="watchlist-revoke-error"
              messages={revokeError ? [revokeError] : undefined}
            />
          </label>
        </ConfirmDialog>
      )}
    </>
  );
}
