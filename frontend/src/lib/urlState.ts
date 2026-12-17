export type AppTab = "feed" | "calendar" | "cr";

export interface UrlState {
  tab: AppTab;
  cat: string;
  q: string;
  id: string;
  date: string;
}

export const DEFAULT_URL_STATE: UrlState = {
  tab: "feed",
  cat: "",
  q: "",
  id: "",
  date: "",
};

export function readUrlState(search = window.location.search): UrlState {
  const params = new URLSearchParams(search);
  const tab = params.get("tab");
  return {
    tab: tab === "calendar" || tab === "cr" || tab === "feed" ? tab : "feed",
    cat: params.get("cat") ?? "",
    q: params.get("q") ?? "",
    id: params.get("id") ?? "",
    date: params.get("date") ?? "",
  };
}

export function writeUrlState(
  current: UrlState,
  patch: Partial<UrlState>,
  mode: "push" | "replace" = "push",
): UrlState {
  const next = { ...current, ...patch };
  const params = new URLSearchParams();
  if (next.tab !== "feed") params.set("tab", next.tab);
  if (next.cat) params.set("cat", next.cat);
  if (next.q) params.set("q", next.q);
  if (next.id) params.set("id", next.id);
  if (next.date) params.set("date", next.date);
  const query = params.toString();
  const url = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
  if (mode === "replace") window.history.replaceState(null, "", url);
  else window.history.pushState(null, "", url);
  return next;
}
