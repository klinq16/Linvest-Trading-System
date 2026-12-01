import type {
  FinancialTable,
  NewsResponse,
  PeerStats,
  RatioTable,
  SummaryPoint,
  SymbolInfo,
} from "@/lib/api/types";
import type { Analysis } from "@/features/recommendations/fundamental";
import type { DailyBar } from "@/features/technicals/chart-data";
import type { ResearchReport } from "@/features/recommendations/research-types";
import type { Risk } from "@/features/risk/risk-card";
export type Technical = {
  count: number;
  as_of: string | null;
  metrics: Record<string, number | null>;
  observations: string[];
  methodology?: string;
  source?: string;
  basis?: string;
  stale?: boolean;
};
export type Report = {
  version?: number;
  recommendation?: Partial<Analysis> &
    Pick<Analysis, "ticker" | "rating" | "status">;
  research_commentary?: ResearchReport | null;
  price_history?: {
    bars: DailyBar[];
    source: string;
    basis: string;
    as_of: string | null;
    stale: boolean;
  };
  id: string;
  created_at: string;
  expires_at: string;
  dataset_id: string;
  profile: SymbolInfo;
  years: number[];
  options: { years: number; chart_days?: number } & Record<
    string,
    number | null | undefined
  >;
  summary: SummaryPoint[];
  tables: Record<string, FinancialTable["items"]>;
  ratios: RatioTable["items"];
  quote: {
    price: number | null;
    as_of: string | null;
    shares: number | null;
    eps: number | null;
    bvps: number | null;
    pe: number | null;
    pb: number | null;
  };
  comparison: { time: string; stock: number; benchmark: number }[];
  technical: Technical;
  // Absent on snapshots created before the risk block existed.
  risk?: Risk;
  peers: PeerStats;
  peer_rows: {
    ticker: string;
    name: string;
    roe: number | null;
    roa: number | null;
  }[];
  valuation: {
    methods: {
      method: string;
      kind: string;
      input: number;
      multiples: Record<string, number>;
      values: Record<string, number>;
    }[];
    targets: Record<string, number | null>;
    upside: number | null;
    note: string;
    // Added with sector-default multiples; absent on older snapshots.
    defaults?: Record<
      string,
      { bear: number; base: number; bull: number; source: string }
    >;
    defaulted?: string[];
    warnings?: string[];
  };
  news: NewsResponse["items"];
  news_coverage: string;
  mapping: Record<
    string,
    { code: string | null; name: string | null; value: number | null }
  >;
  checks: { status: string; name: string; detail: string }[];
  sources: {
    item: string;
    source: string;
    as_of: string | null;
    fetched_at: string | null;
    note: string;
  }[];
  findings: string[];
  limitations: string[];
};
