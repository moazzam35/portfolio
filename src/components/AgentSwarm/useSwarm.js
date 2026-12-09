import { useContext } from "react";
import { SwarmContext } from "./SwarmContext";

export function useSwarm() {
  const ctx = useContext(SwarmContext);
  if (!ctx) {
    throw new Error("useSwarm must be used within a SwarmProvider");
  }
  return ctx;
}

/**
 * Same context, but tolerates missing provider — pages like /reviews render
 * SwarmBlock wrappers without the home-page swarm around them.
 */
export function useSwarmOptional() {
  return useContext(SwarmContext) || null;
}
