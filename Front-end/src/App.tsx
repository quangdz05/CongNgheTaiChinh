import {
  AlertTriangle,
  ArrowLeftRight,
  BrainCircuit,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Download,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Menu,
  Network,
  Plus,
  ScanLine,
  ScrollText,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Empty, RefreshButton, decisionLabel } from "./components/common";
import { AiPanel } from "./features/ai/_components/ai-panel";
import {
  AlertQueue,
  type QueueRefreshControl,
} from "./features/alerts/_components/alert-queue";
import {
  type AlertStats,
  type AlertUser,
} from "./features/alerts/_services/services";
import { Login } from "./features/auth/_components/login-form";
import { Rules } from "./features/rules/_components/rules-form";
import { Detail } from "./features/transactions/_components/transaction-detail";
import { TransactionTable } from "./features/transactions/_components/transaction-table";
import { DemoDialog } from "./features/transactions/_components/demo-dialog";
import { TransactionForm } from "./features/transactions/_components/transaction-form";
import {
  api,
  post,
  resetApiSession,
  type Evaluation,
  type Policy,
  type Stats,
  type TransactionSummary,
} from "./shared/services/api";
const pages = [
  ["overview", "Tổng quan", LayoutDashboard],
  ["transactions", "Giao dịch", ArrowLeftRight],
  ["alerts", "Hàng đợi cảnh báo", ScanLine],
  ["network", "Liên kết thiết bị", Network],
  ["rules", "Luật nghiệp vụ", SlidersHorizontal],
  ["ai", "Mô hình AI", BrainCircuit],
  ["audit", "Nhật ký hệ thống", ScrollText],
] as const;
type Page = (typeof pages)[number][0];
type Route = { page: Page; search: string; decision: string; pageNo: number };
function routeHash(route: Route): string {
  const query = new URLSearchParams();
  if (route.page === "transactions") {
    if (route.search) query.set("search", route.search);
    if (route.decision) query.set("decision", route.decision);
    if (route.pageNo > 1) query.set("page", String(route.pageNo));
  } else if (route.page === "alerts" && route.search)
    query.set("search", route.search);
  return `#/${route.page}${query.size ? `?${query}` : ""}`;
}
function readRoute(role: string): Route {
  const [path, query = ""] = location.hash.slice(1).split("?");
  const key = path?.slice(1);
  const page: Page =
    path === `/${key}` &&
    pages.some((p) => p[0] === key) &&
    (key !== "audit" || role === "Admin")
      ? (key as Page)
      : "overview";
  const params = new URLSearchParams(query);
  const rawPage = params.get("page") ?? "1";
  const pageNo =
    /^[1-9]\d*$/.test(rawPage) && Number.isSafeInteger(Number(rawPage))
      ? Number(rawPage)
      : 1;
  const decision = params.get("decision") ?? "";
  return {
    page,
    search: ["transactions", "alerts"].includes(page)
      ? (params.get("search") ?? "")
      : "",
    decision:
      page === "transactions" && ["ALLOW", "REVIEW", "BLOCK"].includes(decision)
        ? decision
        : "",
    pageNo: page === "transactions" ? pageNo : 1,
  };
}
const groupFor = (page: Page) =>
  ["rules", "ai"].includes(page)
    ? "Cấu hình"
    : page === "audit"
      ? "Quản trị"
      : "Vận hành";
