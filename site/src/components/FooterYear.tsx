"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const getClientYear = () => new Date().getFullYear();

/** Renders the build-time year on the server, then the visitor's current year. */
export function FooterYear({ initialYear }: { initialYear: number }) {
  const year = useSyncExternalStore(
    subscribe,
    getClientYear,
    () => initialYear,
  );
  return <span id="year">{year}</span>;
}
