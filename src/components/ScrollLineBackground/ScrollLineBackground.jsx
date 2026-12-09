// components/ScrollLineBackground/ScrollLineBackground.jsx
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
} from "framer-motion";

const Motion = motion;

const STROKE = 12;
// Colours are the site's own earth-tone palette (see --ds-* in index.css):
// light copper, rust, amber, back to copper. Nothing here should read as blue.
const TRACK_COLOR = "rgba(224,160,108,0.075)";
const GRADIENT = ["#e0a06c", "#b9562a", "#d9894f", "#e0a06c"];
const STEPS_PER_SECTION = 160;
const PLANE_SCALE = 2;
// Viewport line (as a fraction of the viewport height) the drawn tip follows.
const TRACK_LINE = 0.6;

const smoothstep = (t) => t * t * (3 - 2 * t);

/*
 * Every section has its own character:
 *
 * via   — interior waypoints { u, x }. u: 0 = top of section, 1 = bottom.
 *         x is a fraction of the horizontal amplitude (-1 = far left, 1 = far right).
 *         The number of direction changes defines how many curves the section has.
 * end   — x at the bottom of the section. The next section starts exactly here,
 *         so the path is continuous at every boundary.
 * flat  — no curves at all: the line runs straight through the section.
 * loops — optional loops { at, scale, dir }. `at` is a u position, `dir` is the
 *         side the loop bulges toward, `scale` sizes it.
 *
 * All waypoints across the whole page are joined with a monotone cubic
 * (no overshoot, no kinks), so the line is C1-smooth everywhere.
 *
 * The first entry belongs to the hero, which has no line at all — the path only
 * begins where `startAt` (default `#about`, the second section) begins. It is
 * kept in place so the styles below stay aligned with their section numbers.
 */
const SECTION_STYLES = [
  // Hero: no line (unused — the path starts at the second section)
  {
    end: 0.45,
    via: [{ u: 0.45, x: -0.7 }],
    loops: [],
  },
  // About: 2 organic curves
  {
    end: -0.3,
    via: [
      { u: 0.3, x: 0.75 },
      { u: 0.7, x: -0.6 },
    ],
    loops: [],
  },
  // Projects: wide flowing S-curve
  {
    end: 0.5,
    via: [
      { u: 0.3, x: -0.8 },
      { u: 0.7, x: 0.8 },
    ],
    loops: [],
  },
  // Technologies: 0 curves, calm straight run
  { flat: true, loops: [] },
  // Skills: 1 gentle curve
  { end: -0.5, via: [{ u: 0.5, x: 0.8 }], loops: [] },
  // Reviews: 2 loose curves + one soft loop
  {
    end: 0.2,
    via: [
      { u: 0.3, x: -0.8 },
      { u: 0.7, x: 0.6 },
    ],
    loops: [{ at: 0.5, scale: 0.8, dir: 1 }],
  },
  // Contact: 1 graceful final sweep that settles in the centre
  {
    end: 0,
    via: [{ u: 0.5, x: -0.6 }],
    loops: [],
  },
];

