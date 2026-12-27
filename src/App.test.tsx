import { act, fireEvent, render, screen } from "@testing-library/react";
import App from "./App";
import { setFormState, useFormStore } from "@/store";

test("renders app header and settings button", () => {
  render(<App />);
  expect(screen.getByText(/Guitar Scale Finder/i)).toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: /settings/i }).length).toBeGreaterThan(0);
});

describe("App stand view", () => {
  beforeEach(() => {
    setFormState({ scale: "minor", tone: "a", standView: false, selectedPosition: null, selectedChordDegree: null });
  });

  it("gives the screen to the neck on F, with the keys under it, and Esc brings the page back", () => {
    const { container } = render(<App />);
    expect(container.querySelector(".stand")).toBeNull();

    fireEvent.keyDown(window, { key: "f" });
    expect(useFormStore.getState().standView).toBe(true);
    expect(container.querySelector(".stand")).not.toBeNull();
    const neck = screen.getByRole("grid");
    const keys = screen.getByRole("radiogroup", { name: "Key" });
    expect(neck.compareDocumentPosition(keys) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(container.querySelector(".stand")).toBeNull();
  });

  it("leaves the choice alone on a screen too short for anything else", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("max-height"), addEventListener: () => {}, removeEventListener: () => {},
    }));
    try {
      const { container } = render(<App />);
      expect(container.querySelector(".stand")).not.toBeNull();
      fireEvent.keyDown(window, { key: "f" });
      expect(useFormStore.getState().standView).toBe(false);

      act(() => setFormState({ standView: true }));
      fireEvent.keyDown(window, { key: "f" });
      fireEvent.keyDown(window, { key: "Escape" });
      expect(useFormStore.getState().standView).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("zooms in on the position being practised", () => {
    const { container } = render(<App />);
    const width = () => container.querySelector<HTMLElement>(".neck")!.parentElement!.style.width;
    act(() => setFormState({ selectedPosition: 4 }));
    expect(width()).toBe("");
    act(() => setFormState({ standView: true }));
    expect(width()).toContain("100cqw");
  });
});
