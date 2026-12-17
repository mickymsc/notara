import { afterEach, describe, expect, it } from "vitest";

import { readUrlState, writeUrlState } from "./urlState";

describe("URL state", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("round-trips tab, filter, search, notice, and calendar date in query params", () => {
    const state = writeUrlState(readUrlState("?cat=Exams"), {
      tab: "calendar",
      q: "midterm",
      id: "notice-1",
      date: "2026-06-21",
    });

    expect(state).toEqual({
      tab: "calendar",
      cat: "Exams",
      q: "midterm",
      id: "notice-1",
      date: "2026-06-21",
    });
    expect(readUrlState()).toEqual(state);
    expect(window.location.pathname).toBe("/");
  });

  it("omits default values and falls back from unknown tabs", () => {
    expect(readUrlState("?tab=unknown")).toMatchObject({ tab: "feed" });
    writeUrlState(readUrlState(), { tab: "feed", cat: "", q: "", id: "", date: "" });
    expect(window.location.search).toBe("");
  });
});
