import { render } from "@testing-library/react";
import { ThemeProvider, createTheme } from "@mui/material";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter } from "react-router-dom";
import { ReactNode } from "react";

// 🔁 adjust these imports to your actual store structure
import { rootReducer } from "../redux/store";
import type { RootState } from "../redux/store";

/* ------------------ THEME ------------------ */
const theme = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: "#3b82f6",
    },
    secondary: {
      main: "#10b981",
    },
  },
});

/* ------------------ STORE FACTORY ------------------ */
function createTestStore(preloadedState?: Partial<RootState>) {
  return configureStore({
    reducer: rootReducer,
    preloadedState,
  });
}

/* ------------------ RENDER WITH PROVIDERS ------------------ */
interface RenderOptions {
  preloadedState?: Partial<RootState>;
  store?: ReturnType<typeof createTestStore>;
  route?: string;
}

export function renderWithProviders(
  ui: ReactNode,
  {
    preloadedState,
    store = createTestStore(preloadedState),
    route = "/",
    ...renderOptions
  }: RenderOptions = {},
) {
  window.history.pushState({}, "Test page", route);

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <Provider store={store}>
        <ThemeProvider theme={theme}>
          <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>
        </ThemeProvider>
      </Provider>
    );
  }

  return {
    store,
    ...render(ui, { wrapper: Wrapper, ...renderOptions }),
  };
}

/* ------------------ RE-EXPORTS ------------------ */
export * from "@testing-library/react";
export { renderWithProviders as render };
