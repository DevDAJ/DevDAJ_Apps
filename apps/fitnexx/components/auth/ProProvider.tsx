import { type ReactNode, useEffect } from "react";
import { AppState } from "react-native";

import { configurePayments, listenForProStatus, refreshProStatus } from "../../lib/payments";
import { useAppStore } from "../../lib/store";
import { useAuth } from "./AuthProvider";

/**
 * Dev builds unlock Pro screens by default so they can be tested without a purchase; set
 * EXPO_PUBLIC_FITNEXX_DEV_PRO=0 to test the free tier. Release builds ignore this, and the API
 * still checks the real entitlement, so Pro server calls need a real Pro account.
 */
const DEV_PRO = __DEV__ && process.env.EXPO_PUBLIC_FITNEXX_DEV_PRO !== "0";

export function ProProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const setIsPro = useAppStore((state) => state.setIsPro);

  useEffect(() => {
    if (DEV_PRO) {
      void setIsPro(true);
      return;
    }
    if (!user) {
      void setIsPro(false);
      return;
    }
    let active = true;
    let stopListening: (() => void) | undefined;
    void configurePayments(user.id)
      .then((pro) => {
        if (!active) return;
        void setIsPro(pro);
        stopListening = listenForProStatus((next) => void setIsPro(next));
      })
      .catch(() => setIsPro(false));
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void refreshProStatus()
          .then(setIsPro)
          .catch(() => undefined);
      }
    });
    return () => {
      active = false;
      stopListening?.();
      appState.remove();
    };
  }, [setIsPro, user]);

  return children;
}
