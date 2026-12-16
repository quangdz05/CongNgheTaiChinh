import { LoaderCircle, Play } from "lucide-react";
import { Modal } from "../../../components/common";
import { type AlertUser } from "../../alerts/_services/services";
export function DemoDialog({
  demoOwner,
  demoAnalysts,
  demoUsersLoading,
  demoUsersError,
  busy,
  error,
  onOwnerChange,
  onRetry,
  onCreate,
  onClose,
}: {
  demoOwner: string;
  demoAnalysts: AlertUser[];
  demoUsersLoading: boolean;
  demoUsersError: string;
  busy: boolean;
  error: string;
  onOwnerChange: (value: string) => void;
  onRetry: () => void;
  onCreate: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      title="Dữ liệu mô phỏng"
      labelledBy="demo-title"
      busy={busy}
      onClose={onClose}
    >
      {" "}
      <div className="demo-description">
        <span className="demo-label">LUẬT KẾT HỢP AI · HYBRID</span>
        <p>
          Gồm giao dịch thông thường, giá trị cao, chuỗi liên tiếp và nhiều tài
          khoản dùng chung thiết bị.
        </p>
        <small>
          Mỗi lần tạo thêm 18 giao dịch. Kết quả REVIEW hoặc BLOCK sẽ tạo cảnh
          báo.
        </small>
        <label htmlFor="demo-owner">Analyst phụ trách</label>
        <select
          id="demo-owner"
          value={demoOwner}
          onChange={(e) => onOwnerChange(e.target.value)}
          disabled={busy || demoUsersLoading}
        >
          <option value="">
            {demoUsersLoading ? "Đang tải analyst…" : "Chọn analyst phụ trách"}
          </option>
          {demoAnalysts.map((analyst) => (
            <option key={analyst.id} value={analyst.id}>
              {analyst.username}
            </option>
          ))}
        </select>
        {!demoUsersLoading && !demoUsersError && demoAnalysts.length === 0 && (
          <small>Chưa có tài khoản Analyst để phân công.</small>
        )}
        {demoUsersError && (
          <div role="alert">
            Không tải được danh sách analyst: {demoUsersError}{" "}
            <button
              className="button"
              disabled={busy || demoUsersLoading}
              onClick={onRetry}
            >
              Thử lại
            </button>
          </div>
        )}
        <small>Cảnh báo mới sẽ được phân công cho analyst đã chọn.</small>
      </div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <div className="actions modal-actions">
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={onClose}
        >
          Huỷ
        </button>
        <button
          className="button primary demo-create"
          onClick={onCreate}
          disabled={busy || demoUsersLoading || !demoOwner || !!demoUsersError}
        >
          {busy ? (
            <LoaderCircle size={16} className="spin" />
          ) : (
            <Play size={16} />
          )}
          {busy ? "Đang tạo…" : "Tạo 18 giao dịch mẫu"}
        </button>
      </div>
    </Modal>
  );
}
