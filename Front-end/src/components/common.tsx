import { RefreshCw, ScanLine, X } from "lucide-react";
import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function decisionLabel(value: string): string {
  switch (value) {
    case "ALLOW":
      return "Cho phép";
    case "REVIEW":
      return "Cần kiểm tra";
    case "BLOCK":
      return "Đề xuất chặn";
    default:
      return `Chưa có nhãn quyết định (${value})`;
  }
}
export function DecisionBadge({ value }: { value: string }) {
  const known = ["ALLOW", "REVIEW", "BLOCK"].includes(value);
  return (
    <span className={`badge ${known ? value.toLowerCase() : "neutral"}`}>
      <i aria-hidden="true" />
      {known ? `${value} · ` : ""}
      {decisionLabel(value)}
    </span>
  );
}
export function RefreshButton({
  onClick,
  loading,
  disabled,
  label = "Làm mới",
}: {
  onClick: () => void | Promise<void>;
  loading: boolean;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      className="button"
      onClick={() => void onClick()}
      disabled={loading || disabled}
      aria-busy={loading}
    >
      <RefreshCw
        size={16}
        aria-hidden="true"
        className={loading ? "spin" : undefined}
      />
      {label}
      {loading && (
        <span className="sr-only" role="status">
          Đang làm mới…
        </span>
      )}
    </button>
  );
}

