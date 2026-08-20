export interface Listing {
  title: string;
  price: string | null;
  location: string | null;
  url: string | null;
  image: string | null;
  postedAtRaw: string | null;
  postedAtISO: string | null; // parsed date, ISO string, null if unknown
}

export interface ScrapeMeta {
  pagesFetched: number;
  totalRawSeen: number;
  totalInDateRange: number;
  dateUnknownSkipped: number;
  advisorRemoved: number;
  detailChecked: number;
  detailUnchecked: number; // kept but not verified (cap reached / time budget)
  truncatedByTimeBudget: boolean;
  stoppedReason: string;
}

export interface ScrapeResponse {
  listings: Listing[];
  meta: ScrapeMeta;
}

export interface ScrapeRequestBody {
  fromDate: string; // yyyy-mm-dd
  toDate: string; // yyyy-mm-dd
}