function buildPoints(width, height, startY) {
  // Everything below the hero shares the space left after `startY`.
  const styles = SECTION_STYLES.slice(1);
  const S = (height - startY) / styles.length;
  const baseAmp = Math.min(width * 0.34, 400);
  const baseR = Math.min(S * 0.2, width * 0.1);
  const edge = STROKE + 12;

  // ---- 1. Global waypoints (absolute y) ----
  const ys = [startY];
  const xs = [0];
  let prevEnd = 0;

  for (let i = 0; i < styles.length; i++) {
    const style = styles[i];
    const top = startY + i * S;

    if (style.flat) {
      ys.push(top + S * 0.3, top + S * 0.7, top + S);
      xs.push(prevEnd, prevEnd, prevEnd);
      continue;
    }

    for (const w of style.via) {
      ys.push(top + w.u * S);
      xs.push(w.x);
    }
    ys.push(top + S);
    xs.push(style.end);
    prevEnd = style.end;
  }

  // ---- 2. Monotone cubic tangents (smooth, no overshoot) ----
  const n = ys.length;
  const slopes = [];
  for (let k = 0; k < n - 1; k++) {
    slopes.push((xs[k + 1] - xs[k]) / (ys[k + 1] - ys[k]));
  }
  const tangents = new Array(n).fill(0);
  for (let k = 1; k < n - 1; k++) {
    const a = slopes[k - 1];
    const b = slopes[k];
    tangents[k] = a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  }

  const sampleX = (y, seg) => {
    const h = ys[seg + 1] - ys[seg];
    const t = (y - ys[seg]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    return (
      h00 * xs[seg] +
      h10 * h * tangents[seg] +
      h01 * xs[seg + 1] +
      h11 * h * tangents[seg + 1]
    );
  };

  // ---- 3. Loops per section ----
  const sectionLoops = styles.map((style) => {
    return style.loops.map((loop) => {
      const r = baseR * loop.scale;
      const maxLoopHeight = S * Math.min(loop.at, 1 - loop.at) * 2;
      const loopHeight = Math.min(S * 0.56, r * 5, maxLoopHeight);
      return {
        r,
        dir: loop.dir,
        loopHeight,
        loopStart: loop.at * S - loopHeight / 2,
      };
    });
  });

  // ---- 4. Sample the path ----
  const points = [];
  const minX = edge;
  const maxX = width - edge;
  let seg = 0;

  for (let i = 0; i < styles.length; i++) {
    const loops = sectionLoops[i];
    const top = startY + i * S;

    for (let k = i === 0 ? 0 : 1; k <= STEPS_PER_SECTION; k++) {
      const localY = (S * k) / STEPS_PER_SECTION;
      const absY = top + localY;

      while (seg < n - 2 && absY > ys[seg + 1]) seg++;
      const baseX = width / 2 + baseAmp * sampleX(absY, seg);

      let offsetX = 0;
      let offsetY = 0;

      for (const loop of loops) {
        const t = (localY - loop.loopStart) / loop.loopHeight;
        if (t > 0 && t < 1) {
          const phi = 2 * Math.PI * smoothstep(t);
          offsetX += loop.dir * loop.r * (1 - Math.cos(phi));
          offsetY += loop.r * Math.sin(phi);
        }
      }

      points.push({
        x: Math.min(Math.max(baseX + offsetX, minX), maxX),
        y: absY + offsetY,
      });
    }
  }

  return points;
}

function toSmoothPath(points) {
  if (points.length < 2) return "";

  const f = (n) => n.toFixed(1);
  let d = `M ${f(points[0].x)} ${f(points[0].y)}`;

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;

    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${f(c1x)} ${f(c1y)}, ${f(c2x)} ${f(c2y)}, ${f(p2.x)} ${f(p2.y)}`;
  }

  return d;
}

export default function ScrollLines({
  children,
  startAt = "#about",
  className = "",
}) {
  const wrapRef = useRef(null);
  const pathRef = useRef(null);
  const planeRef = useRef(null);
  const lengthRef = useRef(0);
  const lastProgressRef = useRef(0);
  const flipRef = useRef(0);
  const angleRef = useRef(null);
  const uid = useId().replace(/:/g, "");
  const lineGradientId = `${uid}-line`;
  const planeTopId = `${uid}-plane-top`;
  const planeBottomId = `${uid}-plane-bottom`;
  const reduceMotion = useReducedMotion();
  const [size, setSize] = useState({ w: 0, h: 0, top: 0, vh: 0, startY: 0 });

  // Measure the wrapper and where the first drawn section begins. `startAt` is
  // the section the line should emerge from — everything above it (the hero)
  // stays clean. Re-measured on layout size changes, rAF-coalesced.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;

    let frame = 0;

    // Layout offset of `node` inside `root`, ignoring transforms (the sections
    // animate their own y, which would otherwise throw the measurement off).
    const layoutTop = (node, root) => {
      let top = 0;
      let cur = node;
      while (cur && cur !== root) {
        top += cur.offsetTop;
        cur = cur.offsetParent;
      }
      return cur === root
        ? top
        : node.getBoundingClientRect().top - root.getBoundingClientRect().top;
    };

    const measure = () => {
      frame = 0;
      const rect = el.getBoundingClientRect();
      const startEl = startAt ? el.querySelector(startAt) : null;
      const startTop = startEl ? layoutTop(startEl, el) : 0;

      const next = {
        w: Math.round(rect.width),
        h: Math.round(rect.height),
        top: Math.round(rect.top + window.scrollY),
        vh: window.innerHeight,
        startY: Math.round(Math.min(Math.max(startTop, 0), rect.height)),
      };

      setSize((prev) =>
        prev.w === next.w &&
        prev.h === next.h &&
        prev.top === next.top &&
        prev.vh === next.vh &&
        prev.startY === next.startY
          ? prev
          : next
      );
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };

    measure();

    const ro = new ResizeObserver(schedule);
    ro.observe(el);

    // Images/fonts can finish after mount and shift the sections down; a
    // viewport-only resize changes `vh` without touching the wrapper.
    window.addEventListener("load", schedule);
    window.addEventListener("resize", schedule);

    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("load", schedule);
      window.removeEventListener("resize", schedule);
      ro.disconnect();
    };
  }, [startAt]);

  const geometry = useMemo(() => {
    if (!size.w || !size.h || !size.startY) return null;
    // Never let the line start below 90% of the page — it would have nowhere
    // to go.
    const startY = Math.min(size.startY, size.h * 0.9);
    return { d: toSmoothPath(buildPoints(size.w, size.h, startY)), startY };
  }, [size]);

  const d = geometry?.d ?? "";
  const lineStartY = geometry?.startY ?? 0;

  const { scrollY } = useScroll();

  // The drawn tip tracks the viewport's 60% line. Progress stays 0 until that
  // line reaches the start of the path, so nothing is drawn over the hero, and
  // hits 1 when it reaches the bottom of the page.
  const reveal = useMotionValue(0);

  const syncReveal = useCallback(
    (y) => {
      const start = size.top + lineStartY;
      const end = size.top + size.h;
      const track = y + size.vh * TRACK_LINE;
      const span = end - start;
      const t = span > 1 ? (track - start) / span : track >= end ? 1 : 0;
      reveal.set(Math.min(Math.max(t, 0), 1));
    },
    [size, lineStartY, reveal]
  );

  useMotionValueEvent(scrollY, "change", syncReveal);

  // Layout changes move the anchors — re-derive without waiting for a scroll.
  useEffect(() => {
    syncReveal(window.scrollY);
  }, [syncReveal]);

  const progress = useSpring(reveal, {
    stiffness: 90,
    damping: 30,
    mass: 0.4,
    restDelta: 0.0005,
    restSpeed: 0.0005,
  });

  const updatePlane = (v) => {
    const path = pathRef.current;
    const plane = planeRef.current;
    const total = lengthRef.current;
    if (!path || !plane || !total) return;

    if (v < 0.002) {
      plane.setAttribute("opacity", "0");
      lastProgressRef.current = v;
      return;
    }

    const delta = v - lastProgressRef.current;
    if (Math.abs(delta) > 0.00001) {
      flipRef.current = delta > 0 ? 0 : 180;
    }
    lastProgressRef.current = v;

    const ahead = Math.min(v + 0.002, 1);
    const behind = Math.max(v - 0.002, 0);
    const p = path.getPointAtLength(total * v);
    const a = path.getPointAtLength(total * ahead);
    const b = path.getPointAtLength(total * behind);

    const target =
      (Math.atan2(a.y - b.y, a.x - b.x) * 180) / Math.PI + flipRef.current;

    if (angleRef.current === null) {
      angleRef.current = target;
    } else {
      let diff = target - angleRef.current;
      diff -= 360 * Math.round(diff / 360);
      angleRef.current += diff * 0.35;
    }

    plane.setAttribute(
      "transform",
      `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${angleRef.current.toFixed(1)})`
    );
    plane.setAttribute("opacity", "0.55");
  };

  useEffect(() => {
    if (!pathRef.current || !d) return;
    lengthRef.current = pathRef.current.getTotalLength();
    updatePlane(progress.get());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d]);

  useMotionValueEvent(progress, "change", updatePlane);

  return (
    // `isolate` gives this wrapper its own stacking context so the -z-10 line
    // paints above the wrapper's background instead of escaping behind it.
    <div
      ref={wrapRef}
      className={`relative isolate overflow-x-clip ${className}`}
      style={{
        backgroundColor: "var(--swarm-bg, #171512)",
        transition: "background-color 1100ms cubic-bezier(0.16, 1, 0.3, 1)",
      }}
    >
      {d && (
        <svg
          aria-hidden="true"
          width={size.w}
          height={size.h}
          viewBox={`0 0 ${size.w} ${size.h}`}
          fill="none"
          className="pointer-events-none absolute left-0 top-0 -z-10"
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            zIndex: 0,
            pointerEvents: "none",
          }}
        >
          <defs>
            <linearGradient
              id={lineGradientId}
              gradientUnits="userSpaceOnUse"
              x1="0"
              y1={lineStartY}
              x2="0"
              y2={size.h}
            >
              {GRADIENT.map((color, i) => (
                <stop
                  key={i}
                  offset={i / (GRADIENT.length - 1)}
                  stopColor={color}
                />
              ))}
            </linearGradient>

            <linearGradient id={planeTopId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#f5efe4" />
              <stop offset="1" stopColor="#e0a06c" />
            </linearGradient>

            <linearGradient id={planeBottomId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#b9562a" />
              <stop offset="1" stopColor="#9c4620" />
            </linearGradient>
          </defs>

          <path
            d={d}
            stroke={TRACK_COLOR}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={0.25}
          />

          <Motion.path
            ref={pathRef}
            d={d}
            stroke={`url(#${lineGradientId})`}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={0.42}
            style={{ pathLength: reduceMotion ? 1 : progress }}
          />

          {!reduceMotion && (
            <g ref={planeRef} opacity={0}>
              <g transform={`scale(${PLANE_SCALE})`}>
                <path
                  d="M22 0 L-20 -12 L-4 1 Z"
                  fill={`url(#${planeTopId})`}
                />
                <path
                  d="M22 0 L-4 1 L-12 11 Z"
                  fill={`url(#${planeBottomId})`}
                />
                <path d="M-4 1 L-12 11 L3 3 Z" fill="#7c3a1e" opacity="0.55" />
                <path
                  d="M22 0 L-4 1"
                  stroke="#f5efe4"
                  strokeOpacity="0.55"
                  strokeWidth="0.8"
                  strokeLinecap="round"
                />
              </g>
            </g>
          )}
        </svg>
      )}

      <div
        className="relative z-10"
        style={{
          position: "relative",
          zIndex: 1,
        }}
      >
        {children}
      </div>
    </div>
  );
}