const descriptions: Record<Page, string> = {
  overview: "Quan sát hoạt động giao dịch và các quyết định cần theo dõi.",
  transactions:
    "Tra cứu giao dịch và xem căn cứ của từng quyết định phân tích.",
  alerts: "Theo dõi cảnh báo, người phụ trách và tiến độ xử lý.",
  rules: "Xem và cấu hình chính sách áp dụng cho các giao dịch mới.",
  ai: "Xem mô hình, chỉ số đánh giá và dữ liệu dùng cho phân tích AI.",
  network: "Khám phá các nhóm người dùng có giao dịch dùng chung thiết bị.",
  audit: "Tra cứu các sự kiện thay đổi và hoạt động kiểm tra đã ghi nhận.",
};
type User = { username: string; role: string };
export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const logout = useCallback(() => {
    sessionStorage.removeItem("fs-token");
    resetApiSession();
    setUser(null);
  }, []);
  useEffect(() => {
    let active = true;
    window.addEventListener("fs-logout", logout);
    if (sessionStorage.getItem("fs-token"))
      api<User>("/auth/me")
        .then((u) => {
          if (active) setUser(u);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setReady(true);
        });
    else setReady(true);
    return () => {
      active = false;
      window.removeEventListener("fs-logout", logout);
    };
  }, [logout]);
  if (!ready)
    return (
      <div className="splash">
        <LoaderCircle className="spin" /> Đang kết nối FraudShield…
      </div>
    );
  if (!user)
    return (
      <Login
        onLogin={(u) => {
          resetApiSession();
          setUser(u);
        }}
      />
    );
  return <Workspace key={user.username} user={user} onLogout={logout} />;
}
function Workspace({ user, onLogout }: { user: User; onLogout: () => void }) {
  const initialRoute = useRef(readRoute(user.role)).current;
  const [page, setPage] = useState<Page>(initialRoute.page),
    [stats, setStats] = useState<Stats | null>(null),
    [rows, setRows] = useState<TransactionSummary[]>([]),
    [total, setTotal] = useState(0),
    [pageNo, setPageNo] = useState(initialRoute.pageNo),
    [search, setSearch] = useState(initialRoute.search),
    [filter, setFilter] = useState(initialRoute.decision),
    [policy, setPolicy] = useState<Policy | null>(null),
    [aiStatus, setAiStatus] = useState("Đang kiểm tra"),
    [metrics, setMetrics] = useState<any>(null),
    [audit, setAudit] = useState<any[]>([]),
    [selected, setSelected] = useState<Evaluation | null>(null),
    [formOpen, setFormOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [toast, setToast] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const topbar = useRef<HTMLElement>(null);
  const appShell = useRef<HTMLDivElement>(null);
  const [apiHealth, setApiHealth] = useState<
    "checking" | "connected" | "disconnected"
  >("checking");
  useEffect(() => {
    const media = window.matchMedia("(max-width: 768px)");
    const resize = () => {
      const active = document.activeElement;
      const inNav = !!active && !!navigation.current?.contains(active);
      const onToggle = active === menuButton.current;
      setMenuOpen(false);
      if (media.matches && inNav) menuButton.current?.focus();
      else if (!media.matches && onToggle)
        navigation.current
          ?.querySelector<HTMLButtonElement>('[aria-current="page"]')
          ?.focus();
    };
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, []);
  useEffect(() => {
    const element = topbar.current;
    if (!element) return;
    const measure = () =>
      appShell.current?.style.setProperty(
        "--topbar-height",
        `${element.getBoundingClientRect().height}px`,
      );
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const [revision, setRevision] = useState(0);
  const [transactionsLoading, setTransactionsLoading] = useState(true);
  const [alertStats, setAlertStats] = useState<AlertStats | null>(null);
  const [demoAnalysts, setDemoAnalysts] = useState<AlertUser[]>([]);
  const [demoOwner, setDemoOwner] = useState("");
  const [demoUsersLoading, setDemoUsersLoading] = useState(false);
  const [demoUsersError, setDemoUsersError] = useState("");
  const [demoUsersRevision, setDemoUsersRevision] = useState(0);
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoError, setDemoError] = useState("");
  const [formBusy, setFormBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [pageDataLoading, setPageDataLoading] = useState(true);
  const [pageDataError, setPageDataError] = useState(false);
  const [alertStatsLoading, setAlertStatsLoading] = useState(true);
  const exportController = useRef<AbortController | null>(null);
  const [transactionsError, setTransactionsError] = useState(false);
  const routeBusy = useRef(false);
  routeBusy.current = busy || formBusy;
  const pendingRoute = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const currentPage = useRef(page);
  const applyRoute = useCallback(() => {
    const route = readRoute(user.role);
    setMenuOpen(false);
    const hash = routeHash(route);
    if (location.hash !== hash) history.replaceState(null, "", hash);
    if (currentPage.current !== route.page) {
      setError("");
      setSelected(null);
      setFormOpen(false);
      setDemoOpen(false);
      detailController.current?.abort();
      detailLoading.current = null;
      exportController.current?.abort();
      currentPage.current = route.page;
      requestAnimationFrame(() => heading.current?.focus());
    }
    setPage(route.page);
    setSearch(route.search);
    setFilter(route.decision);
    setPageNo(route.pageNo);
  }, [user.role]);
  useEffect(() => {
    const changed = () => {
      if (routeBusy.current) pendingRoute.current = true;
      else applyRoute();
    };
    changed();
    window.addEventListener("hashchange", changed);
    return () => window.removeEventListener("hashchange", changed);
  }, [applyRoute]);
  useEffect(() => {
    if (!busy && !formBusy && pendingRoute.current) {
      pendingRoute.current = false;
      applyRoute();
    }
  }, [busy, formBusy, applyRoute]);
  const navigate = (
    target: Page,
    query: Partial<Omit<Route, "page">> = {},
    replace = false,
  ) => {
    const hash = routeHash({
      page: target,
      search: "",
      decision: "",
      pageNo: 1,
      ...query,
    });
    if (replace) {
      history.replaceState(null, "", hash);
      applyRoute();
    } else if (location.hash !== hash) {
      location.hash = hash;
    } else applyRoute();
  };
  useEffect(() => {
    if (page !== "transactions") return;
    const timer = setTimeout(() => {
      if (!pendingRoute.current)
        history.replaceState(
          null,
          "",
          routeHash({ page, search, decision: filter, pageNo }),
        );
    }, 250);
    return () => clearTimeout(timer);
  }, [page, search, filter, pageNo]);
  useEffect(() => {
    if (!demoOpen) return;
    const controller = new AbortController();
    setDemoUsersLoading(true);
    setDemoUsersError("");
    api<AlertUser[]>("/alerts/users", { signal: controller.signal })
      .then((users) => {
        if (controller.signal.aborted) return;
        const analysts = users.filter((u) => u.role === "Analyst");
        setDemoAnalysts(analysts);
        setDemoOwner((current) =>
          analysts.some((u) => String(u.id) === current) ? current : "",
        );
      })
      .catch((e: Error) => {
        if (!controller.signal.aborted) {
          setDemoAnalysts([]);
          setDemoOwner("");
          setDemoUsersError(e.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setDemoUsersLoading(false);
      });
    return () => controller.abort();
  }, [demoOpen, demoUsersRevision]);
  useEffect(() => {
    let active = true;
    let controller: AbortController | null = null;
    const refresh = async () => {
      controller?.abort();
      controller = new AbortController();
      const request = controller;
      setAlertStatsLoading(true);
      try {
        const result = await api<AlertStats>("/alerts/stats", {
          signal: request.signal,
        });
        if (active && !request.signal.aborted) setAlertStats(result);
      } catch {
        /* Queue shows its own sync errors; keep last known counters. */
      } finally {
        if (active && !request.signal.aborted) setAlertStatsLoading(false);
      }
    };
    void refresh();
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 10000);
    const focus = () => {
      if (!document.hidden) void refresh();
    };
    window.addEventListener("focus", focus);
    window.addEventListener("online", focus);
    document.addEventListener("visibilitychange", focus);
    return () => {
      active = false;
      controller?.abort();
      clearInterval(timer);
      window.removeEventListener("focus", focus);
      window.removeEventListener("online", focus);
      document.removeEventListener("visibilitychange", focus);
    };
  }, [revision]);
  const detailController = useRef<AbortController | null>(null);
  const detailLoading = useRef<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(
    () => () => {
      detailController.current?.abort();
      exportController.current?.abort();
      clearTimeout(toastTimer.current);
    },
    [],
  );
  const notify = (msg: string) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 5000);
  };
  const [queueRefresh, setQueueRefresh] = useState<QueueRefreshControl | null>(
    null,
  );
  const [auditSearch, setAuditSearch] = useState("");
  const auditQuery = auditSearch.trim().toLocaleLowerCase("vi-VN");
  const filteredAudit = audit.filter(
    (a) =>
      a.action.toLocaleLowerCase("vi-VN").includes(auditQuery) ||
      a.actor.toLocaleLowerCase("vi-VN").includes(auditQuery),
  );
  useEffect(() => {
    if (page !== "overview") return;
    const controller = new AbortController();
    setApiHealth("checking");
    void fetch("/health", { signal: controller.signal })
      .then(async (response) => {
        if (response.status !== 200) throw new Error("Health check failed");
        const result: unknown = await response.json();
        if (!controller.signal.aborted && currentPage.current === "overview")
          setApiHealth(
            result !== null &&
              typeof result === "object" &&
              "status" in result &&
              result.status === "healthy"
              ? "connected"
              : "disconnected",
          );
      })
      .catch(() => {
        if (!controller.signal.aborted && currentPage.current === "overview")
          setApiHealth("disconnected");
      });
    return () => controller.abort();
  }, [page, revision]);
  const load = useCallback(async () => {
    setRevision((n) => n + 1);
  }, []);
  useEffect(() => {
    if (!["overview", "transactions", "ai"].includes(page)) return;
    const controller = new AbortController();
    setTransactionsLoading(true);
    setTransactionsError(false);
    setRows([]);
    const id = setTimeout(() => {
      setError("");
      api<{ items: TransactionSummary[]; total: number }>(
        `/transactions?page=${page === "transactions" ? pageNo : 1}&size=${page === "overview" ? 5 : 12}&search=${page === "transactions" ? encodeURIComponent(search) : ""}&decision=${page === "transactions" ? filter : ""}`,
        { signal: controller.signal },
      )
        .then((t) => {
          if (!controller.signal.aborted && currentPage.current === page) {
            if (
              page === "transactions" &&
              pageNo > Math.max(1, Math.ceil(t.total / 12))
            ) {
              const route = {
                page,
                pageNo: Math.max(1, Math.ceil(t.total / 12)),
                search,
                decision: filter,
              };
              history.replaceState(null, "", routeHash(route));
              setPageNo(route.pageNo);
              return;
            }
            setRows(t.items);
            setTotal(t.total);
          }
        })
        .catch((e) => {
          if (!controller.signal.aborted && currentPage.current === page) {
            setError(e.message);
            setTransactionsError(true);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted && currentPage.current === page)
            setTransactionsLoading(false);
        });
    }, 250);
    return () => {
      clearTimeout(id);
      controller.abort();
    };
  }, [pageNo, search, filter, page, revision]);
  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const reportError = (e: Error) => {
      if (!controller.signal.aborted && currentPage.current === page) {
        setError(e.message);
        setPageDataError(true);
      }
    };
    setPageDataLoading(true);
    setPageDataError(false);
    const requests: Promise<unknown>[] = [];
    if (["overview", "network"].includes(page))
      requests.push(
        api<Stats>("/dashboard", options)
          .then((s) => {
            if (!controller.signal.aborted && currentPage.current === page)
              setStats(s);
          })
          .catch(reportError),
      );
    if (["overview", "rules"].includes(page))
      requests.push(
        api<Policy>("/rules", options)
          .then((p) => {
            if (!controller.signal.aborted && currentPage.current === page)
              setPolicy(p);
          })
          .catch(reportError),
      );
    requests.push(
      api<{ status: string }>("/ai/status", options)
        .then((x) => {
          if (!controller.signal.aborted && currentPage.current === page)
            setAiStatus(x.status);
        })
        .catch(() => {
          if (!controller.signal.aborted && currentPage.current === page)
            setAiStatus("Unavailable");
        }),
    );
    if (page === "ai")
      requests.push(
        api("/ai/metrics", options)
          .then((m) => {
            if (!controller.signal.aborted && currentPage.current === page)
              setMetrics(m);
          })
          .catch(() => {
            if (!controller.signal.aborted && currentPage.current === page)
              setMetrics(null);
          }),
      );
    if (page === "audit" && user.role === "Admin")
      requests.push(
        api<any[]>("/audit", options)
          .then((a) => {
            if (!controller.signal.aborted && currentPage.current === page)
              setAudit(a);
          })
          .catch(reportError),
      );
    void Promise.allSettled(requests).then(() => {
      if (!controller.signal.aborted && currentPage.current === page)
        setPageDataLoading(false);
    });
    return () => controller.abort();
  }, [user.role, page, revision]);
  async function openDetail(id: string) {
    if (detailLoading.current === id) return;
    detailLoading.current = id;
    const opener = document.activeElement;
    detailController.current?.abort();
    const controller = new AbortController();
    detailController.current = controller;
    try {
      const item = await api<Evaluation>("/transactions/" + id, {
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
        setSelected(item);
      }
    } catch (e) {
      if (!controller.signal.aborted) setError((e as Error).message);
    } finally {
      if (detailController.current === controller) detailLoading.current = null;
    }
  }
  async function demo() {
    if (busy) return;
    if (!demoAnalysts.some((analyst) => String(analyst.id) === demoOwner)) {
      setDemoError("Hãy chọn analyst phụ trách trước khi tạo demo.");
      return;
    }
    setBusy(true);
    setDemoError("");
    try {
      const r = await post<{ count: number }>("/demo", {
        mode: "Hybrid",
        ownerUserId: Number(demoOwner),
      });
      notify(
        `Đã tạo ${r.count} giao dịch mô phỏng và phân công cảnh báo cho ${demoAnalysts.find((analyst) => String(analyst.id) === demoOwner)?.username}.`,
      );
      setDemoOpen(false);
      await load();
    } catch (e) {
      setDemoError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function exportCsv() {
    if (exporting) return;
    setExporting(true);
    const controller = new AbortController();
    exportController.current = controller;
    try {
      const r = await fetch("/api/transactions/export", {
        signal: controller.signal,
        headers: {
          Authorization: "Bearer " + sessionStorage.getItem("fs-token"),
        },
      });
      if (!r.ok) throw new Error("Không thể xuất dữ liệu");
      const u = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = u;
      a.download = "fraudshield-transactions.csv";
      a.click();
      URL.revokeObjectURL(u);
    } catch (e) {
      if (!controller.signal.aborted) setError((e as Error).message);
    } finally {
      setExporting(false);
    }
  }
  const loading =
    (page === "overview" && (alertStatsLoading || apiHealth === "checking")) ||
    pageDataLoading ||
    (["overview", "transactions"].includes(page) && transactionsLoading);
  const pageCount = Math.ceil(total / 12);
  return (
    <div ref={appShell} className="app">
      <header ref={topbar} className="app-topbar">
        <div className="topbar-identity">
          <a
            className="brand"
            href="#/overview"
            onClick={() => {
              setMenuOpen(false);
              requestAnimationFrame(() => heading.current?.focus());
            }}
          >
            <span className="brand-mark">
              <ShieldCheck size={26} />
            </span>
            <span>
              fraudshield<small>RISK OPERATIONS</small>
            </span>
          </a>
          <button
            type="button"
            ref={menuButton}
            className="menu-toggle"
            aria-label="Menu"
            aria-expanded={menuOpen}
            aria-controls="primary-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <Menu size={18} aria-hidden="true" /> Menu
          </button>
          <div className="topbar-utilities">
            <span className="environment">
              Môi trường thử nghiệm · Dữ liệu mô phỏng
            </span>
            <div className="topbar-account">
              <div
                className="topbar-user"
                title={`${user.username} · ${user.role}`}
              >
                <span className="avatar" aria-hidden="true">
                  {user.username.slice(0, 2).toUpperCase()}
                </span>
                <span className="user-info">
                  {user.username}
                  <small>{user.role}</small>
                </span>
              </div>
              <button
                className="logout"
                aria-label="Đăng xuất"
                title="Đăng xuất"
                onClick={onLogout}
              >
                <LogOut size={17} />
                <span className="nav-text">Đăng xuất</span>
              </button>
            </div>
          </div>
        </div>
        <div className={"top-nav-scroll" + (menuOpen ? " is-open" : "")}>
          <nav
            ref={navigation}
            id="primary-navigation"
            className="top-nav"
            aria-label="Điều hướng chính"
            onKeyDown={(event) => {
              if (event.key === "Escape" && menuOpen) {
                event.preventDefault();
                setMenuOpen(false);
                menuButton.current?.focus();
              }
            }}
          >
            {[
              "Vận hành",
              "Cấu hình",
              ...(user.role === "Admin" ? ["Quản trị"] : []),
            ].map((group, index) => (
              <div
                className="top-nav-group"
                role="group"
                aria-labelledby={`nav-group-${index}`}
                key={group}
              >
                <h2 className="nav-label" id={`nav-group-${index}`}>
                  {group}
                </h2>
                {pages
                  .filter((p) => groupFor(p[0]) === group)
                  .map(([key, label, Icon]) => (
                    <button
                      key={key}
                      className={
                        "top-nav-link" + (page === key ? " active" : "")
                      }
                      title={label}
                      aria-current={page === key ? "page" : undefined}
                      aria-label={
                        key === "alerts"
                          ? `${label}, ${alertStats?.openAlerts ?? 0} cảnh báo đang mở`
                          : label
                      }
                      onClick={() => {
                        setMenuOpen(false);
                        navigate(key);
                        requestAnimationFrame(() => heading.current?.focus());
                      }}
                    >
                      <Icon size={18} aria-hidden="true" />
                      <span className="nav-text">{label}</span>
                      {key === "alerts" && !!alertStats?.openAlerts && (
                        <b className="nav-badge" aria-hidden="true">
                          {alertStats.openAlerts > 99
                            ? "99+"
                            : alertStats.openAlerts}
                        </b>
                      )}
                    </button>
                  ))}
              </div>
            ))}
          </nav>
        </div>
      </header>
      <main>
        <div className="content">
          <nav className="breadcrumb" aria-label="Đường dẫn">
            {groupFor(page)} <ChevronRight size={13} aria-hidden="true" />
            <strong>{pages.find((p) => p[0] === page)?.[1]}</strong>
          </nav>
          <div className="page-heading">
            <div>
              <h1 ref={heading} tabIndex={-1}>
                {pages.find((p) => p[0] === page)?.[1]}
              </h1>
              <p>{descriptions[page]}</p>
            </div>
            <div className="actions">
              {["overview", "transactions", "network", "audit"].includes(
                page,
              ) && <RefreshButton loading={loading} onClick={load} />}
              {page === "alerts" && (
                <RefreshButton
                  loading={queueRefresh?.loading ?? true}
                  disabled={!queueRefresh}
                  onClick={() => queueRefresh?.reload()}
                />
              )}
              {page === "transactions" && (
                <>
                  <button
                    className="button"
                    data-modal-opener="demo"
                    onClick={() => {
                      setDemoError("");
                      setDemoOpen(true);
                    }}
                  >
                    Dữ liệu mô phỏng
                  </button>
                  <button
                    className="button"
                    disabled={exporting}
                    aria-busy={exporting}
                    onClick={() => void exportCsv()}
                  >
                    <Download size={16} />
                    {exporting ? "Đang xuất…" : "Xuất CSV"}
                  </button>
                  <button
                    className="button primary"
                    data-modal-opener="create"
                    onClick={() => setFormOpen(true)}
                  >
                    <Plus size={17} /> Tạo giao dịch
                  </button>
                </>
              )}
            </div>
          </div>
          {page === "overview" && (
            <>
              <div className="stats-grid">
                {[
                  {
                    label: "Giao dịch đã phân tích",
                    value: stats?.total,
                    Icon: ArrowLeftRight,
                    meta: "Theo lịch sử lưu trữ",
                    tone: "blue",
                    target: "#/transactions",
                  },
                  {
                    label: "Đề xuất cho phép",
                    value: stats?.allow,
                    Icon: CheckCircle2,
                    meta: "ALLOW · Theo chính sách",
                    tone: "green",
                    target: "#/transactions?decision=ALLOW",
                  },
                  {
                    label: "Cần kiểm tra (REVIEW)",
                    value: stats?.review,
                    Icon: AlertTriangle,
                    meta: "REVIEW · Theo chính sách",
                    tone: "amber",
                    target: "#/transactions?decision=REVIEW",
                  },
                  {
                    label: "Cảnh báo đang mở",
                    value: alertStats?.openAlerts,
                    Icon: Clock3,
                    meta: `${alertStats?.overdue ?? "—"} quá thời gian xử lí · gồm Waiting / Escalated`,
                    tone: "sky",
                    target: "#/alerts",
                  },
                ].map((x) => (
                  <button
                    type="button"
                    className={"stat-card " + x.tone}
                    key={x.label}
                    onClick={() => {
                      location.hash = x.target;
                    }}
                  >
                    <div>
                      <span>{x.label}</span>
                      <span className={"stat-icon " + x.tone}>
                        <x.Icon size={18} />
                      </span>
                    </div>
                    <strong>
                      {loading
                        ? "—"
                        : (x.value?.toLocaleString("vi-VN") ?? "—")}
                    </strong>
                    <small>
                      {x.meta} <span aria-hidden="true">→</span>
                    </small>
                  </button>
                ))}
              </div>
              <div className="overview-grid">
                <section className="panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Hoạt động giao dịch</h2>
                      <p>
                        Phân bố theo ngày UTC · Tối đa 10.000 bản ghi gần nhất
                      </p>
                    </div>
                    <span className="subtle">
                      {stats?.daily.length ?? "—"} ngày
                    </span>
                  </div>
                  {pageDataLoading ? (
                    <div className="empty" role="status">
                      Đang tải hoạt động…
                    </div>
                  ) : pageDataError && !stats ? (
                    <div className="empty">
                      Không tải được hoạt động. Chọn Làm mới để thử lại.
                    </div>
                  ) : stats?.daily.length ? (
                    <div className="chart">
                      {stats.daily.slice(-10).map((d) => (
                        <div
                          className="chart-column"
                          key={d.date}
                          tabIndex={0}
                          title={`Ngày ${d.date}: tổng ${d.total} giao dịch, ${d.flagged} có cảnh báo`}
                          aria-label={`Ngày ${d.date}: tổng ${d.total} giao dịch, ${d.flagged} có cảnh báo`}
                        >
                          <div className="chart-value">{d.total}</div>
                          <div
                            className="bar-stack"
                            style={{
                              height: `${Math.max(6, (d.total / Math.max(...stats.daily.map((x) => x.total))) * 155)}px`,
                            }}
                          >
                            <div
                              style={{
                                height: `${(d.total ? d.flagged / d.total : 0) * 100}%`,
                              }}
                            />
                          </div>
                          <span>{d.date.slice(5)}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Empty
                      text="Chưa có hoạt động"
                      detail="Tạo dữ liệu mô phỏng hoặc gửi giao dịch đầu tiên."
                    />
                  )}
                  <div className="legend">
                    <span>
                      <i />
                      Tổng giao dịch
                    </span>
                    <span>
                      <i />
                      Có cảnh báo
                    </span>
                  </div>
                </section>
                <section className="panel system-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Trạng thái hệ thống</h2>
                      <p>Các thành phần đang phục vụ</p>
                    </div>
                    <ShieldCheck size={21} />
                  </div>
                  <div className="system-row">
                    <span>ASP.NET Core API</span>
                    <span
                      className={`api-health is-${apiHealth}`}
                      role="status"
                      aria-live="polite"
                    >
                      <i aria-hidden="true" />
                      {apiHealth === "checking"
                        ? "Đang kiểm tra…"
                        : apiHealth === "connected"
                          ? "Đã kết nối"
                          : "Mất kết nối"}
                    </span>
                  </div>
                  <div className="system-row">
                    <span>Bộ luật nghiệp vụ</span>
                    <strong>{policy ? `v${policy.version}` : "—"}</strong>
                  </div>
                  <div className="system-row">
                    <span>AI inference service</span>
                    <strong
                      className={
                        aiStatus === "Ready" ? "text-green" : "text-amber"
                      }
                    >
                      {aiStatus}
                    </strong>
                  </div>
                  <div className="system-row">
                    <span>Độ trễ lõi trung bình</span>
                    <strong>
                      {stats?.averageLatencyMs.toFixed(1) ?? "—"} ms
                    </strong>
                  </div>
                  <a
                    className="legacy-block-link"
                    href="#/transactions?decision=BLOCK"
                  >
                    BLOCK (chấm điểm cũ, chỉ lịch sử):{" "}
                    {pageDataLoading || pageDataError
                      ? "—"
                      : (stats?.block.toLocaleString("vi-VN") ?? "—")}
                  </a>
                  <p className="legacy-block-note">BLOCK ≠ gian lận xác nhận</p>
                  <details className="system-explanation">
                    <summary>Giải thích</summary>
                    <p className="helper">
                      Độ trễ gồm chờ xử lý, chưa gồm lưu DB và mạng. Nhãn gian
                      lận chỉ ghi nhận sau kiểm tra.
                    </p>
                  </details>
                </section>
              </div>
            </>
          )}
          {page === "overview" && (
            <details className="panel decision-explanation">
              <summary>Giải thích quyết định</summary>
              <p>BLOCK ≠ gian lận xác nhận</p>
            </details>
          )}
          {page === "alerts" && (
            <AlertQueue
              onRefreshControlChange={setQueueRefresh}
              initialSearch={search}
              revision={revision}
              stats={alertStats}
              onChanged={load}
            />
          )}
          {(page === "overview" || page === "transactions") && (
            <section className="panel transaction-panel">
              <div className="panel-heading">
                <div>
                  <h2>
                    {page === "overview"
                      ? "Giao dịch gần đây"
                      : "Danh sách giao dịch"}
                  </h2>
                  <p>Chọn một giao dịch để xem căn cứ và kết quả kiểm tra.</p>
                </div>
                {page === "overview" && (
                  <a href="#/transactions">Xem tất cả giao dịch →</a>
                )}
              </div>
              {page === "transactions" && (
                <div className="toolbar">
                  <label className="search">
                    <span className="sr-only">
                      Tìm người dùng hoặc merchant
                    </span>
                    <input
                      ref={searchInput}
                      placeholder="Tìm người dùng hoặc merchant…"
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        setPageNo(1);
                      }}
                    />
                  </label>
                  <select
                    aria-label="Lọc quyết định"
                    value={filter}
                    onChange={(e) =>
                      navigate("transactions", {
                        search,
                        decision: e.target.value,
                      })
                    }
                  >
                    <option value="">Tất cả quyết định</option>
                    {["ALLOW", "REVIEW", "BLOCK"].map((d) => (
                      <option key={d} value={d}>
                        {decisionLabel(d)} ({d})
                      </option>
                    ))}
                  </select>
                  {(search || filter) && (
                    <button
                      className="button"
                      onClick={() => {
                        navigate("transactions");
                        searchInput.current?.focus();
                      }}
                    >
                      Xoá bộ lọc
                    </button>
                  )}
                </div>
              )}
              <TransactionTable
                rows={page === "overview" ? rows.slice(0, 5) : rows}
                onOpen={(id) => void openDetail(id)}
              />
              {transactionsLoading && (
                <div className="empty" role="status">
                  <LoaderCircle className="spin" size={26} />
                  <strong>Đang tải giao dịch…</strong>
                </div>
              )}
              {!transactionsLoading && !transactionsError && !rows.length && (
                <Empty
                  text="Chưa có giao dịch phù hợp"
                  detail={
                    page === "transactions"
                      ? "Thử đổi bộ lọc hoặc nhập giao dịch bằng nút Tạo giao dịch."
                      : "Mở trang Giao dịch để tra cứu hoặc tạo giao dịch mới."
                  }
                />
              )}
              {page === "transactions" && (
                <div className="pagination">
                  <span>
                    {transactionsLoading
                      ? "Đang tải giao dịch…"
                      : transactionsError
                        ? "Không tải được giao dịch. Chọn Làm mới để thử lại."
                        : `Hiển thị ${total ? (pageNo - 1) * 12 + 1 : 0}–${Math.min(pageNo * 12, total)} / ${total} giao dịch · Trang ${total ? pageNo : 0}/${pageCount}`}
                  </span>
                  <div>
                    <button
                      className="button"
                      disabled={transactionsLoading || pageNo === 1}
                      onClick={() =>
                        navigate("transactions", {
                          search,
                          decision: filter,
                          pageNo: pageNo - 1,
                        })
                      }
                    >
                      <ChevronRight className="chevron-left" size={16} />
                      Trước
                    </button>
                    <button
                      className="button"
                      disabled={transactionsLoading || pageNo * 12 >= total}
                      onClick={() =>
                        navigate("transactions", {
                          search,
                          decision: filter,
                          pageNo: pageNo + 1,
                        })
                      }
                    >
                      Sau
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
          {page === "rules" && policy && (
            <Rules
              modelMetrics={metrics}
              policy={policy}
              canEdit={user.role === "Admin"}
              onSaved={(p) => {
                setPolicy(p);
                notify("Đã lưu phiên bản luật " + p.version);
              }}
            />
          )}
          {page === "network" && (
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>Thiết bị có liên kết</h2>
                  <details>
                    <summary>Giải thích</summary>
                    <p>
                      Quan hệ trong tối đa 10.000 giao dịch gần nhất. Cùng thiết
                      bị là tín hiệu cần xác minh.
                    </p>
                  </details>
                </div>
              </div>
              {stats?.rings.length ? (
                stats.rings.map((r) => (
                  <div className="ring" key={r.device}>
                    <Network size={30} />
                    <div>
                      <strong>Device {r.device}…</strong>
                      <p>{r.transactions} giao dịch</p>
                      <div className="user-chips">
                        {r.users.map((u) => (
                          <a
                            key={u}
                            href={`#/transactions?search=${encodeURIComponent(u)}`}
                            aria-label={`Xem giao dịch của ${u}`}
                          >
                            {u}
                          </a>
                        ))}
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <Empty
                  text="Chưa có nhóm liên kết"
                  detail="Chưa có dữ liệu liên kết để hiển thị. Có thể chuẩn bị dữ liệu mô phỏng tại trang Giao dịch."
                />
              )}
            </section>
          )}
          {page === "ai" && (
            <AiPanel status={aiStatus} metrics={metrics} rows={rows} />
          )}
          {page === "audit" && user.role === "Admin" && (
            <section className="panel">
              <div className="panel-heading">
                <h2>Lịch sử thay đổi và kiểm tra</h2>
              </div>
              <label className="audit-filter">
                Lọc hành động hoặc người thực hiện
                <input
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Lọc trong các sự kiện đã tải…"
                />
              </label>
              {filteredAudit.map((a) => (
                <div className="audit-row" key={a.id}>
                  <ScrollText size={18} />
                  <div>
                    <strong>{a.action}</strong>
                    <p>
                      {a.actor} ·{" "}
                      {a.at && !Number.isNaN(new Date(a.at).getTime())
                        ? new Date(a.at).toLocaleString("vi-VN")
                        : "—"}
                    </p>
                    <details>
                      <summary>Chi tiết sự kiện</summary>
                      <code>{a.details}</code>
                    </details>
                  </div>
                </div>
              ))}
              {!pageDataLoading && !pageDataError && !filteredAudit.length && (
                <Empty
                  text={
                    auditQuery ? "Không có sự kiện phù hợp" : "Chưa có sự kiện"
                  }
                  detail="Thay đổi luật và đánh giá giao dịch được ghi tại đây."
                />
              )}
            </section>
          )}
          <footer>FraudShield</footer>
        </div>
      </main>
      {(error || toast) && (
        <div className="toast-stack">
          {error && (
            <div className="toast toast-error" role="alert">
              <AlertTriangle size={18} />
              <span>{error}</span>
              <button
                type="button"
                aria-label="Đóng thông báo lỗi"
                onClick={() => setError("")}
              >
                <X size={16} />
              </button>
            </div>
          )}
          {toast && (
            <div className="toast" role="status">
              <CheckCircle2 size={18} />
              <span>{toast}</span>
              <button
                type="button"
                aria-label="Đóng thông báo"
                onClick={() => setToast("")}
              >
                <X size={16} />
              </button>
            </div>
          )}
        </div>
      )}
      {demoOpen && (
        <DemoDialog
          demoOwner={demoOwner}
          demoAnalysts={demoAnalysts}
          demoUsersLoading={demoUsersLoading}
          demoUsersError={demoUsersError}
          busy={busy}
          error={demoError}
          onOwnerChange={setDemoOwner}
          onRetry={() => setDemoUsersRevision((n) => n + 1)}
          onCreate={() => void demo()}
          onClose={() => setDemoOpen(false)}
        />
      )}
      {formOpen && (
        <TransactionForm
          mode={aiStatus === "Ready" ? "Hybrid" : "RulesOnly"}
          aiStatus={aiStatus}
          onBusyChange={setFormBusy}
          onClose={() => setFormOpen(false)}
          onSuccess={(t) => {
            setFormOpen(false);
            if (!pendingRoute.current) {
              navigate("transactions", {}, true);
              setSelected(t);
            }
            notify("Đã tạo và lưu giao dịch của bạn.");
            void load();
          }}
        />
      )}
      {selected && (
        <Detail
          item={selected}
          onClose={() => setSelected(null)}
          onOpenAlerts={() => {
            navigate("alerts", { search: selected.id });
            setSelected(null);
          }}
        />
      )}
    </div>
  );
}
