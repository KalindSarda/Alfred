import { describe, expect, it } from "vitest";
import { closesOnBackdrop, isEntryElement, SWIPE_DISTANCE, swipeOutcome } from "../../web/src/sheetRules";

const untouched = { dirty: false, touched: false, guard: true };

describe("a tap outside a sheet", () => {
  it("closes a sheet nothing has been typed into", () => {
    expect(closesOnBackdrop(untouched)).toBe(true);
  });

  it("does not close a sheet with typed input: the draft is kept", () => {
    // New transaction: type "450 swiggy", tap the dimmed area, and the sheet stays with the text in it.
    expect(closesOnBackdrop({ ...untouched, touched: true })).toBe(false);
  });

  it("does not close a sheet its caller says is dirty", () => {
    expect(closesOnBackdrop({ ...untouched, dirty: true })).toBe(false);
  });

  it("always closes a sheet that is only a picker or a search", () => {
    expect(closesOnBackdrop({ dirty: false, touched: true, guard: false })).toBe(true);
    expect(closesOnBackdrop({ dirty: true, touched: true, guard: false })).toBe(true);
  });
});

describe("a swipe down on a sheet", () => {
  it("closes on a long drag, or a short fast one", () => {
    expect(swipeOutcome({ dy: SWIPE_DISTANCE, speed: 0 }, untouched)).toBe("close");
    expect(swipeOutcome({ dy: 300, speed: 0.1 }, untouched)).toBe("close");
    expect(swipeOutcome({ dy: 40, speed: 0.9 }, untouched)).toBe("close");
  });

  it("springs back from a short slow drag, or a tiny fast one", () => {
    expect(swipeOutcome({ dy: SWIPE_DISTANCE - 1, speed: 0.2 }, untouched)).toBe("snap");
    expect(swipeOutcome({ dy: 10, speed: 2 }, untouched)).toBe("snap");
    expect(swipeOutcome({ dy: 0, speed: 0 }, untouched)).toBe("snap");
  });

  it("always springs back when something has been typed", () => {
    expect(swipeOutcome({ dy: 500, speed: 3 }, { ...untouched, touched: true })).toBe("snap");
    expect(swipeOutcome({ dy: 500, speed: 3 }, { ...untouched, dirty: true })).toBe("snap");
  });
});

describe("what counts as typing", () => {
  it("is a text box, a number, a date, a textarea, a select, a checkbox or editable text", () => {
    const yes = [
      { tagName: "INPUT", type: "text" },
      { tagName: "INPUT", type: "number" },
      { tagName: "INPUT", type: "date" },
      { tagName: "INPUT", type: "checkbox" },
      { tagName: "INPUT" },
      { tagName: "TEXTAREA" },
      { tagName: "SELECT" },
      { tagName: "DIV", isContentEditable: true },
    ];
    for (const el of yes) expect(isEntryElement(el), JSON.stringify(el)).toBe(true);
  });

  it("is not a button, a search box or plain content", () => {
    const no = [{ tagName: "INPUT", type: "button" }, { tagName: "INPUT", type: "submit" }, { tagName: "INPUT", type: "search" }, { tagName: "BUTTON" }, { tagName: "DIV" }];
    for (const el of no) expect(isEntryElement(el), JSON.stringify(el)).toBe(false);
    expect(isEntryElement(null)).toBe(false);
  });
});
