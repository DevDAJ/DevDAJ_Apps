import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";

export type Capture = {
  packageName: string;
  title: string;
  text: string;
  postedAt: number;
  key: string;
};

type NotificationCaptureModule = {
  isAccessGranted(): boolean;
  openAccessSettings(): void;
  getAllowlist(): string[];
  setAllowlist(packages: string[]): void;
  drainCaptured(): Capture[];
};

const native = requireOptionalNativeModule<NotificationCaptureModule>("NotificationCapture");

export const isSupported = Platform.OS === "android" && native != null;

export function isAccessGranted(): boolean {
  return native?.isAccessGranted() ?? false;
}

export function openAccessSettings(): void {
  native?.openAccessSettings();
}

export function getAllowlist(): string[] {
  return native?.getAllowlist() ?? [];
}

export function setAllowlist(packages: string[]): void {
  native?.setAllowlist(packages);
}

export function drainCaptured(): Capture[] {
  return native?.drainCaptured() ?? [];
}
