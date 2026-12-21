export const transactionConstraints = {
  amount: { min: 0.01, max: 10000000 },
  currency: "USD",
  /** Thẻ do tổ chức tại Mỹ phát hành; merchant ở nước khác là xuyên biên giới (khớp CardChannels.IssuerCountry). */
  issuerCountry: "US",
  countryPattern: "[A-Z]{2}",
  cardId: { minLength: 4, maxLength: 64 },
  notes: { minLength: 5, maxLength: 1000 },
} as const;

/** Nhóm merchant theo kiểu MCC của giao dịch thẻ; khớp CardChannels.Categories ở backend. */
export const merchantCategories: [string, string][] = [
  ["grocery", "Siêu thị, tạp hoá"],
  ["restaurant", "Nhà hàng, ăn uống"],
  ["fuel", "Xăng dầu"],
  ["electronics", "Điện tử"],
  ["travel", "Du lịch, hàng không"],
  ["jewelry", "Trang sức"],
  ["digital_goods", "Hàng số, nạp game, thẻ quà tặng"],
  ["crypto", "Sàn tiền mã hoá"],
  ["gambling", "Cờ bạc"],
  ["other", "Khác"],
];
export const categoryLabel = (value: string | null | undefined) =>
  merchantCategories.find(([key]) => key === value)?.[1] ?? value ?? "—";

export const cardChannels: [string, string][] = [
  ["CARD_PRESENT", "Có thẻ tại điểm bán"],
  ["CARD_NOT_PRESENT", "Không có thẻ (trực tuyến)"],
];

export const channelLabel = (channel: string | null | undefined) =>
  channel === "CARD_NOT_PRESENT"
    ? "Không có thẻ (trực tuyến)"
    : channel === "CARD_PRESENT"
      ? "Có thẻ tại điểm bán"
      : "Chưa có thông tin kênh";

/** Mã ISO 3166-1 alpha-2 hay gặp, dùng cho datalist (vẫn cho nhập mã khác). */
export const commonCountries: [string, string][] = [
  ["US", "Hoa Kỳ"],
  ["CA", "Canada"],
  ["MX", "Mexico"],
  ["GB", "Vương quốc Anh"],
  ["DE", "Đức"],
  ["FR", "Pháp"],
  ["NL", "Hà Lan"],
  ["IE", "Ireland"],
  ["VN", "Việt Nam"],
  ["SG", "Singapore"],
  ["JP", "Nhật Bản"],
  ["CN", "Trung Quốc"],
  ["HK", "Hồng Kông"],
  ["IN", "Ấn Độ"],
  ["NG", "Nigeria"],
  ["BR", "Brazil"],
  ["RU", "Nga"],
  ["AU", "Úc"],
];
export const countryLabel = (code: string | null | undefined) =>
  commonCountries.find(([key]) => key === code)?.[1] ?? code ?? "—";

/** Đúng khi mã là 12–19 chữ số (bỏ khoảng trắng/gạch) và qua kiểm tra Luhn: có thể là số thẻ thật. */
export function looksLikeRealCardNumber(value: string): boolean {
  const digits = value.replace(/[\s-]/g, "");
  if (!/^\d{12,19}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}
export const realCardMessage =
  "Không nhập số thẻ thật. Dùng mã thử nghiệm, ví dụ tok_demo_01.";

/** Nhãn tiếng Việt cho lỗi từng trường của giao dịch (khóa camelCase như backend trả). */
export const transactionFieldLabels: Record<string, string> = {
  id: "Mã giao dịch",
  userId: "Chủ thẻ (mã người dùng)",
  amount: "Số tiền USD",
  currency: "Loại tiền",
  merchant: "Merchant",
  category: "Nhóm merchant",
  merchantCountry: "Quốc gia merchant",
  timestamp: "Thời gian giao dịch",
  cardId: "Mã thẻ thử nghiệm",
  channel: "Kênh thanh toán",
  threeDsVerified: "3-D Secure",
  country: "Quốc gia truy cập",
  deviceId: "Thiết bị",
  ipAddress: "Địa chỉ IP",
  mode: "Chế độ đánh giá",
  label: "Nhãn kết luận",
};

export type TransactionDraft = {
  userId: string;
  amount: string;
  merchant: string;
  category: string;
  merchantCountry: string;
  timestamp: string;
  cardId: string;
  channel: string;
  threeDsVerified: boolean;
  country: string;
  deviceId: string;
  ipAddress: string;
  /** "" = theo chính sách hệ thống; chỉ Admin được chọn chế độ khác. */
  mode: string;
};
export const emptyDraft = (mode = ""): TransactionDraft => ({
  userId: "",
  amount: "",
  merchant: "",
  category: "grocery",
  merchantCountry: "US",
  timestamp: "",
  cardId: "",
  channel: "CARD_PRESENT",
  threeDsVerified: false,
  country: "US",
  deviceId: "",
  ipAddress: "",
  mode,
});

const shortId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 6);
const testIp = () => `198.51.100.${Math.floor(Math.random() * 200) + 20}`;

