export type BridgeEvent =
  | { type: "validation"; code: string | number; timestampUs: number; hint: string }
  | { type: "metrics"; frame: { talking: boolean }; timestampUs: number }
  | { type: "status"; status: string }
  | { type: "preview"; width: number; height: number; rgba: Uint8Array }
  | { type: "stopped" };

export type CameraInfo = { id: string; name: string | null };

export type DesktopBridge = {
  isDesktop: true;
  listCameras: (opts?: { adultConfirmed?: boolean; cameraConsent?: boolean }) => Promise<{
    ok: boolean;
    cameras: CameraInfo[];
    message?: string;
  }>;
  describeSdk: () => Promise<{
    ok: boolean;
    version?: string;
    decodeMetrics?: boolean;
    useFile?: boolean;
    useCamera?: boolean;
    requested?: number[];
    cameras?: CameraInfo[];
    cameraMessage?: string;
    telemetryOff?: boolean;
    message?: string;
  }>;
  openDoc: (url: string) => Promise<{ ok: boolean; message?: string }>;
  checkReadiness: (opts: {
    apiKey?: string;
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
    showPreview?: boolean;
    adultConfirmed?: boolean;
    cameraConsent?: boolean;
  }) => Promise<{
    ok: boolean;
    message?: string;
  }>;
  stopLive: () => Promise<{ ok: boolean }>;
  keyStatus: () => Promise<{ ok: boolean; hasSavedKey: boolean; message?: string }>;
  saveKey: (opts: { apiKey?: string; remember?: boolean }) => Promise<{
    ok: boolean;
    hasSavedKey?: boolean;
    message?: string;
  }>;
  clearKey: () => Promise<{ ok: boolean; hasSavedKey?: boolean; message?: string }>;
  setPreview: (
    enabled: boolean,
  ) => Promise<{ ok: boolean; showPreview?: boolean; message?: string }>;
  onEvent: (cb: (event: BridgeEvent) => void) => () => void;
};

declare global {
  interface Window {
    browsup?: DesktopBridge;
  }
}

export {};
