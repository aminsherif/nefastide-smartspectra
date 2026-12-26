import type { ComputerLoad } from "@/camera/speed.mjs";
import { createSaver } from "@/camera/start-key.mjs";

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
    from?: string;
    message?: string;
  }>;
  cameraActive?: (on: boolean) => Promise<{ ok: boolean; message?: string }>;
  /** What Windows says about camera access: "granted", "denied", "restricted", or "unknown". */
  cameraAccess?: () => Promise<{ ok: boolean; status?: string; message?: string }>;
  /** How busy the computer is, for the saved file. */
  computerLoad?: () => Promise<ComputerLoad | null>;
  /** Tells the desktop side if a Three Cups run would be lost by closing. */
  unsavedRun?: (on: boolean) => Promise<{ ok: boolean; message?: string }>;
  /** Hears how each file the page saved ended. Returns a way to stop listening. */
  onDownload?: (heard: (done: { url: string; state: string }) => void) => () => void;
  versions: () => Promise<{ ok: boolean; app?: string; sdk?: string; message?: string }>;
  saveResult: (payload: unknown) => Promise<{ ok: boolean; path?: string; message?: string }>;
};

declare global {
  interface Window {
    kindib?: DesktopBridge;
  }
}

/** Null while another save window is open. */
export const saveOnDesktop = createSaver((payload) => window.kindib?.saveResult?.(payload));
