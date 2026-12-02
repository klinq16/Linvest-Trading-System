// Plain-language definitions for beginners. One sentence each: what it is and
// how to read it. Keys are matched case-insensitively by <Term>.
export type GlossaryCategory = "co-ban" | "dinh-gia" | "ky-thuat" | "rui-ro" | "thi-truong";
export const GLOSSARY_CATEGORIES: { id: GlossaryCategory; label: string }[] = [
  { id: "co-ban", label: "Tài chính cơ bản" },
  { id: "dinh-gia", label: "Định giá" },
  { id: "ky-thuat", label: "Kỹ thuật" },
  { id: "rui-ro", label: "Rủi ro" },
  { id: "thi-truong", label: "Thị trường" },
];
export type GlossaryEntry = {
  term: string;
  text: string;
  en: string;
  category: GlossaryCategory;
  formula?: string;
};
export const GLOSSARY: Record<string, GlossaryEntry> = {
  pe: {
    term: "P/E",
    en: "Price-to-Earnings Ratio",
    category: "dinh-gia",
    formula: "P/E = Giá cổ phiếu / EPS",
    text: "Giá cổ phiếu chia cho lợi nhuận mỗi cổ phiếu (EPS). P/E 10 nghĩa là trả 10 đồng cho 1 đồng lợi nhuận một năm; so với cùng ngành mới biết cao hay thấp.",
  },
  pb: {
    term: "P/B",
    en: "Price-to-Book Ratio",
    category: "dinh-gia",
    formula: "P/B = Giá cổ phiếu / BVPS",
    text: "Giá cổ phiếu chia cho giá trị sổ sách mỗi cổ phiếu (BVPS). Hay dùng cho ngân hàng, chứng khoán vì tài sản chủ yếu là tiền và các khoản cho vay.",
  },
  eps: {
    term: "EPS",
    en: "Earnings Per Share",
    category: "co-ban",
    formula: "EPS = LNST cổ đông công ty mẹ / Số cổ phiếu",
    text: "Lợi nhuận sau thuế của cổ đông công ty mẹ chia cho số cổ phiếu: mỗi cổ phiếu 'làm ra' bao nhiêu đồng lãi trong năm.",
  },
  bvps: {
    term: "BVPS",
    en: "Book Value Per Share",
    category: "co-ban",
    formula: "BVPS = Vốn chủ sở hữu / Số cổ phiếu",
    text: "Vốn chủ sở hữu chia cho số cổ phiếu: giá trị sổ sách của một cổ phiếu.",
  },
  roe: {
    term: "ROE",
    en: "Return on Equity",
    category: "co-ban",
    formula: "ROE = LNST / Vốn chủ sở hữu bình quân",
    text: "Lợi nhuận chia cho vốn chủ sở hữu: mỗi 100 đồng vốn của cổ đông tạo ra bao nhiêu đồng lãi một năm. Càng cao và càng ổn định qua nhiều năm càng tốt.",
  },
  roa: {
    term: "ROA",
    en: "Return on Assets",
    category: "co-ban",
    formula: "ROA = LNST / Tổng tài sản bình quân",
    text: "Lợi nhuận chia cho tổng tài sản: doanh nghiệp dùng tài sản hiệu quả đến đâu. Ngân hàng thường có ROA thấp vì tài sản rất lớn.",
  },
  median: {
    term: "Trung vị ngành",
    en: "Industry Median",
    category: "co-ban",
    text: "Giá trị nằm giữa khi xếp các doanh nghiệp cùng ngành từ thấp đến cao. Ít bị kéo lệch bởi một vài công ty quá lớn hoặc quá nhỏ so với số trung bình.",
  },
  volatility: {
    term: "Độ biến động",
    en: "Volatility",
    category: "rui-ro",
    formula: "Độ lệch chuẩn lợi suất ngày × √250",
    text: "Mức dao động giá điển hình trong một năm. 40%/năm nghĩa là giá thường xuyên lên xuống mạnh; càng cao càng khó đoán ngắn hạn.",
  },
  drawdown: {
    term: "Sụt giảm lớn nhất",
    en: "Maximum Drawdown",
    category: "rui-ro",
    formula: "(Đáy − Đỉnh trước đó) / Đỉnh trước đó",
    text: "Mức giảm sâu nhất từ một đỉnh giá xuống đáy sau đó trong kỳ. Cho biết nếu mua đúng đỉnh, bạn từng phải chịu lỗ tạm thời bao nhiêu.",
  },
  liquidity: {
    term: "Thanh khoản",
    en: "Liquidity",
    category: "rui-ro",
    formula: "Trung bình giá trị khớp 20 phiên",
    text: "Giá trị cổ phiếu được mua bán mỗi phiên. Thanh khoản thấp thì khó mua/bán số lượng lớn mà không làm giá chạy.",
  },
  beta: {
    term: "Beta",
    en: "Market Sensitivity",
    category: "rui-ro",
    formula: "Cov(lợi suất mã, VN-Index) / Var(VN-Index)",
    text: "Độ nhạy của giá mã so với VN-Index. Beta 1,5: thị trường giảm 1% thì mã này thường giảm khoảng 1,5%.",
  },
  breadth: {
    term: "Độ rộng thị trường",
    en: "Market Breadth",
    category: "thi-truong",
    formula: "Số mã tăng / (Số mã tăng + Số mã giảm)",
    text: "Tỷ lệ mã tăng giá trên tổng số mã tăng và giảm trong phiên. Trên 50% là đa số cổ phiếu tăng.",
  },
  ema: {
    term: "EMA",
    en: "Exponential Moving Average",
    category: "ky-thuat",
    text: "Đường trung bình giá có trọng số nghiêng về các phiên gần đây. Giá nằm trên EMA thường được xem là xu hướng tăng.",
  },
  macd: {
    term: "MACD",
    en: "Moving Average Convergence Divergence",
    category: "ky-thuat",
    formula: "MACD = EMA12 − EMA26; tín hiệu = EMA9 của MACD",
    text: "Chênh lệch giữa EMA12 và EMA26, dùng để nhận biết đà tăng/giảm. MACD cắt lên đường tín hiệu là đà đang mạnh lên.",
  },
  rsi: {
    term: "RSI",
    en: "Relative Strength Index",
    category: "ky-thuat",
    formula: "RSI = 100 − 100 / (1 + TB tăng / TB giảm), 14 phiên",
    text: "Chỉ số sức mạnh tương đối từ 0 đến 100. Trên 70 được quy ước là 'quá mua', dưới 30 là 'quá bán'; không phải tín hiệu chắc chắn.",
  },
  atr: {
    term: "ATR",
    en: "Average True Range",
    category: "ky-thuat",
    formula: "Trung bình 14 phiên của biên độ thực mỗi phiên",
    text: "Biên độ dao động trung bình mỗi phiên tính bằng đồng. Dùng để đặt mức dừng lỗ phù hợp với độ biến động của mã.",
  },
  upside: {
    term: "Chênh lệch so với giá hợp lý (upside)",
    en: "Gap to Fair Value",
    category: "dinh-gia",
    formula: "Giá hợp lý cơ sở / Giá hiện tại − 1",
    text: "Khoảng cách từ giá hiện tại đến giá hợp lý ước tính ở kịch bản cơ sở. Phụ thuộc giả định định giá, không phải lợi nhuận chắc chắn.",
  },
  backtest: {
    term: "Backtest",
    en: "Backtest",
    category: "ky-thuat",
    text: "Chạy thử một quy tắc mua/bán trên dữ liệu quá khứ, có tính phí và thuế, để xem nó từng hoạt động ra sao. Quá khứ không bảo đảm tương lai.",
  },
};

export function lookup(key: string) {
  return GLOSSARY[key.toLowerCase()];
}

// Accent-insensitive search over term, English name and explanation.
const fold = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

export function filterGlossary(query: string, category: GlossaryCategory | "all" = "all") {
  const q = fold(query.trim());
  return Object.entries(GLOSSARY).filter(
    ([, e]) =>
      (category === "all" || e.category === category) &&
      (!q || fold(`${e.term} ${e.en} ${e.text}`).includes(q)),
  );
}
