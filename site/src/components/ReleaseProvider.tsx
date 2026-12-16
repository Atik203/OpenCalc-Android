"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import {
  INITIAL_RELEASE_STATE,
  fetchLatestRelease,
  type ReleaseState,
} from "@/lib/github";

const ReleaseContext = createContext<ReleaseState>(INITIAL_RELEASE_STATE);

export function ReleaseProvider({ children }: { children: ReactNode }) {
  const [release, setRelease] = useState<ReleaseState>(INITIAL_RELEASE_STATE);

  useEffect(() => {
    let cancelled = false;
    void fetchLatestRelease().then((next) => {
      if (!cancelled) setRelease(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return <ReleaseContext.Provider value={release}>{children}</ReleaseContext.Provider>;
}

export function useRelease(): ReleaseState {
  return useContext(ReleaseContext);
}
