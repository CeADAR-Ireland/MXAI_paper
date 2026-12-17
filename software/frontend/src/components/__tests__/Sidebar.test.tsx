import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Sidebar from "../Sidebar";

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<any>("react-router-dom");
  return { ...actual, useNavigate: () => vi.fn() };
});

describe("Sidebar", () => {
  const renderSidebar = () =>
    render(
      <MemoryRouter>
        <Sidebar activeSection="explanations" />
      </MemoryRouter>,
    );

  it("renders without crashing", () => {
    renderSidebar();
    expect(document.body).toBeTruthy();
  });

  it("displays Explanations menu item", () => {
    renderSidebar();
    expect(screen.getByText("Explanations")).toBeInTheDocument();
  });

  it("displays User Guide menu item", () => {
    renderSidebar();
    expect(screen.getByText("User Guide")).toBeInTheDocument();
  });
});
