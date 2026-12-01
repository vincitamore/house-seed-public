import { describe, expect, test } from "bun:test";
import { formatDaemonLogCell } from "./MercuryMember.tsx";

describe("formatDaemonLogCell", () => {
  test("pads short line to width so residual glyphs clear", () => {
    const cell = formatDaemonLogCell("short", 12);
    expect(cell.length).toBe(12);
    expect(cell.startsWith("short")).toBe(true);
    expect(cell.endsWith(" ")).toBe(true);
  });

  test("truncates long line without exceeding width", () => {
    const cell = formatDaemonLogCell("abcdefghijklmnopqrstuvwxyz", 10);
    expect(cell.length).toBe(10);
    expect(cell.endsWith(".")).toBe(true);
  });

  test("unicode arrow becomes ascii so OpenTUI cells do not smear", () => {
    const cell = formatDaemonLogCell("  [HEARTBEAT] resting \u2192 alert (2s interval)", 48);
    expect(cell).toContain("->");
    expect(cell).not.toContain("\u2192");
    expect(cell.length).toBe(48);
    // Must not resemble smash pattern from operator report
    expect(cell).not.toMatch(/wrestingt/);
    expect(cell).not.toMatch(/rintherval/);
  });

  test("empty slot uses spaces of full width", () => {
    expect(formatDaemonLogCell("", 5).length).toBe(5);
  });
});
