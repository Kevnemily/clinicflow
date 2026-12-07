/** Unit tests for the NEW Scheduling Engine, using an in-memory fake repository (no reused components). */
import { describe, expect, it } from "vitest";
import { assertSlotFree, overlaps, validateSlot, type SlotRepository } from "@/lib/scheduling";
import { SlotConflictError, ValidationError } from "@/lib/errors";
import { slotAt } from "./helpers";

describe("Scheduling Engine", () => {
  it("treats back-to-back slots as non-overlapping", () => {
    expect(overlaps(slotAt(2, 10), slotAt(2, 11), slotAt(2, 11), slotAt(2, 12))).toBe(false);
    expect(overlaps(slotAt(2, 10), slotAt(2, 11), slotAt(2, 10, 30), slotAt(2, 11, 30))).toBe(true);
  });

  it("rejects slots outside working hours and in the past", () => {
    expect(() => validateSlot(slotAt(2, 20), slotAt(2, 20, 30))).toThrow(ValidationError);
    expect(() => validateSlot(slotAt(-1, 10), slotAt(-1, 10, 30))).toThrow(ValidationError);
    expect(() => validateSlot(slotAt(2, 10), slotAt(2, 10, 30))).not.toThrow();
  });

  it("raises SlotConflictError using any repository implementation", async () => {
    const repo: SlotRepository = {
      findOverlapping: async () => [{ id: "x", startsAt: slotAt(2, 10), endsAt: slotAt(2, 11) }],
    };
    await expect(assertSlotFree(repo, "d1", slotAt(2, 10, 30), slotAt(2, 11, 30))).rejects.toBeInstanceOf(SlotConflictError);
  });
});
