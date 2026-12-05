import {
  addDaysISO,
  caracasTodayISO,
  formatPct,
  monthLabel,
  resolveDashboardRange,
  shortDateLabel,
} from "./dashboard";

describe("resolveDashboardRange", () => {
  const today = "2026-12-05";
  it("sin parámetros no filtra", () => {
    expect(resolveDashboardRange({}, today)).toEqual({ preset: "todo", from: null, to: null });
  });
  it("presets relativos a hoy", () => {
    expect(resolveDashboardRange({ rango: "30d" }, today)).toEqual({
      preset: "30d",
      from: "2026-11-05",
      to: today,
    });
    expect(resolveDashboardRange({ rango: "90d" }, today).from).toBe("2026-09-06");
    expect(resolveDashboardRange({ rango: "anio" }, today).from).toBe("2026-01-01");
  });
  it("un preset desconocido equivale a todo", () => {
    expect(resolveDashboardRange({ rango: "'; drop table" }, today).preset).toBe("todo");
  });
  it("fechas personalizadas ganan al preset y se intercambian si vienen al revés", () => {
    expect(
      resolveDashboardRange({ rango: "30d", desde: "2026-03-01", hasta: "2026-01-01" }, today),
    ).toEqual({ preset: "custom", from: "2026-01-01", to: "2026-03-01" });
  });
  it("acepta solo desde o solo hasta", () => {
    expect(resolveDashboardRange({ desde: "2026-03-01" }, today)).toEqual({
      preset: "custom",
      from: "2026-03-01",
      to: null,
    });
  });
  it("ignora fechas inválidas", () => {
    expect(resolveDashboardRange({ desde: "2026-02-31", hasta: "ayer" }, today).preset).toBe(
      "todo",
    );
  });
});

describe("helpers de fecha", () => {
  it("addDaysISO cruza meses y años", () => {
    expect(addDaysISO("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDaysISO("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("caracasTodayISO usa UTC-4", () => {
    expect(caracasTodayISO(new Date("2026-12-06T02:00:00Z"))).toBe("2026-12-05");
    expect(caracasTodayISO(new Date("2026-12-06T05:00:00Z"))).toBe("2026-12-06");
  });
  it("etiquetas", () => {
    expect(monthLabel("2026-12-01")).toBe("dic 2026");
    expect(shortDateLabel("2026-01-07")).toBe("7 ene");
    expect(formatPct(62.5)).toBe("62,5 %");
    expect(formatPct(null)).toBe("—");
  });
});
