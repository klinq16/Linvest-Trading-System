import { RATING_DISPLAY, relabelText } from "@/lib/rating";

type NarrativeSection = {
  title: string;
  paragraphs: string[];
  caveat: boolean;
};

const TOPICS: [RegExp, string][] = [
  [/^(Xếp hạng hệ thống|Kết luận|Khuyến nghị)/iu, "Kết luận"],
  [/^(Cơ sở phân tích|Phân tích dựa|Cơ sở dữ liệu)/iu, "Cơ sở dữ liệu"],
  [
    /^(LNST|Doanh thu|Lợi nhuận|CIR|ROE|ROA|Vận hành)/iu,
    "Hoạt động kinh doanh",
  ],
  [/^(Giá mục tiêu|Định giá|Độ tin cậy định giá)/iu, "Định giá"],
  [/^(Về kỹ thuật|Kỹ thuật)/iu, "Tín hiệu kỹ thuật"],
  [/^Rủi ro/iu, "Rủi ro"],
  [/^(Giới hạn|Số liệu có thể|Kết quả là)/iu, "Giới hạn dữ liệu"],
];

export function narrativeSections(text: string): NarrativeSection[] {
  const sections: NarrativeSection[] = [];
  let current: NarrativeSection | undefined;
  // A decimal point, date or unit never ends a sentence here.
  const sentences = text.trim().split(/\n\s*\n|(?<=[.!?])\s+(?=[A-ZÀ-ỴĐ])/u);
  for (const sentence of sentences) {
    const value = sentence.trim();
    if (!value) continue;
    const title = TOPICS.find(([pattern]) => pattern.test(value))?.[1];
    if (title) {
      current = sections.find((section) => section.title === title);
      if (!current) {
        current = {
          title,
          paragraphs: [],
          caveat: title === "Giới hạn dữ liệu",
        };
        sections.push(current);
      }
    } else if (!current) {
      current = { title: "Nhận định", paragraphs: [], caveat: false };
      sections.push(current);
    }
    current.paragraphs.push(value);
  }
  return sections;
}

export function narrativeEmphasis(raw: string) {
  // Stored narratives use rating codes; show the display labels instead.
  const text = relabelText(raw);
  const labels = Object.values(RATING_DISPLAY)
    .sort((a, b) => b.length - a.length)
    .join("|");
  const other =
    /\bCAO\b|TRUNG BÌNH|THẤP|[+−-]?\d[\d.,]*(?:\/100|x|\s*%|\s+(?:đ\/cp|tỷ VND|lần|điểm))/
      .source;
  const facts = new RegExp(`(${labels}|${other})`, "g");
  const whole = new RegExp(`^(?:${labels}|${other})$`);
  return text
    .split(facts)
    .filter(Boolean)
    .map((part) => ({ text: part, strong: whole.test(part) }));
}