type ModalProps = {
  title: string;
  labelledBy: string;
  onClose: () => void;
  busy: boolean;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  initialFocus?: "cancel";
};
export function Modal({
  title,
  labelledBy,
  onClose,
  busy,
  children,
  footer,
  className = "",
  initialFocus,
}: ModalProps) {
  const overlay = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const state = useRef({ busy, onClose });
  const backdropDown = useRef(false);
  useLayoutEffect(() => {
    state.current = { busy, onClose };
  });
  useLayoutEffect(() => {
    const root = overlay.current!;
    const dialog = panel.current!;
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const openerKey = opener?.dataset.modalOpener;
    const originalHash = location.hash.split("?")[0];
    const background = Array.from(document.body.children).filter(
      (el): el is HTMLElement => el instanceof HTMLElement && el !== root,
    );
    const inert = background.map((el) => el.inert);
    background.forEach((el) => {
      el.inert = true;
    });
    const { overflow, paddingRight } = document.body.style;
    const scrollX = window.scrollX,
      scrollY = window.scrollY;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    if (scrollbar > 0)
      document.body.style.paddingRight = `${parseFloat(getComputedStyle(document.body).paddingRight) + scrollbar}px`;
    document.body.style.overflow = "hidden";
    const focusable = () =>
      Array.from(
        dialog.querySelectorAll<HTMLElement>(
          "button, a[href], input, select, textarea, summary, [tabindex]",
        ),
      ).filter(
        (el) =>
          el.tabIndex >= 0 &&
          !el.matches(":disabled, [hidden]") &&
          el.getClientRects().length > 0,
      );
    const focusFirst = () => {
      const preferred =
        initialFocus === "cancel"
          ? dialog.querySelector<HTMLElement>("[data-modal-cancel]")
          : null;
      (preferred ?? focusable()[0] ?? dialog).focus();
    };
    // Keep cancellation the initial focus for confirmations.
    focusFirst();
    const keydown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (!state.current.busy) state.current.onClose();
      }
      if (e.key === "Tab") {
        const items = focusable(),
          first = items[0],
          last = items[items.length - 1];
        if (!first) {
          e.preventDefault();
          dialog.focus();
        } else if (
          e.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === dialog)
        ) {
          e.preventDefault();
          last.focus();
        } else if (
          !e.shiftKey &&
          (document.activeElement === last || document.activeElement === dialog)
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    const focusin = (e: FocusEvent) => {
      if (!dialog.contains(e.target as Node))
        (focusable()[0] ?? dialog).focus();
    };
    document.addEventListener("keydown", keydown, true);
    document.addEventListener("focusin", focusin);
    return () => {
      document.removeEventListener("keydown", keydown, true);
      document.removeEventListener("focusin", focusin);
      background.forEach((el, i) => {
        el.inert = inert[i];
      });
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      window.scrollTo(scrollX, scrollY);
      const changedPage = location.hash.split("?")[0] !== originalHash;
      const fallback = openerKey
        ? document.querySelector<HTMLElement>(
            `[data-modal-opener="${openerKey}"]`,
          )
        : null;
      const target = changedPage
        ? document.querySelector<HTMLElement>("main h1")
        : opener?.isConnected && !opener.matches(":disabled")
          ? opener
          : (fallback ?? document.querySelector<HTMLElement>("main h1"));
      target?.focus();
    };
  }, [initialFocus]);
  useLayoutEffect(() => {
    if (busy && !panel.current?.contains(document.activeElement))
      panel.current?.focus();
    else if (busy && document.activeElement?.matches(":disabled"))
      panel.current?.focus();
  }, [busy]);
  return createPortal(
    <div
      ref={overlay}
      className="overlay"
      onPointerDown={(e) => {
        backdropDown.current = e.target === e.currentTarget;
      }}
      onPointerUp={(e) => {
        if (
          backdropDown.current &&
          e.target === e.currentTarget &&
          !state.current.busy
        )
          state.current.onClose();
        backdropDown.current = false;
      }}
    >
      <section
        ref={panel}
        className={`modal ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-busy={busy}
        tabIndex={-1}
      >
        <div className="modal-heading">
          <h2 id={labelledBy}>{title}</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Đóng"
          >
            <X />
          </button>
        </div>
        {children}
        {busy && (
          <span className="sr-only" role="status">
            Đang xử lý…
          </span>
        )}
        {footer}
      </section>
    </div>,
    document.body,
  );
}
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  onConfirm,
  onClose,
  busy,
}: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
  busy: boolean;
}) {
  const id = useId();
  const confirming = useRef(false);
  return (
    <Modal
      title={title}
      labelledBy={id}
      busy={busy}
      onClose={onClose}
      className="confirm"
      initialFocus="cancel"
      footer={
        <div className="actions modal-actions">
          <button
            type="button"
            className="button"
            data-modal-cancel
            disabled={busy}
            onClick={onClose}
          >
            Huỷ
          </button>
          <button
            type="button"
            className="button primary"
            disabled={busy}
            onClick={async () => {
              if (busy || confirming.current) return;
              confirming.current = true;
              try {
                await onConfirm();
              } finally {
                confirming.current = false;
              }
            }}
          >
            {confirmLabel}
          </button>
        </div>
      }
    >
      {children}
    </Modal>
  );
}
export function Badge({ value, label }: { value: string; label?: string }) {
  return (
    <span className={"badge " + value.toLowerCase()}>
      <i aria-hidden="true" />
      {label ?? value}
    </span>
  );
}
/** Trạng thái dịch vụ AI bằng tiếng Việt (backend trả Ready / Unavailable / Loading). */
export const aiStatusLabel = (status: string) =>
  status === "Ready"
    ? "Sẵn sàng"
    : status === "Loading" || status === "Đang kiểm tra"
      ? "Đang kiểm tra…"
      : "Không khả dụng";
/** Lỗi của một trường, đặt ngay dưới ô nhập; ô nhập trỏ tới id này bằng aria-describedby. */
export function FieldError({
  id,
  messages,
}: {
  id: string;
  messages?: string[];
}) {
  if (!messages?.length) return null;
  return (
    <small id={id} className="field-error">
      {messages.join(" ")}
    </small>
  );
}
/** Tóm tắt lỗi theo nhãn tiếng Việt: "Dữ liệu chưa hợp lệ — Số tiền USD: …; Mã thẻ: …". */
export function describeFieldErrors(
  fieldErrors: Record<string, string[]>,
  labels: Record<string, string>,
  fallback: string,
): string {
  const entries = Object.entries(fieldErrors);
  if (!entries.length) return fallback;
  return (
    "Dữ liệu chưa hợp lệ — " +
    entries
      .map(([key, messages]) => `${labels[key] ?? key}: ${messages.join(" ")}`)
      .join("; ")
  );
}
export function Empty({ text, detail }: { text: string; detail: string }) {
  return (
    <div className="empty">
      <ScanLine size={30} />
      <strong>{text}</strong>
      <p>{detail}</p>
    </div>
  );
}
