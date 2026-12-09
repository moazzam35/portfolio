/**
 * spring.js — Single shared requestAnimationFrame spring physics controller
 * for the live multiplayer design-team cursors.
 *
 * Implements:
 * 1. 12 distinct designer cursors with arrow pointers and lower-right name pills:
 *    Ava, Kai, Mia, Leo, Zoe, Noa, Ian, Eli, Uma, Rex, Sky, Jax.
 * 2. Curved, organic flight paths with natural overshoot and settle (never straight robotic lines).
 * 3. Stage 1 & 2: Cursors gather tightly around the logo, place it, then spread out across the canvas.
 * 4. Final / Idle Stage: Cursors drift and flock gracefully toward the user's mouse with tiered orbital radii,
 *    subtle multi-frequency breathing, and hover repulsion.
 * 5. Viewport chasing: Rapid scrolling calls cursors toward the visible viewport.
 * 6. High-speed stability: springTo runs in Math.round(speed) sub-steps for stable integration at 3x.
 */

import { CURSOR_STATES } from "./constants";
import { getGlobalSpeedMultiplier } from "./tween";

const MAX_VELOCITY = 4200; // px/s guard against tab-switch spikes

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Aim a cursor at a root-relative point.
 * Records origin and initial distance so the spring loop can integrate
 * an organic curved bezier-like arc with overshoot and settle.
 */
export function aimCursor(cursor, x, y, opts = {}) {
  if (!cursor || !Number.isFinite(x) || !Number.isFinite(y)) return;
  const p = cursor.personality || {};
  const standoff = opts.standoff === undefined ? p.standoff || 0 : opts.standoff;
  const dir = x >= cursor.x ? 1 : -1;

  cursor.startX = cursor.x;
  cursor.startY = cursor.y;
  cursor.target = {
    x: x + dir * standoff * 0.3,
    y: y + standoff,
  };
  cursor.initialDistance = Math.hypot(cursor.target.x - cursor.x, cursor.target.y - cursor.y);
  cursor.activeK = opts.stiffness || 0;
  cursor.activeDamping = opts.damping || 0;
  cursor.isWriting = !!opts.isWriting;
}

export function clearCursorTarget(cursor) {
  if (!cursor) return;
  cursor.target = null;
  cursor.activeK = 0;
  cursor.activeDamping = 0;
  cursor.isWriting = false;
  cursor.initialDistance = 0;
}

/**
 * Resolve once the cursor is close to its aim point, the deadline passes, or the
 * run is invalidated (Replay / watchdog / section deactivation).
 */
