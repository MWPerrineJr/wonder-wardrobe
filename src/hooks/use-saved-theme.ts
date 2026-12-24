import { useEffect } from "react";

import { applyTheme, LIGHT_DEVICE_QUERY, readThemeChoice, THEME_STORAGE_KEY } from "@/lib/theme";

/** Keeps an open page in step with the device's setting and with other tabs. */
export function useSavedTheme() {
  useEffect(() => {
    const device = window.matchMedia(LIGHT_DEVICE_QUERY);
    const onDeviceChange = () => {
      if (readThemeChoice() === "system") applyTheme("system");
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY) applyTheme(readThemeChoice());
    };
    device.addEventListener("change", onDeviceChange);
    window.addEventListener("storage", onStorage);
    return () => {
      device.removeEventListener("change", onDeviceChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
}
