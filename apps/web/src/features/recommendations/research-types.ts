export type EvidenceFact = {
  id: string;
  label: string;
  display: string;
  value: number | null;
  unit: string | null;
  period: string | null;
  source: string;
  tone: "neutral" | "positive" | "negative" | "caution";
  meaning: string;
};
export type ResearchChart = {
  key: string;
  title: string;
  unit: string;
  note: string;
  reference?: number | null;
  series: { name: string; points: { label: string; value: number }[] }[];
};
export type ResearchReport = {
  id?: string;
  analysis_id: string;
  ticker: string;
  version: string;
  status: string;
  source: "ai" | "rules";
  model: string | null;
  created_at?: string;
  word_count: number | null;
  analysis_status?: string;
  analysis_message?: string;
  sections: {
    key: string;
    title: string;
    paragraphs: { text: string; evidence_ids: string[] }[];
  }[];
  evidence: {
    facts: Record<string, EvidenceFact>;
    charts: ResearchChart[];
    sources: {
      item: string;
      source: string;
      period?: string;
      as_of?: string;
      note?: string;
    }[];
    summary: {
      rating: string;
      score: number | null;
      price: number | null;
      target: number | null;
      upside: number | null;
      session: string | null;
      period: string | null;
    };
  };
};
