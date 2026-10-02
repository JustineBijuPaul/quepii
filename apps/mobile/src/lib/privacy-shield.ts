/**
 * Module 57 — Privacy shield state (complements app lock).
 * Prevents app-switcher / background exposure of chat content.
 */

export type ShieldState = "NORMAL" | "SHIELD_ACTIVE" | "LOCKED" | "TRANSITIONING";

let state: ShieldState = "NORMAL";
const listeners = new Set<(s: ShieldState) => void>();

export function getShieldState(): ShieldState {
  return state;
}

export function setShieldState(next: ShieldState) {
  state = next;
  for (const l of listeners) l(state);
}

export function onShieldState(listener: (s: ShieldState) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function activateShield() {
  if (state === "LOCKED") return;
  setShieldState("SHIELD_ACTIVE");
}

export function deactivateShield() {
  if (state === "LOCKED") return;
  setShieldState("NORMAL");
}
