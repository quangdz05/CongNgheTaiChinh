import { Network } from "lucide-react";
import { Empty } from "../../../components/common";
import type { DashboardStats } from "../_services/services";

export function DeviceNetwork({ stats }: { stats: DashboardStats | null }) {
  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>Thiết bị có liên kết</h2>
          <details>
            <summary>Giải thích</summary>
            <p>
              Quan hệ trong tối đa 10.000 giao dịch gần nhất. Cùng thiết bị là
              tín hiệu cần xác minh; máy POS tại cửa hàng có thể dùng chung hợp
              lệ.
            </p>
          </details>
        </div>
      </div>
      {stats?.rings.length ? (
        stats.rings.map((r) => (
          <div className="ring" key={r.device}>
            <Network size={30} aria-hidden="true" />
            <div>
              <strong>Thiết bị {r.device}…</strong>
              <p>{r.transactions.toLocaleString("vi-VN")} giao dịch</p>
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
  );
}
