import type { Policy } from "../../../shared/services/api";

/**
 * Khoảng hợp lệ của các tham số RiskSignals, mirror đúng FluentValidation trong
 * Back-end/.../Features/Rules/Commands/UpdateRulePolicyCommand.cs. Backend vẫn là cổng kiểm tra cuối.
 * minExclusive: true khi backend dùng GreaterThan (không gồm giá trị min).
 */
export type NumericConstraint = {
  min: number;
  max: number;
  step: number;
  integer: boolean;
  minExclusive?: boolean;
};
export const policyConstraints = {
  burstWindowSeconds: { min: 10, max: 3600, step: 1, integer: true },
  burstCount: { min: 2, max: 1000, step: 1, integer: true },
  minimumHistory: { min: 5, max: 1000, step: 1, integer: true },
  amountDeviationThreshold: { min: 1, max: 10, step: 0.1, integer: false },
  sharedIpUsers: { min: 2, max: 1000, step: 1, integer: true },
  highAmount: {
    min: 0.01,
    max: 10000000,
    step: 0.01,
    integer: false,
    minExclusive: true,
  },
  sharedDeviceUsers: { min: 2, max: 1000, step: 1, integer: true },
  cardTestingCount: { min: 2, max: 1000, step: 1, integer: true },
  cardsPerDevice: { min: 2, max: 1000, step: 1, integer: true },
  cardVelocityCount: { min: 2, max: 1000, step: 1, integer: true },
  cnpReviewAmount: {
    min: 0.01,
    max: 10000000,
    step: 0.01,
    integer: false,
    minExclusive: true,
  },
} satisfies Partial<Record<keyof Policy, NumericConstraint>>;
export type PolicyNumberKey = keyof typeof policyConstraints;

/** Trường cũ (LegacyScore) giữ nguyên trong payload để tương thích, không hiển thị/chỉnh. */
export const legacyPolicyKeys = [
  "mlWeight",
  "reviewThreshold",
  "blockThreshold",
  "criticalAmount",
  "velocityCount",
] as const;

export const policyFields: {
  key: PolicyNumberKey;
  label: string;
  help: string;
  group: "behaviour" | "linkage" | "card";
}[] = [
  {
    key: "burstWindowSeconds",
    label: "Cửa sổ chuỗi giao dịch (giây)",
    help: "Đếm giao dịch cùng người dùng, gồm giao dịch hiện tại. Lịch sử tham chiếu tối đa 24 giờ.",
    group: "behaviour",
  },
  {
    key: "burstCount",
    label: "Số giao dịch trong chuỗi cần kiểm tra",
    help: "Nếu đủ lịch sử, chỉ gắn cờ khi vượt cả ngưỡng này và mức cao nhất của các cửa sổ trước chuỗi. Thiếu lịch sử thì ghi rõ chưa kết luận bất thường.",
    group: "behaviour",
  },
  {
    key: "minimumHistory",
    label: "Số giao dịch tham chiếu tối thiểu",
    help: "Dùng để đánh giá độ lệch giá trị và tần suất cá nhân. Thiếu lịch sử có nhãn thông tin riêng, không tự kết luận rủi ro.",
    group: "behaviour",
  },
  {
    key: "amountDeviationThreshold",
    label: "Độ lệch giá trị tối thiểu (z-score)",
    help: "So với trung bình và độ lệch chuẩn của giao dịch trước đó trong 24 giờ. Nhạy với lịch sử ít biến động.",
    group: "behaviour",
  },
  {
    key: "highAmount",
    label: "Hạn mức kiểm tra nghiệp vụ (USD)",
    help: "Chỉ dùng khi bật kiểm tra hạn mức. Do đơn vị vận hành xác định, không phải ngưỡng gian lận phổ quát.",
    group: "behaviour",
  },
  {
    key: "sharedDeviceUsers",
    label: "Số người dùng chung thiết bị",
    help: "Số người dùng phân biệt trong 24 giờ, gồm người dùng hiện tại. Chỉ áp dụng cho giao dịch không có thẻ (trực tuyến): thiết bị của giao dịch có thẻ là máy POS của cửa hàng.",
    group: "linkage",
  },
  {
    key: "sharedIpUsers",
    label: "Số người dùng chung IP để theo dõi",
    help: "IP chung có thể do NAT hoặc Wi-Fi công cộng. Dấu hiệu này riêng lẻ không tạo yêu cầu kiểm tra.",
    group: "linkage",
  },
  {
    key: "cardTestingCount",
    label: "Số giao dịch nhỏ nghi dò thẻ (CARD_TESTING)",
    help: "Số giao dịch trên cùng thẻ trong 1 giờ (gồm giao dịch hiện tại) khi các giao dịch trước đều ≤ 5 USD. Kẻ gian thường thử thẻ bằng khoản nhỏ trước khi chi tiêu lớn.",
    group: "card",
  },
  {
    key: "cardVelocityCount",
    label: "Số giao dịch của một thẻ trong 1 giờ (CARD_VELOCITY)",
    help: "Cùng thẻ có từ N giao dịch trở lên trong 1 giờ (gồm giao dịch hiện tại) → cần kiểm tra, bất kể số tiền.",
    group: "card",
  },
  {
    key: "cardsPerDevice",
    label: "Số thẻ trên một thiết bị (MULTI_CARD_DEVICE)",
    help: "Số thẻ phân biệt trên cùng thiết bị trong 24 giờ, gồm thẻ hiện tại. Chỉ áp dụng cho giao dịch không có thẻ (trực tuyến); máy POS tại cửa hàng được miễn.",
    group: "card",
  },
  {
    key: "cnpReviewAmount",
    label: "Hạn mức trực tuyến chưa xác thực 3-D Secure (USD)",
    help: "Giao dịch không có thẻ, chưa xác thực 3-D Secure (OTP/sinh trắc), từ mức này trở lên cần kiểm tra.",
    group: "card",
  },
];

export const policyFieldLabels: Record<string, string> = {
  ...Object.fromEntries(policyFields.map((f) => [f.key, f.label])),
  analysisStrategy: "Phương pháp đánh giá",
};

/** Kiểm tra một ô số theo bảng ràng buộc; trả thông báo tiếng Việt hoặc null. */
export function validatePolicyNumber(
  key: PolicyNumberKey,
  raw: string,
): string | null {
  const c: NumericConstraint = policyConstraints[key];
  if (raw.trim() === "") return "Không được để trống.";
  const value = Number(raw);
  if (!Number.isFinite(value)) return "Phải là một số.";
  if (c.integer && !Number.isInteger(value)) return "Phải là số nguyên.";
  const fmt = (n: number) => n.toLocaleString("vi-VN");
  if (c.minExclusive ? value <= 0 : value < c.min)
    return c.minExclusive
      ? `Phải lớn hơn 0 và không quá ${fmt(c.max)}.`
      : `Phải từ ${fmt(c.min)} đến ${fmt(c.max)}.`;
  if (value > c.max)
    return c.minExclusive
      ? `Phải lớn hơn 0 và không quá ${fmt(c.max)}.`
      : `Phải từ ${fmt(c.min)} đến ${fmt(c.max)}.`;
  return null;
}
