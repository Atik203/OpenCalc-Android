import type { BackupData } from "./lib/backup";
import type { Settings } from "./lib/settings";

export type { BackupData, Settings };

export interface CalculatorColor {
  id: string;
  label?: string;
  short?: string;
  caption?: string;
  body?: string;
  accent?: string;
  [key: string]: any;
}

export interface CalculatorModelSpec {
  id: string;
  name: string;
  subtitle?: string;
  colors?: CalculatorColor[];
  [key: string]: any;
}

export interface HistoryEntry {
  label?: string;
  replay?: string;
  text?: string;
  mode?: number;
  angle?: string;
  base?: number | null;
  value?: any;
  [key: string]: any;
}

export interface CalculatorState {
  model: string;
  theme: string;
  history?: HistoryEntry[];
  settings?: Record<string, any>;
  ans?: any;
  mode?: number;
  base?: number;
  books?: any;
  vars?: any;
  userFuncs?: any;
  [key: string]: any;
}

export interface PendingRestore {
  backup: BackupData;
  fileName: string;
}

export interface UpdateLatest {
  tag: string;
  version: string;
  notes: string;
  body: string;
  apkUrl: string;
  apkName: string;
  apkSize: string;
  publishedAt: string;
  sha256: string;
  releaseUrl: string;
}

export type UpdateStatus =
  | "idle"
  | "checking"
  | "uptodate"
  | "available"
  | "error"
  | "downloading"
  | "installer";

export interface UpdateState {
  status: UpdateStatus;
  latest: UpdateLatest | null;
  message: string;
  progress: number;
  needPermission: boolean;
  verified: boolean;
  // v2.2.0 signing-mismatch / package-conflict migration flow
  signingMismatch: boolean;
  mismatchInstalledSha256: string;
  mismatchApkSha256: string;
  apkDownloaded: boolean;
  savingApk: boolean;
  savedApkName: string;
  savedApkLocation: string;
  saveError: string;
}

export interface AppInfo {
  versionName: string;
  versionCode: number;
  debuggable?: boolean;
  signerSha256?: string;
}

export interface GearPressState {
  pointerId: number;
  startX: number;
  startY: number;
  timer: number;
}
