"use client";

import { createContext, useContext, useEffect, useState } from "react";
import {
  DEFAULT_PREVIEW,
  previewSettings,
  type PreviewSettings,
} from "@/lib/preview";

const KEY = "audiolab.preview.v1";
const Preferences = createContext<{
  settings: PreviewSettings;
  update: (settings: PreviewSettings) => void;
} | null>(null);

export function PreviewSettingsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [settings, setSettings] = useState(DEFAULT_PREVIEW);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved) setSettings(previewSettings(JSON.parse(saved)));
    } catch {
      // Invalid or unavailable browser storage leaves the defaults in place.
    }
  }, []);

  function update(value: PreviewSettings) {
    const next = previewSettings(value);
    setSettings(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Private browsing can still use the in-memory settings.
    }
  }

  return (
    <Preferences.Provider value={{ settings, update }}>
      {children}
    </Preferences.Provider>
  );
}

export function usePreviewSettings() {
  const context = useContext(Preferences);
  if (!context) throw new Error("PreviewSettingsProvider is missing");
  return context;
}
