// src/redux/slices/authSlice.ts
import { createSlice, createAsyncThunk, PayloadAction } from "@reduxjs/toolkit";
import {
  initKeycloak,
  login,
  logout,
  getUserInfo,
} from "../../config/keycloak";
import type { UserInfo } from "../../config/keycloak";
import type { RootState } from "../store";
import userApi from "../../api/userApi";

// State interface
interface AuthState {
  isAuthenticated: boolean;
  isInitialized: boolean;
  user: UserInfo | null;
  isPremium: boolean;
  premiumCheckFailed: boolean;
  loading: boolean;
  error: string | null;
  keycloakReady: boolean;
}

// Fetches premium status for the currently logged-in user. Throws on
// failure rather than swallowing it — callers decide what "unknown" means,
// but they need to actually know it happened.
async function fetchIsPremium(): Promise<boolean> {
  const authType = localStorage.getItem("auth_type");
  let token: string | null = null;
  if (authType === "password") token = localStorage.getItem("kc_access_token");
  if (!token)
    throw new Error("fetchIsPremium: no Cyclops access token available");

  const data = await userApi.checkIfUserIsPremium();
  return !!data.isPremium;
}

// Async thunk to initialize Keycloak (covers page refresh / app load)
export const initializeAuth = createAsyncThunk<
  {
    authenticated: boolean;
    user: UserInfo | null;
    isPremium: boolean;
    premiumCheckFailed: boolean;
  },
  void,
  { rejectValue: string }
>("auth/initialize", async (_, { rejectWithValue }) => {
  try {
    const authenticated = await initKeycloak();

    if (authenticated) {
      let user: UserInfo | null = null;
      // Normal Keycloak auth
      user = getUserInfo();
      if (!user) return rejectWithValue("No user info");
      let isPremium = false;
      let premiumCheckFailed = false;
      try {
        isPremium = await fetchIsPremium();
      } catch (err) {
        console.error(
          "Premium status check failed during session restore:",
          err,
        );
        premiumCheckFailed = true;
      }

      return { authenticated: true, user, isPremium, premiumCheckFailed };
    }

    return {
      authenticated: false,
      user: null,
      isPremium: false,
      premiumCheckFailed: false,
    };
  } catch (error) {
    return rejectWithValue((error as Error).message);
  }
});

// Combined thunk for the login pages — sets the user AND fetches premium
// status in one dispatch, instead of two separate calls.
export const completeLogin = createAsyncThunk<
  { user: UserInfo | null; isPremium: boolean; premiumCheckFailed: boolean },
  UserInfo | null
>("auth/completeLogin", async (user) => {
  try {
    const isPremium = await fetchIsPremium();
    return { user, isPremium, premiumCheckFailed: false };
  } catch (err) {
    console.error("Premium status check failed during login:", err);
    return { user, isPremium: false, premiumCheckFailed: true };
  }
});

// Initial state
const initialState: AuthState = {
  isAuthenticated: false,
  isInitialized: false,
  user: null,
  isPremium: false,
  premiumCheckFailed: false,
  loading: true,
  error: null,
  keycloakReady: false,
};

// Slice
const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setAuthenticated: (
      state,
      action: PayloadAction<{ user: UserInfo | null }>,
    ) => {
      state.isAuthenticated = true;
      state.isInitialized = true;
      state.user = action.payload.user;
      state.keycloakReady = true;
    },
    loginUser: () => {
      login();
    },
    logoutUser: (state) => {
      logout();
      state.isAuthenticated = false;
      state.user = null;
      state.isPremium = false;
      state.premiumCheckFailed = false;
    },
    updateUser: (state, action: PayloadAction<UserInfo | null>) => {
      state.user = action.payload;
    },
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(initializeAuth.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(initializeAuth.fulfilled, (state, action) => {
        state.loading = false;
        state.isInitialized = true;
        state.isAuthenticated = action.payload.authenticated;
        state.user = action.payload.user;
        state.isPremium = action.payload.isPremium;
        state.premiumCheckFailed = action.payload.premiumCheckFailed;
        state.keycloakReady = action.payload.authenticated;
      })
      .addCase(initializeAuth.rejected, (state, action) => {
        state.loading = false;
        state.isInitialized = true;
        state.error = action.payload || "Failed to initialize authentication";
      })
      .addCase(completeLogin.fulfilled, (state, action) => {
        state.isAuthenticated = true;
        state.isInitialized = true;
        state.user = action.payload.user;
        state.isPremium = action.payload.isPremium;
        state.premiumCheckFailed = action.payload.premiumCheckFailed;
        state.keycloakReady = true;
      });
  },
});

export const {
  loginUser,
  logoutUser,
  updateUser,
  clearError,
  setAuthenticated,
} = authSlice.actions;

// Selectors
export const selectAuth = (state: RootState) => state.auth;
export const selectIsAuthenticated = (state: RootState) =>
  state.auth.isAuthenticated;
export const selectUser = (state: RootState) => state.auth.user;
export const selectIsPremium = (state: RootState) => state.auth.isPremium;
export const selectPremiumCheckFailed = (state: RootState) =>
  state.auth.premiumCheckFailed;
export const selectAuthLoading = (state: RootState) => state.auth.loading;
export const selectUserRoles = (state: RootState) =>
  state.auth.user?.roles || [];

// Helper function to check role
export const selectHasRole = (role: string) => (state: RootState) => {
  const roles = state.auth.user?.roles || [];
  return roles.includes(role);
};

export default authSlice.reducer;
