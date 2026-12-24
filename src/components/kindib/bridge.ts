type DesktopBridge = {
  isDesktop: true;
  openDoc: (url: string) => Promise<{ ok: boolean; message?: string }>;
  keyStatus: () => Promise<{ ok: boolean; hasSavedKey: boolean; hasEnvKey?: boolean; message?: string }>;
  saveKey: (opts: { apiKey?: string; remember?: boolean }) => Promise<{
    ok: boolean;
    hasSavedKey?: boolean;
    remembered?: boolean;
    message?: string;
  }>;
  clearKey: () => Promise<{ ok: boolean; hasSavedKey?: boolean; message?: string }>;
  sessionKey: (opts: { adultConfirmed?: boolean; cameraConsent?: boolean }) => Promise<{
    ok: boolean;
    apiKey?: string;
    message?: string;
  }>;
  cameraActive?: (on: boolean) => Promise<{ ok: boolean; message?: string }>;
  /** Tells the desktop side if a Three Cups run would be lost by closing. */
  unsavedRun?: (on: boolean) => Promise<{ ok: boolean; message?: string }>;
  versions: () => Promise<{ ok: boolean; app?: string; sdk?: string; message?: string }>;
  saveResult: (payload: unknown) => Promise<{ ok: boolean; path?: string; message?: string }>;
};

declare global {
  interface Window {
    kindib?: DesktopBridge;
  }
}

export {};