export function waitForCursor(
  cursor,
  { maxMs = 620, threshold = 9, runId, getRunId } = {}
) {
  return new Promise((resolve) => {
    const started = performance.now();
    const tick = (now) => {
      if (getRunId && runId !== undefined && getRunId() !== runId) {
        resolve(false);
        return;
      }
      if (!cursor || !cursor.target) {
        resolve(true);
        return;
      }
      const dist = Math.hypot(cursor.target.x - cursor.x, cursor.target.y - cursor.y);
      if (dist <= threshold || now - started >= maxMs) {
        resolve(true);
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

function springTo(cursor, targetX, targetY, dt, stiffness, damping) {
  const speed = getGlobalSpeedMultiplier ? getGlobalSpeedMultiplier() : 1;
  const subSteps = Math.max(1, Math.round(speed));
  const subDt = dt / subSteps;

  for (let s = 0; s < subSteps; s++) {
    const ax = (targetX - cursor.x) * stiffness - cursor.vx * damping;
    const ay = (targetY - cursor.y) * stiffness - cursor.vy * damping;

    cursor.vx += ax * subDt;
    cursor.vy += ay * subDt;

    const vMag = Math.hypot(cursor.vx, cursor.vy);
    if (vMag > MAX_VELOCITY) {
      const scale = MAX_VELOCITY / vMag;
      cursor.vx *= scale;
      cursor.vy *= scale;
    }

    cursor.x += cursor.vx * subDt;
    cursor.y += cursor.vy * subDt;
  }
}

export function createSpringController({
  rootRef,
  cursorsRef,
  getActiveCount,
  getSwarmMode,
  onFrame,
  getRunId,
  runId,
}) {
  let rafId = null;
  let lastTime = performance.now();

  let hasPointerMoved = false;
  let clientPointerX = 0;
  let clientPointerY = 0;
  let prevPointerX = 0;
  let prevPointerY = 0;
  let pointerSpeed = 0;
  let destroyed = false;

  let lastScrollY = typeof window !== "undefined" ? window.scrollY : 0;
  let scrollSpeed = 0;

  const onPointerMove = (e) => {
    hasPointerMoved = true;
    clientPointerX = e.clientX;
    clientPointerY = e.clientY;
  };

  const onScroll = () => {
    if (typeof window === "undefined") return;
    const sy = window.scrollY;
    const delta = Math.abs(sy - lastScrollY);
    lastScrollY = sy;
    scrollSpeed = Math.min(2400, scrollSpeed + delta * 25);
  };

  if (typeof window !== "undefined") {
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  const loop = (now) => {
    if (destroyed) return;
    if (getRunId && runId !== undefined && getRunId() !== runId) {
      return; // Run invalidated — next controller owns the loop
    }

    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.033);

    // Decay scroll speed
    scrollSpeed *= 0.92;

    const rootEl = rootRef?.current;
    if (rootEl && cursorsRef?.current) {
      const rootRect = rootEl.getBoundingClientRect();
      const t = now * 0.001;

      // Pointer coordinates relative to root container
      let pointerX = 0;
      let pointerY = 0;

      if (hasPointerMoved) {
        pointerX = clientPointerX - rootRect.left;
        pointerY = clientPointerY - rootRect.top;

        const pDx = pointerX - prevPointerX;
        const pDy = pointerY - prevPointerY;
        const instantSpeed = Math.hypot(pDx, pDy) / Math.max(dt, 0.004);
        pointerSpeed += (instantSpeed - pointerSpeed) * Math.min(1, dt * 10);
        prevPointerX = pointerX;
        prevPointerY = pointerY;
      } else {
        pointerX = window.innerWidth / 2 - rootRect.left + Math.sin(t * 0.7) * 90;
        pointerY = window.innerHeight / 2 - rootRect.top + Math.sin(t * 1.1) * 45;
        prevPointerX = pointerX;
        prevPointerY = pointerY;
        pointerSpeed = 0;
      }

      const hoverRepel = clamp((pointerSpeed - 110) / 450, 0, 1);

      const cursors = cursorsRef.current;
      const totalCount = getActiveCount ? getActiveCount() : cursors.length;
      const swarmMode = getSwarmMode ? getSwarmMode() : "idle";

      // Viewport center relative to root
      const vpCenterX = window.innerWidth / 2 - rootRect.left;
      const vpCenterY = window.innerHeight / 2 - rootRect.top;

      // Locate logo element for the "gather at logo" initial stage
      let logoCenterX = vpCenterX;
      let logoCenterY = 70 - rootRect.top;
      const logoEl = document.querySelector("#navbar-logo") || document.querySelector(".hd-logo");
      if (logoEl && logoEl.isConnected) {
        const lRect = logoEl.getBoundingClientRect();
        logoCenterX = lRect.left + lRect.width / 2 - rootRect.left;
        logoCenterY = lRect.top + lRect.height / 2 - rootRect.top;
      }

      for (let i = 0; i < totalCount; i++) {
        const cursor = cursors[i];
        if (!cursor) continue;

        const state = cursor.state || CURSOR_STATES.IDLE;
        const personality = cursor.personality || {};
        const pPhase = personality.phase || 0;
        const k = cursor.activeK || cursor.k || 120;
        const damping = cursor.activeDamping || cursor.damping || 15;

        let rotDeg = 0;

        // Initialize position if not set
        if (!cursor.x && !cursor.y) {
          cursor.x = logoCenterX + Math.cos(pPhase) * 40;
          cursor.y = logoCenterY + Math.sin(pPhase) * 20;
          cursor.alpha = 0;
        }

        // ════════════════════════════════════════════════════════════════════
        // STAGE 1 & 2: CURSORS GATHER AT LOGO AT START (Alt+Shift+S Replay)
        // ════════════════════════════════════════════════════════════════════
        if (swarmMode === "logo-gather") {
          cursor.labelVisible = true;
          cursor.alpha += (1 - cursor.alpha) * Math.min(1, dt * 8);

          const orbitR = 26 + (i % 4) * 8;
          const orbitAng = t * 1.8 + (personality.flockPhase || i * 0.52);
          const aimX = logoCenterX + Math.cos(orbitAng) * orbitR;
          const aimY = logoCenterY + Math.sin(orbitAng) * (orbitR * 0.7);

          springTo(cursor, aimX, aimY, dt, 130, 14);
          rotDeg = Math.sin(t * 3 + pPhase) * 6;
        }

        // ════════════════════════════════════════════════════════════════════
        // TASK-DRIVEN STATES: MOVING, SELECTING, CREATING
        // Cursors take smooth eased curved paths with slight overshoot & settle
        // ════════════════════════════════════════════════════════════════════
        else if (
          state === CURSOR_STATES.MOVING ||
          state === CURSOR_STATES.SELECTING ||
          state === CURSOR_STATES.CREATING
        ) {
          cursor.labelVisible = true;
          cursor.alpha += (1 - cursor.alpha) * Math.min(1, dt * 10);

          if (cursor.target) {
            if (cursor.isWriting) {
              // Exact tracking for text writing with subtle handwriting micro-jitter
              const jitterX = Math.sin(t * 36) * 0.35;
              const jitterY = Math.cos(t * 30) * 0.25;
              cursor.x = cursor.target.x + jitterX;
              cursor.y = cursor.target.y + jitterY;
              cursor.vx = 0;
              cursor.vy = 0;
            } else {
              // Organic curved trajectory calculation
              let targetX = cursor.target.x;
              let targetY = cursor.target.y;

              const totalDist = cursor.initialDistance || 0;
              if (totalDist > 40) {
                const currentDist = Math.hypot(cursor.target.x - cursor.x, cursor.target.y - cursor.y);
                const progress = clamp(1 - currentDist / totalDist, 0, 1);

                // Perpendicular displacement arc (curving gracefully in flight)
                const dx = cursor.target.x - (cursor.startX || cursor.x);
                const dy = cursor.target.y - (cursor.startY || cursor.y);
                const len = Math.hypot(dx, dy) || 1;
                const normX = -dy / len;
                const normY = dx / len;

                // Arc amplitude peaks mid-flight (sin(progress * pi)), vanishes at target
                const arcAmp = Math.sin(progress * Math.PI) * (personality.curvature || 16);
                targetX += normX * arcAmp;
                targetY += normY * arcAmp;
              }

              springTo(cursor, targetX, targetY, dt, k, damping);
            }
          } else {
            cursor.vx = 0;
            cursor.vy = 0;
          }

          // Dynamic flight tilt based on velocity direction
          const curSpeed = Math.hypot(cursor.vx, cursor.vy);
          if (curSpeed > 25) {
            const moveAngle = (Math.atan2(cursor.vy, cursor.vx) * 180) / Math.PI;
            let flightTilt = moveAngle - 45;
            while (flightTilt > 180) flightTilt -= 360;
            while (flightTilt < -180) flightTilt += 360;
            flightTilt = clamp(flightTilt, -38, 38);
            rotDeg = flightTilt * clamp(curSpeed / 300, 0, 1);
          }
        }

        // ════════════════════════════════════════════════════════════════════
        // HOLDING COMPONENT OR RETURNING
        // ════════════════════════════════════════════════════════════════════
        else if (state === CURSOR_STATES.HOLDING) {
          cursor.labelVisible = true;
          cursor.alpha += (1 - cursor.alpha) * Math.min(1, dt * 10);

          const holdX = pointerX + Math.sin(t * 0.9 + pPhase) * 60;
          const holdY = pointerY + Math.cos(t * 0.8 + pPhase) * 35;
          springTo(cursor, holdX, holdY, dt, 80, 15);
          rotDeg = Math.sin(t * 1.5 + pPhase) * 5;
        }

        // ════════════════════════════════════════════════════════════════════
        // FINISHED / IDLE STAGE: CURSORS DRIFT & FLOCK TOWARD USER'S MOUSE
        // Scrolling makes cursors chase the viewport
        // ════════════════════════════════════════════════════════════════════
        else {
          cursor.labelVisible = true;
          cursor.alpha += (1 - cursor.alpha) * Math.min(1, dt * 6);

          // If scrolling fast, cursors chase the viewport center to anticipate work
          if (scrollSpeed > 280) {
            const chaseOffsetX = Math.sin(t * 1.6 + pPhase) * 140;
            const chaseOffsetY = Math.cos(t * 1.4 + pPhase) * 90;
            springTo(cursor, vpCenterX + chaseOffsetX, vpCenterY + chaseOffsetY, dt, 110, 16);
            rotDeg = Math.sin(t * 2 + pPhase) * 8;
          } else {
            // Natural orbital flocking around mouse pointer
            const flockR = (personality.flockRadius || 34) * (1 + hoverRepel * 1.7);
            const flockSpd = personality.flockSpeed || 1.0;
            const flockAngle = t * flockSpd + (personality.flockPhase || i * 0.52);

            // Multi-frequency breathing wobble
            const wobbleX = Math.sin(t * 2.4 + pPhase) * 3.5;
            const wobbleY = Math.cos(t * 1.9 + pPhase) * 2.8;

            const targetFlockX = pointerX + Math.cos(flockAngle) * flockR + wobbleX;
            const targetFlockY = pointerY + Math.sin(flockAngle) * (flockR * 0.72) + wobbleY;

            springTo(cursor, targetFlockX, targetFlockY, dt, 90, 15);
            rotDeg = Math.sin(t * 1.8 + pPhase) * 4;
          }
        }

        // ════════════════════════════════════════════════════════════════════
        // DOM TRANSFORM AND OPACITY WRITES (DIRECT GPU ACCELERATION)
        // ════════════════════════════════════════════════════════════════════
        if (cursor.dom) {
          const breathingScale =
            state === CURSOR_STATES.IDLE ? 1 + Math.sin(t * 2.5 + i) * 0.03 : 1;
          cursor.dom.style.transform = `translate3d(${cursor.x.toFixed(1)}px, ${cursor.y.toFixed(1)}px, 0) scale(${breathingScale.toFixed(3)}) rotate(${rotDeg.toFixed(1)}deg)`;
          cursor.dom.style.opacity = cursor.alpha.toFixed(3);
        }

        if (cursor.labelDom) {
          if (cursor.labelVisible && !cursor._labelActive) {
            cursor.labelDom.className = "swarm-cursor-label swarm-cursor-label--busy";
            cursor._labelActive = true;
          } else if (!cursor.labelVisible && cursor._labelActive) {
            cursor.labelDom.className = "swarm-cursor-label swarm-cursor-label--idle";
            cursor._labelActive = false;
          }
        }
      }

      if (onFrame) onFrame();
    }

    rafId = requestAnimationFrame(loop);
  };

  rafId = requestAnimationFrame(loop);

  return {
    destroy: () => {
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (typeof window !== "undefined") {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerdown", onPointerMove);
        window.removeEventListener("scroll", onScroll);
      }
    },
  };
}
