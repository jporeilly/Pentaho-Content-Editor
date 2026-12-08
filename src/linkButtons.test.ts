import { describe, it, expect } from "vitest";

import {
  launcherKeyFor, linkButtonMarkup, linkRowProblem, linkRows, mergeLinkRows,
  type Launchers,
} from "./linkButtons";

const SD: Launchers = {
  spoon: {
    label: "Pentaho Data Integration",
    windows: "C:\\Pentaho\\design-tools\\data-integration\\spoon.bat",
    fileArg: "-file=",
  },
  puc: { label: "Pentaho User Console", action: "Log into", url: "http://localhost:8080/pentaho" },
};

describe("linkRows", () => {
  it("lists URL launchers only", () => {
    expect(linkRows(SD)).toEqual([
      { key: "puc", label: "Pentaho User Console", url: "http://localhost:8080/pentaho", action: "Log into" },
    ]);
    expect(linkRows(undefined)).toEqual([]);
  });
});

describe("launcherKeyFor", () => {
  it("slugs the label and avoids keys already taken", () => {
    expect(launcherKeyFor("EMQX Dashboard", [])).toBe("emqx-dashboard");
    expect(launcherKeyFor("EMQX Dashboard", ["emqx-dashboard"])).toBe("emqx-dashboard-2");
    expect(launcherKeyFor("  !!  ", [])).toBe("link");
  });
});

describe("linkRowProblem", () => {
  const ok = { key: "emqx-dashboard", label: "EMQX Dashboard", url: "http://localhost:18083", action: "" };
  it("accepts a localhost http address", () => {
    expect(linkRowProblem(ok)).toBeNull();
  });
  it("refuses a blank name, a non-web address and a bad key", () => {
    expect(linkRowProblem({ ...ok, label: " " })).toMatch(/name/);
    expect(linkRowProblem({ ...ok, url: "localhost:18083" })).toMatch(/http/);
    expect(linkRowProblem({ ...ok, url: "file:///C:/x" })).toMatch(/http/);
    expect(linkRowProblem({ ...ok, key: "Bad Key" })).toMatch(/key/);
  });
});

describe("mergeLinkRows", () => {
  it("keeps program launchers untouched and replaces the URL ones", () => {
    const out = mergeLinkRows(SD, [
      { key: "emqx-dashboard", label: " EMQX Dashboard ", url: " http://localhost:18083 ", action: "" },
    ]);
    expect(out.spoon).toBe(SD.spoon);
    expect(out.puc).toBeUndefined();
    expect(out["emqx-dashboard"]).toEqual({ label: "EMQX Dashboard", url: "http://localhost:18083" });
  });
  it("keeps keys it doesn't edit on an existing URL launcher", () => {
    const out = mergeLinkRows({ puc: { ...SD.puc, extra: 1 } }, [
      { key: "puc", label: "PUC", url: "http://localhost:8080/pentaho", action: "" },
    ]);
    expect(out.puc).toEqual({ label: "PUC", url: "http://localhost:8080/pentaho", extra: 1 });
  });
});

describe("linkButtonMarkup", () => {
  it("writes the button the Engine turns into a LauncherButton", () => {
    expect(linkButtonMarkup({ key: "emqx-dashboard", label: "EMQX Dashboard", url: "x", action: "" }))
      .toBe('<button data-launch="emqx-dashboard">Open EMQX Dashboard</button>\n\n');
    expect(linkButtonMarkup({ key: "puc", label: "Pentaho User Console", url: "x", action: "Log into" }))
      .toBe('<button data-launch="puc">Log into Pentaho User Console</button>\n\n');
  });
});
