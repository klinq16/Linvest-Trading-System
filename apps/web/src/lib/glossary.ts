// Plain-language definitions for beginners. One sentence each: what it is and
// how to read it. Keys are matched case-insensitively by <Term>.
export const GLOSSARY: Record<string, { term: string; text: string }> = {
  pe: {
    term: "P/E",
    text: "Giá cổ phiếu chia cho lợi nhuận mỗi cổ phiếu (EPS). P/E 10 nghĩa là trả 10 đồng cho 1 đồng lợi nhuận một năm; so với cùng ngành mới biết cao hay thấp.",
  },
  pb: {
    term: "P/B",
    text: "Giá cổ phiếu chia cho giá trị sổ sách mỗi cổ phiếu (BVPS). Hay dùng cho ngân hàng, chứng khoán vì tài sản chủ yếu là tiền và các khoản cho vay.",
  },
  eps: {
    term: "EPS",
    text: "Lợi nhuận sau thuế của cổ đông công ty mẹ chia cho số cổ phiếu: mỗi cổ phiếu 'làm ra' bao nhiêu đồng lãi trong năm.",
  },
  bvps: {
    term: "BVPS",
    text: "Vốn chủ sở hữu chia cho số cổ phiếu: giá trị sổ sách của một cổ phiếu.",
  },
  roe: {
    term: "ROE",
    text: "Lợi nhuận chia cho vốn chủ sở hữu: mỗi 100 đồng vốn của cổ đông tạo ra bao nhiêu đồng lãi một năm. Càng cao và càng ổn định qua nhiều năm càng tốt.",
  },
  roa: {
    term: "ROA",
    text: "Lợi nhuận chia cho tổng tài sản: doanh nghiệp dùng tài sản hiệu quả đến đâu. Ngân hàng thường có ROA thấp vì tài sản rất lớn.",
  },
  median: {
    term: "Trung vị ngành",
    text: "Giá trị nằm giữa khi xếp các doanh nghiệp cùng ngành từ thấp đến cao. Ít bị kéo lệch bởi một vài công ty quá lớn hoặc quá nhỏ so với số trung bình.",
  },
  volatility: {
    term: "Độ biến động",
    text: "Mức dao động giá điển hình trong một năm. 40%/năm nghĩa là giá thường xuyên lên xuống mạnh; càng cao càng khó đoán ngắn hạn.",
  },
  drawdown: {
    term: "Sụt giảm lớn nhất",
    text: "Mức giảm sâu nhất từ một đỉnh giá xuống đáy sau đó trong kỳ. Cho biết nếu mua đúng đỉnh, bạn từng phải chịu lỗ tạm thời bao nhiêu.",
  },
  liquidity: {
    term: "Thanh khoản",
    text: "Giá trị cổ phiếu được mua bán mỗi phiên. Thanh khoản thấp thì khó mua/bán số lượng lớn mà không làm giá chạy.",
  },
  beta: {
    term: "Beta",
    text: "Độ nhạy của giá mã so với VN-Index. Beta 1,5: thị trường giảm 1% thì mã này thường giảm khoảng 1,5%.",
  },
  breadth: {
    term: "Độ rộng thị trường",
    text: "Tỷ lệ mã tăng giá trên tổng số mã tăng và giảm trong phiên. Trên 50% là đa số cổ phiếu tăng.",
  },
  ema: {
    term: "EMA",
    text: "Đường trung bình giá có trọng số nghiêng về các phiên gần đây. Giá nằm trên EMA thường được xem là xu hướng tăng.",
  },
  macd: {
    term: "MACD",
    text: "Chênh lệch giữa EMA12 và EMA26, dùng để nhận biết đà tăng/giảm. MACD cắt lên đường tín hiệu là đà đang mạnh lên.",
  },
  rsi: {
    term: "RSI",
    text: "Chỉ số sức mạnh tương đối từ 0 đến 100. Trên 70 được quy ước là 'quá mua', dưới 30 là 'quá bán'; không phải tín hiệu chắc chắn.",
  },
  atr: {
    term: "ATR",
    text: "Biên độ dao động trung bình mỗi phiên tính bằng đồng. Dùng để đặt mức dừng lỗ phù hợp với độ biến động của mã.",
  },
  upside: {
    term: "Chênh lệch so với giá hợp lý (upside)",
    text: "Khoảng cách từ giá hiện tại đến giá hợp lý ước tính ở kịch bản cơ sở. Phụ thuộc giả định định giá, không phải lợi nhuận chắc chắn.",
  },
  backtest: {
    term: "Backtest",
    text: "Chạy thử một quy tắc mua/bán trên dữ liệu quá khứ, có tính phí và thuế, để xem nó từng hoạt động ra sao. Quá khứ không bảo đảm tương lai.",
  },
};

export function lookup(key: string) {
  return GLOSSARY[key.toLowerCase()];
}
