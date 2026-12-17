// src/redux/store.ts
import { configureStore } from "@reduxjs/toolkit";
import authReducer from "./slices/authSlice";
import explanationsReducer from "./slices/explanationsSlice";

/* ------------------ REDUCERS ------------------ */
export const rootReducer = {
  auth: authReducer,
  explanations: explanationsReducer,
};

/* ------------------ STORE ------------------ */
export const store = configureStore({
  reducer: rootReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: false, // Keycloak objects aren't serializable
    }),
});

/* ------------------ TYPES ------------------ */
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export default store;
