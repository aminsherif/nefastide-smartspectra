export type BridgeEvent =
  | { type: "validation"; code: string | number; timestampUs: number; hint: string }
  | { type: "readiness"; verdict: string; reason?: string }
  | { type: "metrics"; frame: unknown; timestampUs: number }
  | { type: "summary"; frame: unknown; timestampUs: number }
  | { type: "signal-rate"; hz: number | null; low: boolean }
  | { type: "status"; status: string }
  | { type: "preview"; width: number; height: number; rgba: Uint8Array }
  | { type: "stopped" };

export type DesktopBridge = {
  isDesktop: true;
  listCameras: (opts?: { adultConfirmed?: boolean; cameraConsent?: boolean }) => Promise<{
    ok: boolean;
    cameras: { id: string; name: string | null }[];
    message?: string;
  }>;
  describeSdk: () => Promise<{
    ok: boolean;
    version?: string;
    decodeMetrics?: boolean;
    useFile?: boolean;
    useCamera?: boolean;
    requested?: number[];
    breathingOnly?: number[];
    dropped?: number;
    cameras?: { id: string; name: string | null }[];
    cameraMessage?: string;
    telemetryOff?: boolean;
    fileInterframeMs?: number;
    fileMaxMs?: number;
    message?: string;
  }>;
  openDoc: (url: string) => Promise<{ ok: boolean; message?: string }>;
  checkReadiness: (opts: {
    apiKey?: string;
    breathingOnly?: boolean;
    adultConfirmed?: boolean;
    cameraConsent?: boolean;
  }) => Promise<{
    ok: boolean;
    verdict: string;
    reason?: string;
    message?: string;
  }>;
  startLive: (opts: {
    apiKey?: string;
    cameraId?: string;
    breathingOnly?: boolean;
    showPreview?: boolean;
    adultConfirmed?: boolean;
    cameraConsent?: boolean;
  }) => Promise<{
    ok: boolean;
    message?: string;
  }>;
  startRecordedFile: (opts: {
    apiKey?: string;
    videoPath?: string;
    breathingOnly?: boolean;
    showPreview?: boolean;
    adultConfirmed?: boolean;
  }) => Promise<{
    ok: boolean;
    message?: string;
  }>;
  pickVideoFile: () => Promise<{ ok: boolean; path?: string; message?: string }>;
  stopLive: () => Promise<{ ok: boolean }>;
  keyStatus: () => Promise<{ ok: boolean; hasSavedKey: boolean; message?: string }>;
  saveKey: (opts: { apiKey?: string; remember?: boolean }) => Promise<{
    ok: boolean;
    hasSavedKey?: boolean;
    message?: string;
  }>;
  clearKey: () => Promise<{ ok: boolean; hasSavedKey?: boolean; message?: string }>;
  setPreview: (enabled: boolean) => Promise<{ ok: boolean; showPreview?: boolean; message?: string }>;
  onEvent: (cb: (event: BridgeEvent) => void) => () => void;
};

declare global {
  interface Window {
    nefastide?: DesktopBridge;
  }
}
