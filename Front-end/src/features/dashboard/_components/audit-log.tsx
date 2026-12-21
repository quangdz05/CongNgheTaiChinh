import { ScrollText } from "lucide-react";
import { useState } from "react";
import { Empty } from "../../../components/common";
import { localDateTime } from "../../../shared/services/api";
import type { AuditEntry } from "../_services/services";

export function AuditLog({
  audit,
  loading,
  error,
}: {
  audit: AuditEntry[];
  loading: boolean;
  error: boolean;
}) {
  const [auditSearch, setAuditSearch] = useState("");
  const query = auditSearch.trim().toLocaleLowerCase("vi-VN");
  const filtered = audit.filter(
    (a) =>
      a.action.toLocaleLowerCase("vi-VN").includes(query) ||
      a.actor.toLocaleLowerCase("vi-VN").includes(query),
  );
  return (
    <section className="panel">
      <div className="panel-heading">
        <h2>Lịch sử thay đổi và kiểm tra</h2>
      </div>
      <label className="audit-filter">
        Lọc hành động hoặc người thực hiện
        <input
          type="search"
          value={auditSearch}
          onChange={(e) => setAuditSearch(e.target.value)}
          placeholder="Lọc trong các sự kiện đã tải…"
        />
      </label>
      {filtered.map((a) => (
        <div className="audit-row" key={a.id}>
          <ScrollText size={18} aria-hidden="true" />
          <div>
            <strong>{a.action}</strong>
            <p>
              {a.actor} · {localDateTime(a.at)}
            </p>
            <details>
              <summary>Chi tiết sự kiện</summary>
              <code>{a.details}</code>
            </details>
          </div>
        </div>
      ))}
      {!loading && !error && !filtered.length && (
        <Empty
          text={query ? "Không có sự kiện phù hợp" : "Chưa có sự kiện"}
          detail="Thay đổi luật và đánh giá giao dịch được ghi tại đây."
        />
      )}
    </section>
  );
}
