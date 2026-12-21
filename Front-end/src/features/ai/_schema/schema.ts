/** Feature schema hiện tại của mô hình thẻ (17 đặc trưng, contracts/feature-v2-fixture.json). */
export const featureSchemaVersion = "2";

/** Nhãn tiếng Việt cho 17 đặc trưng schema 2 (thứ tự như ai-service/features.py NAMES). */
export const featureLabels: Record<string, string> = {
  amount: "Số tiền giao dịch (USD)",
  transactionCount1h: "Số giao dịch của khách trong 1 giờ",
  transactionCount24h: "Số giao dịch của khách trong 24 giờ",
  amountZScore: "Độ lệch số tiền so với lịch sử (z-score)",
  isNewDevice: "Thiết bị mới với khách hàng",
  isNewLocation: "Quốc gia truy cập mới",
  sharedDeviceUsers: "Số người dùng chung thiết bị",
  sharedIpUsers: "Số người dùng chung IP",
  hourOfDay: "Giờ giao dịch (UTC)",
  merchantRisk: "Mức rủi ro nhóm merchant",
  cardTxCount1h: "Số giao dịch của thẻ trong 1 giờ",
  cardSmallTxCount1h: "Số giao dịch nhỏ (≤ 5 USD) của thẻ trong 1 giờ",
  deviceDistinctCards: "Số thẻ khác nhau trên thiết bị",
  isCardNotPresent: "Không có thẻ (trực tuyến)",
  threeDsMissing: "Thiếu 3-D Secure",
  isCrossBorder: "Merchant ngoài Mỹ (xuyên biên giới)",
  isNewMerchantForCard: "Merchant mới với thẻ",
};
export const featureLabel = (key: string) => featureLabels[key] ?? key;

const thresholdMethods: Record<string, string> = {
  validation_f1_unique_scores:
    "Tối đa F1 trên tập validation (chọn trong các điểm thực tế)",
  validation_f1_midpoint:
    "Tối đa F1 trên tập validation (lấy trung điểm giữa hai điểm liền kề)",
  saved_validation_threshold_legacy:
    "Ngưỡng validation lưu trong artifact cũ, chưa ghi phương pháp chọn",
};
export const thresholdMethodLabel = (method: string | null | undefined) =>
  method ? (thresholdMethods[method] ?? method) : "Chưa ghi phương pháp";

export const datasetSourceLabel = (source: string | null | undefined) =>
  source === "synthetic"
    ? "Dữ liệu mô phỏng"
    : source === "ieee-cis-schema2"
      ? "IEEE-CIS (ánh xạ schema 2)"
      : source || "—";

/** Ma trận nhầm lẫn [[TN, FP], [FN, TP]] với nhãn tiếng Việt và mã gốc ở tooltip. */
export const confusionLabels: [string, string, string][] = [
  ["TN", "Đúng hợp lệ", "TN – hợp lệ, mô hình không gắn cờ"],
  ["FP", "Báo nhầm", "FP – hợp lệ nhưng mô hình gắn cờ"],
  ["FN", "Bỏ sót", "FN – gian lận nhưng mô hình không gắn cờ"],
  ["TP", "Bắt đúng", "TP – gian lận và mô hình gắn cờ"],
];
