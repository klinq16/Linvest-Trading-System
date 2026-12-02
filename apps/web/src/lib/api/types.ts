export type SymbolInfo = {
  vn30?: boolean;
  ticker: string;
  name: string;
  exchange: string;
  sector: string;
  industry: string;
  icb4: string;
  website: string;
};
export type SummaryPoint = {
  year: number;
  revenue: number | null;
  profit: number | null;
  assets: number | null;
  roa: number | null;
  roe: number | null;
};
export type StockOverview = {
  profile: SymbolInfo;
  series: SummaryPoint[];
  years: number[];
  source: string;
  dataset_id: string;
  imported_at: string;
  notes: string[];
  price: null;
};
export type SymbolsResponse = {
  items: SymbolInfo[];
  total: number;
  page: number;
  page_size: number;
};
export type MarketOverview = {
  symbols: number;
  exchanges: Record<string, number>;
  financial_coverage: number;
  years: number[];
  sectors: { name: string; count: number }[];
  imported_at: string;
  market_data: { state: string; note: string };
};
export type FinancialTable = {
  years: number[];
  items: {
    code: string;
    name: string;
    values: Record<string, number | null>;
  }[];
  unit: string;
};
export type RatioTable = {
  years: number[];
  items: {
    code: string;
    name: string;
    group: string;
    formula: string;
    fmt: string;
    values: Record<string, number | null>;
  }[];
  note: string;
};
export type PeerStats = {
  year: number | null;
  level?: string;
  name?: string;
  count: number;
  metrics: {
    key: string;
    own: number | null;
    count: number;
    mean: number | null;
    median: number | null;
  }[];
  note: string;
};
export type NewsResponse = {
  items: {
    title: string;
    url: string;
    source: string;
    published_at: string;
    summary?: string;
    category?: string;
    articles?: {
      title: string;
      url: string;
      source: string;
      published_at: string;
    }[];
  }[];
  from?: string;
  as_of?: string;
  article_count?: number;
  last_success_at?: string | null;
  sync_status?: string;
  category_counts?: Record<string, number>;
  total: number;
  page: number;
  coverage: string;
  note: string;
  last_updated: string | null;
};
export type DataStatus = {
  ready: boolean;
  symbols?: number;
  news?: {
    checked: number;
    with_articles: number;
    states: Record<string, number>;
    note: string;
  };
  ambiguous_ticker_years?: number;
  dataset_id: string | null;
  source: string;
  imported_at: string | null;
  ssi: string;
  note: string;
  manifest: {
    rows: number;
    ratio_catalog_count: number;
    excluded_conflicts: number;
    notes: string[];
    start_year: number;
  } | null;
};