/** Kịch bản điền mẫu cho buổi demo; mỗi lần bấm tạo mã người dùng/thẻ/thiết bị mới. */
export const demoScenarios: {
  key: string;
  label: string;
  build: () => Partial<TransactionDraft>;
}[] = [
  {
    key: "normal",
    label: "Hợp lệ, có thẻ tại cửa hàng",
    build: () => {
      const id = shortId();
      return {
        userId: `KH-${id}`,
        amount: "42.50",
        merchant: "Corner Grocery",
        category: "grocery",
        merchantCountry: "US",
        cardId: `tok_demo_${id}`,
        channel: "CARD_PRESENT",
        threeDsVerified: false,
        country: "US",
        deviceId: `pos-${id}`,
        ipAddress: testIp(),
      };
    },
  },
  {
    key: "cnp-no-3ds",
    label: "Không có thẻ, chưa 3-D Secure, 450 USD",
    build: () => {
      const id = shortId();
      return {
        userId: `KH-${id}`,
        amount: "450",
        merchant: "Gadget Online",
        category: "electronics",
        merchantCountry: "US",
        cardId: `tok_demo_${id}`,
        channel: "CARD_NOT_PRESENT",
        threeDsVerified: false,
        country: "US",
        deviceId: `web-${id}`,
        ipAddress: testIp(),
      };
    },
  },
  {
    key: "card-testing",
    label: "Dò thẻ (khoản nhỏ 2 USD)",
    build: () => {
      const id = shortId();
      return {
        userId: `KH-${id}`,
        amount: "2",
        merchant: "Gift Card Store",
        category: "digital_goods",
        merchantCountry: "US",
        cardId: `tok_probe_${id}`,
        channel: "CARD_NOT_PRESENT",
        threeDsVerified: false,
        country: "US",
        deviceId: `bot-${id}`,
        ipAddress: testIp(),
      };
    },
  },
  {
    key: "cross-border",
    label: "Xuyên biên giới, không 3-D Secure",
    build: () => {
      const id = shortId();
      return {
        userId: `KH-${id}`,
        amount: "320",
        merchant: "Lagos Digital Mart",
        category: "digital_goods",
        merchantCountry: "NG",
        cardId: `tok_demo_${id}`,
        channel: "CARD_NOT_PRESENT",
        threeDsVerified: false,
        country: "NG",
        deviceId: `web-${id}`,
        ipAddress: testIp(),
      };
    },
  },
  {
    key: "new-card-large",
    label: "Giao dịch lớn của thẻ mới",
    build: () => {
      const id = shortId();
      return {
        userId: `KH-${id}`,
        amount: "4800",
        merchant: "Luxe Jewelry",
        category: "jewelry",
        merchantCountry: "US",
        cardId: `tok_new_${id}`,
        channel: "CARD_NOT_PRESENT",
        threeDsVerified: true,
        country: "US",
        deviceId: `web-${id}`,
        ipAddress: testIp(),
      };
    },
  },
];
