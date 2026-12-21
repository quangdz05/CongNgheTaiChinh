import { useEffect, useState } from "react";
import {
  resolutionLabels,
  stateLabels,
  type AlertEvent,
} from "../_services/services";

export const displayDate = (date: string) =>
  `${new Date(date).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })} (giờ Việt Nam)`;

export function alertTitle(userId: string, merchant: string) {
  const demo =
    /^DEMO-[a-f0-9]{6}-(NORMAL|HIGH|CRITICAL|VELOCITY|RING-\d+)$/.exec(userId);
  if (!demo) return `${merchant} · Khách hàng ${userId}`;
  const names: Record<string, string> = {
    NORMAL: "Giao dịch thông thường",
    HIGH: "Giao dịch giá trị lớn",
    CRITICAL: "Giao dịch giá trị rất lớn",
    VELOCITY: "Nhiều giao dịch liên tiếp",
  };
  return `Demo: ${names[demo[1]] ?? `Nhóm dùng chung thiết bị ${Number(demo[1].split("-")[1]) + 1}`}`;
}

export function EvidenceList({ json }: { json: string }) {
  const records = JSON.parse(json) as {
    sourceType: string;
    reference: string;
    description: string;
    capturedAt: string;
  }[];
  const sources: Record<string, string> = {
    InternalRecord: "Hồ sơ nội bộ",
    ManualInvestigation: "Điều tra thủ công",
    Other: "Khác",
  };
  return (
    <ul>
      {records.map((e, i) => (
        <li key={i}>
          <strong>
            {sources[e.sourceType] ?? e.sourceType}: {e.reference}
          </strong>
          <p>{e.description}</p>
          <small>{displayDate(e.capturedAt)}</small>
        </li>
      ))}
    </ul>
  );
}

export function EventChanges({ entry }: { entry: AlertEvent }) {
  const before = (JSON.parse(entry.beforeJson) ?? {}) as Record<
    string,
    unknown
  >;
  const after = JSON.parse(entry.afterJson) as Record<string, unknown>;
  const fields: Record<string, string> = {
    status: "Trạng thái",
    ownerUserId: "Người phụ trách",
    priority: "Ưu tiên",
    resolution: "Kết luận",
    dueAt: "Hạn xử lí",
    waitingUntil: "Hẹn tiếp tục",
    closureNotes: "Căn cứ đóng",
    escalationReason: "Lý do chuyển cấp",
    handlingEpisode: "Vòng xử lý",
  };
  const format = (key: string, value: unknown) => {
    if (value == null) return "—";
    if (key === "status") return stateLabels[String(value)] ?? String(value);
    if (key === "resolution")
      return resolutionLabels[String(value)] ?? String(value);
    if (key === "ownerUserId") return `Tài khoản #${value}`;
    if (key === "dueAt" || key === "waitingUntil")
      return displayDate(String(value));
    return String(value);
  };
  return (
    <dl className="alert-changes">
      {Object.entries(fields)
        .filter(([key]) => before[key] !== after[key])
        .map(([key, label]) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>
              {format(key, before[key])} → {format(key, after[key])}
            </dd>
          </div>
        ))}
    </dl>
  );
}
export const actionLabels: Record<string, string> = {
  claim: "Nhận việc",
  start: "Bắt đầu điều tra",
  wait: "Chờ thông tin",
  resume: "Tiếp tục",
  assign: "Phân công / giao lại",
  release: "Giải phóng",
  priority: "Đổi ưu tiên",
  escalate: "Chuyển cấp",
  close: "Đóng cảnh báo",
  reopen: "Mở lại",
  notes: "Thêm ghi chú",
};
export const eventLabels: Record<string, string> = {
  Created: "Tạo cảnh báo",
  ImportedLegacy: "Nhập dữ liệu cũ",
  Claimed: "Nhận việc",
  Started: "Bắt đầu điều tra",
  WaitingEntered: "Chờ thông tin",
  Resumed: "Tiếp tục",
  Reassigned: "Phân công",
  Released: "Giải phóng",
  PriorityChanged: "Đổi ưu tiên",
  Escalated: "Chuyển cấp",
  Closed: "Đóng",
  Reopened: "Mở lại",
  NoteAdded: "Ghi chú",
  TransactionLinked: "Gom giao dịch cùng thẻ vào case",
  FraudReportReceived: "Nhận báo cáo gian lận",
};
export const alertSourceLabels: Record<string, string> = {
  Rules: "Luật",
  Hybrid: "Hybrid (luật hoặc AI)",
  AiUnavailableFallback: "AI không khả dụng, chuyển kiểm tra",
  ImportedLegacy: "Dữ liệu cũ",
  FraudReport: "Báo cáo gian lận đến sau",
};

/** Đồng hồ cục bộ cập nhật theo chu kỳ; chỉ component dùng hook này render lại. */
export function useNow(intervalMs: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/** "1 giờ 5 phút", "12 phút", "2 ngày 3 giờ" (làm tròn xuống theo phút). */
export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.floor(Math.abs(ms) / 60000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days) return `${days} ngày${hours ? ` ${hours} giờ` : ""}`;
  if (hours) return `${hours} giờ${mins ? ` ${mins} phút` : ""}`;
  return mins ? `${mins} phút` : "dưới 1 phút";
}

/**
 * Thời gian còn lại tới hạn xử lí theo đồng hồ server (offset = serverNow − giờ máy lúc đồng bộ).
 * Tự cập nhật mỗi 30 giây, không làm render lại cả bảng.
 */
export function DueCountdown({
  dueAt,
  offsetMs,
  closed,
}: {
  dueAt: string;
  offsetMs: number;
  closed: boolean;
}) {
  const now = useNow(30000);
  if (closed) return null;
  const left = new Date(dueAt).getTime() - (now + offsetMs);
  return left > 0 ? (
    <small className={left < 3600000 ? "due due-soon" : "due"}>
      còn {formatDuration(left)}
    </small>
  ) : (
    <strong className="due due-over">quá hạn {formatDuration(left)}</strong>
  );
}

/** Dòng trạng thái đồng bộ; tự đánh dấu "có thể đã cũ" sau 30 giây. */
export function SyncStatus({
  lastSync,
  stale,
  prefix,
}: {
  lastSync: number;
  stale: boolean;
  prefix?: string;
}) {
  const now = useNow(5000);
  return (
    <p className="alert-sync" role="status">
      {prefix}
      {lastSync
        ? `Đồng bộ: ${displayDate(new Date(lastSync).toISOString())}`
        : "Chưa đồng bộ"}
      {(stale || now - lastSync > 30000) && (
        <strong> · Dữ liệu có thể đã cũ</strong>
      )}
    </p>
  );
}

export const priorityLabels: Record<string, string> = {
  P1: "P1 · Khẩn",
  P2: "P2 · Trung bình",
  P3: "P3 · Thấp",
};
export function PriorityBadge({ value }: { value: string }) {
  return (
    <span
      className={`badge priority priority-${value.toLowerCase()}`}
      title={priorityLabels[value] ?? value}
    >
      {priorityLabels[value] ?? value}
    </span>
  );
}
