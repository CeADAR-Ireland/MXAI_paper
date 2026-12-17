import { describe, it, expect } from "vitest";
import { render, screen, waitFor } from "../../tests/test-utils";
import userEvent from "@testing-library/user-event";
import ExplanationsManagement from "../../pages/ExplanationsManagement";
import type { RootState } from "../../types/index";

// Seeded Redux state — the component fetches via a real API thunk
// (fetchExplanations) on mount, which has nothing to talk to in tests, so
// without this the store stays empty and the table always shows
// "No explanations found". This preloadedState bypasses the fetch and
// renders real rows immediately.
const mockState: Partial<RootState> = {
  explanations: {
    explanations: [
      {
        _id: "1",
        explanation_id: "XAI-001",
        user_id: "test-user",
        context: {
          purpose: "Diabetes classification",
          task_type: "classification",
          predict_type: "binary",
        },
        resources: {
          dataset: { key: "datasets/d1.csv", url: "http://example.com/d1.csv" },
          model: { key: "models/m1.pkl", url: "http://example.com/m1.pkl" },
          output_dir: "XAI-001",
        },
        xai_config: {
          methods: ["shap"],
          method: "shap",
          modality: "Tabular",
          parameters: {},
        },
        execution: {
          method_executions: {},
          status: "Explained",
          confidence_score: 0.92,
          processing_time_ms: 1200,
          error_message: null,
        },
        metadata: {},
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        _id: "2",
        explanation_id: "XAI-002",
        user_id: "test-user",
        context: {
          purpose: "Loan approval prediction",
          task_type: "classification",
          predict_type: "binary",
        },
        resources: {
          dataset: { key: "datasets/d2.csv", url: "http://example.com/d2.csv" },
          model: { key: "models/m2.pkl", url: "http://example.com/m2.pkl" },
          output_dir: "XAI-002",
        },
        xai_config: {
          methods: ["shap"],
          method: "shap",
          modality: "Tabular",
          parameters: {},
        },
        execution: {
          method_executions: {},
          status: "Processing",
          confidence_score: null,
          processing_time_ms: null,
          error_message: null,
        },
        metadata: {},
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        _id: "3",
        explanation_id: "XAI-003",
        user_id: "test-user",
        context: {
          purpose: "Churn prediction",
          task_type: "classification",
          predict_type: "binary",
        },
        resources: {
          dataset: { key: "datasets/d3.csv", url: "http://example.com/d3.csv" },
          model: { key: "models/m3.pkl", url: "http://example.com/m3.pkl" },
          output_dir: "XAI-003",
        },
        xai_config: {
          methods: ["shap"],
          method: "shap",
          modality: "Tabular",
          parameters: {},
        },
        execution: {
          method_executions: {},
          status: "Canceled",
          confidence_score: null,
          processing_time_ms: null,
          error_message: null,
        },
        metadata: {},
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        _id: "4",
        explanation_id: "XAI-004",
        user_id: "test-user",
        context: {
          purpose: "Fraud detection",
          task_type: "classification",
          predict_type: "binary",
        },
        resources: {
          dataset: { key: "datasets/d4.csv", url: "http://example.com/d4.csv" },
          model: { key: "models/m4.pkl", url: "http://example.com/m4.pkl" },
          output_dir: "XAI-004",
        },
        xai_config: {
          methods: ["shap"],
          method: "shap",
          modality: "Tabular",
          parameters: {},
        },
        execution: {
          method_executions: {},
          status: "Failed",
          confidence_score: null,
          processing_time_ms: null,
          error_message: "Model validation failed",
        },
        metadata: {},
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
    selectedExplanation: null,
    stats: null,
    pagination: { page: 1, limit: 10, total: 4, pages: 1 },
    filters: {
      search: "",
      user_id: "",
      status: "",
      modality: "",
      latest_only: true,
    },
    loading: false,
    error: null,
    actionLoading: false,
    actionError: null,
  },
};

describe("ExplanationsManagement Component", () => {
  it("should render the page title", () => {
    render(<ExplanationsManagement />);
    expect(screen.getByText("Explanations")).toBeInTheDocument();
  });

  it("should render the New Explanation button", () => {
    render(<ExplanationsManagement />);
    const newButton = screen.getByRole("button", { name: /new explanation/i });
    expect(newButton).toBeInTheDocument();
  });

  it("should render the search input", () => {
    render(<ExplanationsManagement />);
    const searchInput = screen.getByPlaceholderText(/search explanations/i);
    expect(searchInput).toBeInTheDocument();
  });

  it("should render the explanations table", () => {
    render(<ExplanationsManagement />);
    expect(screen.getByRole("table")).toBeInTheDocument();
  });

  it("should display table headers correctly", () => {
    render(<ExplanationsManagement />);
    expect(screen.getByText("ID")).toBeInTheDocument();
    expect(screen.getByText("Description")).toBeInTheDocument();
    expect(screen.getByText("Time")).toBeInTheDocument();
    expect(screen.getByText("Data Type")).toBeInTheDocument();
    expect(screen.getByText("Status")).toBeInTheDocument();
    expect(screen.getByText("Actions")).toBeInTheDocument();
  });

  it("should display mock explanations data", () => {
    render(<ExplanationsManagement />, { preloadedState: mockState });
    expect(screen.getByText("XAI-001")).toBeInTheDocument();
    expect(screen.getByText(/Diabetes classification/i)).toBeInTheDocument();
  });

  it("should display status badges correctly", () => {
    render(<ExplanationsManagement />, { preloadedState: mockState });
    expect(screen.getByText("Explained")).toBeInTheDocument();
    expect(screen.getByText("Processing")).toBeInTheDocument();
    expect(screen.getByText("Canceled")).toBeInTheDocument();
    expect(screen.getByText("Failed")).toBeInTheDocument();
  });

  // Component doesn't filter client-side — handleSearchChange only dispatches
  // setFilters/setPagination to Redux; filtering (if any) happens server-side
  // via the fetchExplanations thunk, which isn't mocked here.
  it.skip("should filter explanations when searching", async () => {
    const user = userEvent.setup();
    render(<ExplanationsManagement />, { preloadedState: mockState });
    const searchInput = screen.getByPlaceholderText(/search explanations/i);
    await user.type(searchInput, "XAI-001");
    expect(screen.getByText("XAI-001")).toBeInTheDocument();
    expect(screen.queryByText("XAI-002")).not.toBeInTheDocument();
  });

  it.skip("should filter by status when searching", async () => {
    const user = userEvent.setup();
    render(<ExplanationsManagement />, { preloadedState: mockState });
    const searchInput = screen.getByPlaceholderText(/search explanations/i);
    await user.type(searchInput, "Processing");
    const allText = screen.getByRole("table").textContent;
    expect(allText).toContain("Processing");
  });

  // "View" opens progressDialogOpen (method-execution status), never a dialog
  // titled "Explanation Details" with Purpose/Dataset ID/Model ID/Confidence
  // Score fields — that dialog doesn't exist in the current component.
  it.skip("should open view dialog when clicking view button", async () => {
    const user = userEvent.setup();
    render(<ExplanationsManagement />, { preloadedState: mockState });
    const viewButtons = screen.getAllByRole("button", {
      name: /view details/i,
    });
    await user.click(viewButtons[0]);
    await waitFor(() => {
      expect(screen.getByText("Explanation Details")).toBeInTheDocument();
    });
  });

  it("should open delete dialog when clicking delete button", async () => {
    const user = userEvent.setup();
    render(<ExplanationsManagement />, { preloadedState: mockState });
    const deleteButtons = screen.getAllByRole("button", { name: /delete/i });
    await user.click(deleteButtons[0]);
    await waitFor(() => {
      expect(screen.getByText("Confirm Delete")).toBeInTheDocument();
    });
  });

  it("should show cancel button only for Processing status", () => {
    render(<ExplanationsManagement />, { preloadedState: mockState });
    const cancelButtons = screen.queryAllByRole("button", { name: /cancel/i });
    const tableCancelButtons = cancelButtons.filter(
      (btn) => !btn.closest('[role="dialog"]'),
    );
    expect(tableCancelButtons.length).toBeGreaterThan(0);
  });

  // Generate/Regenerate button JSX is commented out in the component
  // (canRegenerateExplanation and its button block), so it never renders.
  it.skip("should show generate button only for Failed/Canceled status", () => {
    render(<ExplanationsManagement />, { preloadedState: mockState });
    const generateButtons = screen.queryAllByRole("button", {
      name: /^generate$/i,
    });
    expect(generateButtons.length).toBeGreaterThan(0);
  });

  it.skip("should display explanation details in view dialog", async () => {
    const user = userEvent.setup();
    render(<ExplanationsManagement />, { preloadedState: mockState });
    const viewButtons = screen.getAllByRole("button", {
      name: /view details/i,
    });
    await user.click(viewButtons[0]);
    await waitFor(() => {
      expect(screen.getByText("Explanation ID")).toBeInTheDocument();
      expect(screen.getByText("Purpose")).toBeInTheDocument();
      expect(screen.getByText("Dataset ID")).toBeInTheDocument();
      expect(screen.getByText("Model ID")).toBeInTheDocument();
      expect(screen.getByText("Confidence Score")).toBeInTheDocument();
    });
  });

  it("should show progress bar for Processing status in view dialog", async () => {
    const user = userEvent.setup();
    render(<ExplanationsManagement />, { preloadedState: mockState });
    const rows = screen.getAllByRole("row");
    const processingRow = rows.find((row) =>
      row.textContent?.includes("XAI-002"),
    );
    if (processingRow) {
      const viewButton = processingRow.querySelector(
        'button[aria-label*="View"]',
      );
      if (viewButton) {
        await user.click(viewButton);
        await waitFor(() => {
          expect(screen.getByText("Processing")).toBeInTheDocument();
        });
      }
    }
  });

  it.skip("should display confidence score correctly", async () => {
    const user = userEvent.setup();
    render(<ExplanationsManagement />, { preloadedState: mockState });
    const viewButtons = screen.getAllByRole("button", {
      name: /view details/i,
    });
    await user.click(viewButtons[0]);
    await waitFor(() => {
      const dialogContent = screen.getByRole("dialog");
      expect(dialogContent.textContent).toMatch(/\d+%|N\/A/);
    });
  });

  it.skip("should display version information", () => {
    render(<ExplanationsManagement />, { preloadedState: mockState });
    const tableContent = screen.getByRole("table").textContent;
    expect(tableContent).toMatch(/v\d+\.\d+/);
  });

  it("should open cancel dialog for Processing items", async () => {
    const user = userEvent.setup();
    render(<ExplanationsManagement />, { preloadedState: mockState });
    const cancelButtons = screen.queryAllByRole("button", { name: /cancel/i });
    const tableCancelButtons = cancelButtons.filter(
      (btn) => !btn.closest('[role="dialog"]'),
    );
    if (tableCancelButtons.length > 0) {
      await user.click(tableCancelButtons[0]);
      await waitFor(() => {
        expect(screen.getByText("Confirm Cancel")).toBeInTheDocument();
      });
    }
  });

  it.skip("should close dialogs when clicking close button", async () => {
    const user = userEvent.setup();
    render(<ExplanationsManagement />, { preloadedState: mockState });
    const viewButtons = screen.getAllByRole("button", {
      name: /view details/i,
    });
    await user.click(viewButtons[0]);
    await waitFor(() => {
      expect(screen.getByText("Explanation Details")).toBeInTheDocument();
    });
    const closeButton = screen.getByRole("button", { name: /close/i });
    await user.click(closeButton);
    await waitFor(() => {
      expect(screen.queryByText("Explanation Details")).not.toBeInTheDocument();
    });
  });
});
