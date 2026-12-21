import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { decisionLabel } from "../../../components/common";
import { api, money } from "../../../shared/services/api";
import { CardBadges } from "../../transactions/_components/card-badges";
import {
  resolutionLabels,
  stateLabels,
  type AlertPage,
  type AlertRow,
  type AlertStats,
} from "../_services/services";
import {
  DueCountdown,
  PriorityBadge,
  SyncStatus,
  alertTitle,
  displayDate,
} from "./alert-helpers";
import { AlertInspector } from "./alert-inspector";

export type QueueRefreshControl = { reload: () => void; loading: boolean };
type SortKey = "dueAt" | "priority";
type Sort = { key: SortKey; dir: "asc" | "desc" } | null;
const priorityRank: Record<string, number> = { P1: 1, P2: 2, P3: 3 };
function sortRows(rows: AlertRow[], sort: Sort): AlertRow[] {
  if (!sort) return rows;
  const sign = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const primary =
      sort.key === "dueAt"
        ? new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()
        : (priorityRank[a.priority] ?? 9) - (priorityRank[b.priority] ?? 9);
    return (
      sign * primary ||
      new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()
    );
  });
}

export function AlertQueue({
  onRefreshControlChange,
  initialSearch = "",
  revision,
  stats,
  onChanged,
}: {
  onRefreshControlChange: (control: QueueRefreshControl | null) => void;
  initialSearch?: string;
  revision: number;
  stats: AlertStats | null;
  onChanged: () => Promise<void>;
}) {
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [owner, setOwner] = useState("");
  const [overdue, setOverdue] = useState(false);
  const [searchText, setSearchText] = useState(initialSearch);
  const [search, setSearch] = useState(initialSearch);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AlertPage | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [lastSync, setLastSync] = useState(0);
  const [offset, setOffset] = useState(0);
  const [stale, setStale] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [sort, setSort] = useState<Sort>(null);
  const generation = useRef(0);
  const requestRef = useRef<AbortController | null>(null);
  const inFlight = useRef(false);
  useEffect(() => {
    setSearchText(initialSearch);
    setSearch(initialSearch);
    setPage(1);
  }, [initialSearch]);
  // Gõ tìm kiếm: chờ 300 ms rồi mới lọc, giữ bảng cũ trong lúc tải.
  useEffect(() => {
    if (searchText === search) return;
    const timer = setTimeout(() => {
      setSearch(searchText.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText, search]);
  const reload = useCallback(() => setRefresh((n) => n + 1), []);
  useEffect(() => {
    onRefreshControlChange({ reload, loading });
  }, [onRefreshControlChange, reload, loading]);
  useEffect(() => () => onRefreshControlChange(null), [onRefreshControlChange]);
  useEffect(() => {
    let active = true;
    const load = async (background: boolean) => {
      // Lượt nền không chồng lên yêu cầu đang chạy và không bật trạng thái tải.
      if (background && inFlight.current) return;
      requestRef.current?.abort();
      const controller = new AbortController();
      requestRef.current = controller;
      const current = ++generation.current;
      inFlight.current = true;
      if (!background) setLoading(true);
      const params = new URLSearchParams({ page: String(page), size: "20" });
      if (status) params.set("status", status);
      if (priority) params.set("priority", priority);
      if (owner) params.set("owner", owner);
      if (overdue) params.set("overdue", "true");
      if (search) params.set("search", search);
      try {
        const result = await api<AlertPage>("/alerts?" + params, {
          signal: controller.signal,
        });
        if (active && current === generation.current) {
          const synced = Date.now();
          setData(result);
          setLastSync(synced);
          setOffset(new Date(result.serverNow).getTime() - synced);
          setStale(false);
          setError("");
        }
      } catch (e) {
        if (active && !controller.signal.aborted) {
          setStale(true);
          setError((e as Error).message);
        }
      } finally {
        if (current === generation.current) {
          inFlight.current = false;
          if (active && !controller.signal.aborted) setLoading(false);
        }
      }
    };
    void load(false);
    const timer = setInterval(() => {
      if (!document.hidden) void load(true);
    }, 10000);
    const focus = () => {
      if (!document.hidden) void load(true);
    };
    const offline = () => setStale(true);
    window.addEventListener("focus", focus);
    window.addEventListener("online", focus);
    window.addEventListener("offline", offline);
    document.addEventListener("visibilitychange", focus);
    return () => {
      active = false;
      clearInterval(timer);
      requestRef.current?.abort();
      inFlight.current = false;
      window.removeEventListener("focus", focus);
      window.removeEventListener("online", focus);
      window.removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", focus);
    };
  }, [status, priority, owner, overdue, search, page, revision, refresh]);
  const filterChanged = () => setPage(1);
  const rows = sortRows(data?.items ?? [], sort);
  const toggleSort = (key: SortKey) =>
    setSort((s) =>
      s?.key !== key
        ? { key, dir: "asc" }
        : s.dir === "asc"
          ? { key, dir: "desc" }
          : null,
    );
  const sortHeader = (key: SortKey, label: string) => {
    const active = sort?.key === key;
    const Icon = !active
      ? ArrowUpDown
      : sort.dir === "asc"
        ? ArrowUp
        : ArrowDown;
    return (
      <th
        scope="col"
        aria-sort={
          active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"
        }
      >
        <button
          type="button"
          className="sort-button"
          onClick={() => toggleSort(key)}
          title={`Sắp xếp theo ${label.toLocaleLowerCase("vi-VN")} (trong trang hiện tại)`}
        >
          {label}
          <Icon size={13} aria-hidden="true" />
        </button>
      </th>
    );
  };
  return (
    <section className="panel alert-queue">
      <div className="panel-heading">
        <div>
          <h2>Công việc điều tra</h2>
          <p>
            {stats?.openAlerts ?? "—"} đang mở · {stats?.overdue ?? "—"} quá hạn
            xử lí · {stats?.states.Escalated ?? "—"} chuyển cấp
          </p>
          <p>
            Đã đóng chưa đủ bằng chứng: {stats?.closedUnknown ?? "—"} · Mâu
            thuẫn: {stats?.closedDisputed ?? "—"}
          </p>
        </div>
      </div>
      <SyncStatus
        lastSync={lastSync}
        stale={stale}
        prefix="Cập nhật định kỳ 10 giây · "
      />
      <div className="toolbar alert-filters">
        <input
          type="search"
          aria-label="Tìm cảnh báo"
          maxLength={100}
          placeholder="Mã cảnh báo / giao dịch / khách hàng / merchant"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
        />
        <select
          aria-label="Trạng thái cảnh báo"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            filterChanged();
          }}
        >
          <option value="">Đang mở</option>
          <option value="All">Tất cả trạng thái</option>
          {Object.entries(stateLabels).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select
          aria-label="Mức ưu tiên"
          value={priority}
          onChange={(e) => {
            setPriority(e.target.value);
            filterChanged();
          }}
        >
          <option value="">Mọi ưu tiên</option>
          {["P1", "P2", "P3"].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <select
          aria-label="Người phụ trách"
          value={owner}
          onChange={(e) => {
            setOwner(e.target.value);
            filterChanged();
          }}
        >
          <option value="">Cả workspace</option>
          <option value="mine">Việc của tôi</option>
          <option value="unassigned">Chưa nhận</option>
        </select>
        <label>
          <input
            type="checkbox"
            checked={overdue}
            onChange={(e) => {
              setOverdue(e.target.checked);
              filterChanged();
            }}
          />
          Quá hạn xử lí
        </label>
      </div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <div
        className={"table-scroll" + (loading && data ? " is-refreshing" : "")}
        aria-busy={loading}
      >
        <table>
          <caption className="sr-only">
            Danh sách cảnh báo; có thể sắp xếp theo ưu tiên và hạn xử lí
          </caption>
          <thead>
            <tr>
              <th scope="col">CẢNH BÁO / GIAO DỊCH</th>
              {sortHeader("priority", "ƯU TIÊN")}
              <th scope="col">KÊNH / 3-D SECURE</th>
              <th scope="col">TRẠNG THÁI</th>
              <th scope="col">PHỤ TRÁCH</th>
              {sortHeader("dueAt", "HẠN XỬ LÍ")}
              <th scope="col">KẾT LUẬN</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr
                key={a.id}
                className={`priority-row-${a.priority.toLowerCase()}`}
              >
                <td>
                  <button
                    className="alert-link"
                    onClick={() => setSelected(a.id)}
                  >
                    {alertTitle(a.userId, a.merchant)}
                  </button>
                  <small>
                    {a.merchant} · {money(a.amount, a.currency)} ·{" "}
                    {decisionLabel(a.decision)}
                  </small>
                  <small>
                    Mã cảnh báo: {a.id.slice(0, 8)} · Mã giao dịch:{" "}
                    {a.transactionId.slice(0, 8)} · {a.userId}
                    {!!a.linkedTransactions && (
                      <b className="case-count">
                        {" "}
                        · Case +{a.linkedTransactions} giao dịch cùng thẻ
                      </b>
                    )}
                  </small>
                </td>
                <td>
                  <PriorityBadge value={a.priority} />
                </td>
                <td>
                  <CardBadges
                    channel={a.channel}
                    threeDsVerified={a.threeDsVerified}
                    merchantCountry={a.merchantCountry}
                    currency={a.currency}
                  />
                </td>
                <td>{stateLabels[a.status] ?? a.status}</td>
                <td>{a.ownerName ?? "Chưa nhận"}</td>
                <td>
                  <span className="due-cell">
                    {displayDate(a.dueAt)}
                    <DueCountdown
                      dueAt={a.dueAt}
                      offsetMs={offset}
                      closed={a.status === "Closed"}
                    />
                  </span>
                </td>
                <td>
                  {a.status === "Closed"
                    ? (resolutionLabels[a.resolution] ?? a.resolution)
                    : "Chưa kết luận"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data && !data.items.length && (
        <div className="empty">Không có cảnh báo phù hợp.</div>
      )}
      {!data && !error && (
        <div className="empty" role="status">
          Đang tải cảnh báo…
        </div>
      )}
      <div className="pagination">
        <span>
          {!data
            ? "Hiển thị — / — cảnh báo · Trang —/—"
            : `Hiển thị ${data.total ? (page - 1) * 20 + 1 : 0}–${Math.min(page * 20, data.total)} / ${data.total} cảnh báo · Trang ${data.total ? page : 0}/${Math.ceil(data.total / 20)}`}
        </span>
        <div>
          <button
            className="button"
            disabled={loading || !data || page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            <ChevronRight
              className="chevron-left"
              size={16}
              aria-hidden="true"
            />
            Trước
          </button>
          <button
            className="button"
            disabled={loading || !data || page * 20 >= data.total}
            onClick={() => setPage((p) => p + 1)}
          >
            Sau
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
      {selected && (
        <AlertInspector
          key={selected}
          id={selected}
          onClose={() => setSelected(null)}
          onChanged={async () => {
            reload();
            await onChanged();
          }}
        />
      )}
    </section>
  );
}
