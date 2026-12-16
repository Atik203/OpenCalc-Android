// Ambient calculator globals (defined by the original calculator script in the
// host HTML) and shell hooks installed on window. Every access in the shell
// stays guarded with typeof checks where required.
declare function entryNotation(text: string): string;
declare function isMathLive(): boolean;
declare function replayableHistory(): any[];
declare function writeScreen(...args: any[]): void;
declare function showValue(value: any): void;
declare function setCaret(pos: number): void;
declare function indicators(): void;
declare function renderNotation(): void;
declare function switchModel(id: string): void;
declare function setTheme(id: string): void;
declare function save(): void;

declare var CALCULATOR_MODELS: any;
declare var state: any;
declare var historyPos: number;
declare var lastValue: any;
declare var done: boolean;
declare var exInputBase: any;
declare var pendingSegments: any[];
declare var baseSettings: any;

interface Window {
  __OC_APP_VERSION__?: string;
  __OC_UPDATE_REPO__?: string;
  Capacitor?: any;
  syncWidgetTheme?: (nextTheme?: string) => void;
  playErrorSound?: any;
  syncHardwareChrome?: any;
  save?: any;
  switchModel?: any;
  applySetting?: (patch: Record<string, any>) => void;
  OpenCalcPerModel?: any;
}
