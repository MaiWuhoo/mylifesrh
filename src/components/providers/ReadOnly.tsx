"use client";

import { createContext, useContext } from "react";

/** Set inside the intern portal: pages show the mentor's screens without any edit buttons. */
export interface RoState {
  on: boolean;
  /** The intern's id, so "Mine" filters work. */
  me?: string;
  /** Where links go: "" for the mentor app, "/portal" for the intern portal. */
  base: string;
}
export const RoCtx = createContext<RoState>({ on: false, base: "" });
export const useRo = () => useContext(RoCtx);
