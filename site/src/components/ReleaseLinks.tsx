"use client";

import type { ReactNode } from "react";
import { useRelease } from "./ReleaseProvider";

/** Version label; initial static markup is v2.0.0 until the release fetch resolves. */
export function LatestVersion() {
  const { version } = useRelease();
  return <span data-latest-version>{version}</span>;
}

/** APK download link; href falls back to GitHub releases/latest on any error. */
export function DownloadApkLink({
  className,
  children,
  ariaLabel,
}: {
  className?: string;
  children: ReactNode;
  ariaLabel?: string;
}) {
  const { apkHref } = useRelease();
  return (
    <a className={className} href={apkHref} data-download-apk aria-label={ariaLabel}>
      {children}
    </a>
  );
}

/**
 * Size label. Until a release asset is resolved the hero shows "· 1.97 MB" and
 * the install step shows "≈ 2 MB" (same as the original page); after a
 * successful fetch both show the asset size, e.g. "· 2.03 MB".
 */
export function ApkSize({ initial }: { initial: string }) {
  const { apkSize } = useRelease();
  return <span data-apk-size>{apkSize ?? initial}</span>;
}
