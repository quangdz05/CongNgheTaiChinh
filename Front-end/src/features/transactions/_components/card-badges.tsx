import { transactionConstraints } from "../_schema/schema";

/** Huy hiệu kênh / 3-D Secure / xuyên biên giới cho một dòng giao dịch (trường có thể thiếu ở dữ liệu cũ). */
export function CardBadges({
  channel,
  threeDsVerified,
  merchantCountry,
  currency,
}: {
  channel?: string | null;
  threeDsVerified?: boolean | null;
  merchantCountry?: string | null;
  currency?: string | null;
}) {
  if (!channel) return <small className="muted">Chưa có thông tin thẻ</small>;
  const online = channel === "CARD_NOT_PRESENT";
  const crossBorder =
    (currency ?? "USD").toUpperCase() === "USD" &&
    !!merchantCountry &&
    merchantCountry !== transactionConstraints.issuerCountry;
  return (
    <span className="card-badges">
      <span
        className={`chip ${online ? "chip-online" : "chip-present"}`}
        title={online ? "Không có thẻ (trực tuyến)" : "Có thẻ tại điểm bán"}
      >
        {online ? "Trực tuyến" : "Tại điểm bán"}
      </span>
      {online && (
        <span
          className={`chip ${threeDsVerified ? "chip-ok" : "chip-warn"}`}
          title={
            threeDsVerified
              ? "Đã xác thực 3-D Secure"
              : "Chưa xác thực 3-D Secure"
          }
        >
          {threeDsVerified ? "3-D Secure ✓" : "Không 3-D Secure"}
        </span>
      )}
      {crossBorder && (
        <span
          className="chip chip-warn"
          title={`Merchant tại ${merchantCountry}, ngoài nước phát hành thẻ (US)`}
        >
          Xuyên biên giới · {merchantCountry}
        </span>
      )}
    </span>
  );
}
