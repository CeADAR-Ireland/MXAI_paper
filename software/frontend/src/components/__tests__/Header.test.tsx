import { describe, it, expect } from "vitest";
import { render, screen } from "../../tests/test-utils";
import Header from "../Header";

describe("Header", () => {
  it("renders without crashing", () => {
    render(<Header />);
    expect(screen.getByRole("banner")).toBeInTheDocument();
  });

  it("displays MXAI text", () => {
    render(<Header />);
    expect(screen.getByText("MXAI")).toBeInTheDocument();
  });

  it("displays Explainable AI subtitle", () => {
    render(<Header />);
    expect(screen.getByText("Explainable AI")).toBeInTheDocument();
  });
});
