import {
  useRef,
  useEffect,
  useState,
  useCallback,
  useLayoutEffect,
  memo,
} from "react";
import gsap from "gsap";
import { fetchProjects } from "../../lib/projects-api";
import { isBackendConfigured } from "../../lib/api";
import {
  SwarmSection,
  SwarmBlock,
  SwarmText,
  useSwarmOptional,
} from "../AgentSwarm";
import "./project.css";

/* ════════════════════════════════════════════════════════════════
   ANIMATION CONSTANTS
   ════════════════════════════════════════════════════════════════ */
const TAG_DELAY_MS = 45;
const TAG_BASE_DELAY_MS = 180;
const ACTION_BUFFER_MS = 80;
const HOVER_SCALE_ACTIVE = 1;
const HOVER_SCALE_PREVIEW = 1;
const HOVER_Y_OFFSET = 0;
const COVERFLOW_BLUR_PER_STEP = 0;
const COVERFLOW_MAX_BLUR = 0;
const COVERFLOW_MIN_SCALE = 0.66;
const COVERFLOW_SCALE_STEP = 0.09;
const COVERFLOW_OPACITY_STEP = 0.16;
const COVERFLOW_MIN_OPACITY = 0.32;
const COVERFLOW_DISTANT_OPACITY = 0.63;
const COVERFLOW_MAX_ROTATE = 34;
const COVERFLOW_ROTATE_BASE = 10;
const COVERFLOW_ROTATE_STEP = 6;
const COVERFLOW_Z_STEP = 40;
const COVERFLOW_ANIM_DURATION = 0.85;
const WHEEL_LOCK_MS = 380;
const SWIPE_THRESHOLD = 42;

/* ════════════════════════════════════════════════════════════════
   ANIMATION SYSTEM
   ════════════════════════════════════════════════════════════════ */

const VARIANTS = {
  fadeUp: {
    hidden: { opacity: 0, transform: "translateY(60%) skewY(8deg)" },
    visible: { opacity: 1, transform: "translateY(0%) skewY(0deg)" },
    easing: "cubic-bezier(0.4, 0, 0.2, 1)",
    overflow: "hidden",
  },
  pop: {
    hidden: { opacity: 0, transform: "scale(0.4)" },
    visible: { opacity: 1, transform: "scale(1)" },
    easing: "cubic-bezier(0.34, 1.56, 0.64, 1)",
    overflow: "visible",
  },
  slideRight: {
    hidden: { opacity: 0, transform: "translateX(-40px)" },
    visible: { opacity: 1, transform: "translateX(0px)" },
    easing: "cubic-bezier(0.4, 0, 0.2, 1)",
    overflow: "visible",
  },
  fade: {
    hidden: { opacity: 0 },
    visible: { opacity: 1 },
    easing: "cubic-bezier(0.4, 0, 0.2, 1)",
    overflow: "visible",
  },
};

/* useRevealOnActive — triggers a reveal whenever a card becomes active */
function useRevealOnActive(active) {
  // `visible` is derived from `active`; the state only records that the
  // first reveal frame has passed, so hiding needs no state write at all.
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    if (!active) return;
    const raf = requestAnimationFrame(() => setRevealed(true));
    return () => cancelAnimationFrame(raf);
  }, [active]);
  return active && revealed;
}

/* AnimSpan — animated span */
function AnimSpan({
  visible,
  config,
  duration = 700,
  delay = 0,
  children,
  style = {},
}) {
  const spanStyle = {
    display: "inline-block",
    overflow: config.overflow === "hidden" ? "hidden" : "visible",
    transition: visible
      ? `opacity ${duration}ms ${config.easing} ${delay}ms,
         transform ${duration}ms ${config.easing} ${delay}ms,
         filter ${duration}ms ${config.easing} ${delay}ms`
      : "none",
    ...(visible ? config.visible : config.hidden),
    ...style,
  };
  return <span style={spanStyle}>{children}</span>;
}

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const isTouch = () =>
  typeof window !== "undefined" &&
  ("ontouchstart" in window || navigator.maxTouchPoints > 0);

/* isTypingTarget — true if focus is inside a field that should own arrow keys */
const isTypingTarget = (el) => {
  if (!el) return false;
  const tag = el.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    el.isContentEditable
  );
};

/* ════════════════════════════════════════════════════════════════
   DATA
   ════════════════════════════════════════════════════════════════ */


const PROJECTS = [
  {
    id: 11,
    title: "Optionaly",
    year: "2026",
    role: "Full Stack Developer",
    desc: "Contributed to a live investment and trading platform, working across the frontend and backend using React, Node.js, Express.js, and MySQL. Fixed real-world application bugs, resolved technical issues, and improved system stability and production readiness.",
    tags: [
      "React.js",
      "JavaScript",
      "Node.js",
      "Express.js",
      "MySQL",
      "REST APIs",
      "Frontend Development",
      "Backend Development",
      "Bug Fixing",
      "Production Readiness",
      "Full Stack",
    ],
    demo: "https://optionaly.com/",
    code: "",
    num: "01",
    color: "#2675A8",
  },
  {
    id: 1,
    title: "Resumate",
    year: "2026",
    role: "Full stack, AI",
    desc: "A resume builder that scores your CV the way an applicant tracking system does. It drafts bullets from your work history, flags the keywords missing for a specific job post, exports a clean PDF, and writes the cover letter to go with it.",
    tags: [
      "Next.js", "React", "JavaScript", "Tailwind CSS",
      "AI Integration", "ATS Analysis", "Authentication",
      "PDF Generation", "Framer Motion", "GSAP",
      "Lucide React", "Full Stack",
    ],
    demo: "https://resumate-rouge-xi.vercel.app/",
    code: "https://github.com/moazzam35/resume_bulider",
    num: "02",
    color: "#5B4B8A",
  },
  {
    id: 2,
    title: "Aristocraft",
    year: "2026",
    role: "Full stack",
    desc: "A furniture store with a working catalog, cart, wishlist, and order history, plus an admin dashboard for products and orders. Next.js in front, Prisma and Postgres behind it.",
    tags: [
      "Next.js", "React", "Tailwind CSS", "Prisma",
      "PostgreSQL", "Neon", "Authentication",
      "Admin Dashboard", "Zustand", "Framer Motion",
      "GSAP", "Full Stack",
    ],
    demo: "https://aristocraft-nine.vercel.app/",
    code: "https://github.com/moazzam35/aristocraft",
    num: "03",
    color: "#004b47",
  },
  {
    id: 3,
    title: "Wheelzy",
    year: "2026",
    role: "Full stack",
    desc: "Car marketplace with listings, photos, and specs. Search and filter by make, model, year, and price, and an admin side for keeping listings current.",
    tags: [
      "Next.js", "React", "Tailwind CSS", "Prisma",
      "PostgreSQL", "Authentication", "Admin Panel",
      "Framer Motion", "GSAP", "Responsive Design",
      "Full Stack",
    ],
    demo: "https://wheelzy-seven.vercel.app/",
    code: "https://github.com/moazzam35/wheelzy",
    num: "04",
    color: "#6366f1",
  },
  {
    id: 4,
    title: "Roomora",
    year: "2026",
    role: "Full stack",
    desc: "Hotel booking flow. Guests search rooms by date, see what is actually free, and manage their reservation. Staff get a dashboard for rooms, bookings, and guest accounts.",
    tags: [
      "Next.js", "React", "JavaScript", "MongoDB",
      "Tailwind CSS", "Authentication", "Authorization",
      "Admin Dashboard", "CRUD", "Booking System",
      "Full Stack",
    ],
    demo: "",
    code: "https://github.com/moazzam35/Roomora",
    num: "05",
    color: "#B56B45",
  },
  {
    id: 5,
    title: "CareVista",
    year: "2026",
    role: "Full stack",
    desc: "Hospital admin system where patients, doctors, and appointments are linked. Role-based logins mean reception, doctors, and admins each land on their own screens instead of one shared dashboard.",
    tags: [
      "Next.js", "React", "JavaScript", "MongoDB",
      "Tailwind CSS", "Authentication", "RBAC",
      "Admin Dashboard", "CRUD", "Appointment Management",
      "Full Stack",
    ],
    demo: "",
    code: "https://github.com/moazzam35/CareVista",
    num: "06",
    color: "#2F6B73",
  },
  {
    id: 6,
    title: "Wheelzy Dashboard",
    year: "2026",
    role: "Frontend Developer",
    desc: "The admin side of Wheelzy: traffic and inventory analytics, vehicle management, and a light/dark theme. Front end only, built against the same API as the storefront.",
    tags: [
      "Next.js", "Tailwind CSS", "Framer Motion",
      "Dashboard UI", "Dark Mode", "Responsive Design",
      "Admin Panel", "UI/UX",
    ],
    demo: "https://wheelzy-dashboard.vercel.app/",
    code: "https://github.com/moazzam35/wheelzy_Dashboard",
    num: "07",
    color: "#1c9c7d",
  },
  {
    id: 7,
    title: "ShopCraft",
    year: "2024",
    role: "Frontend Developer",
    desc: "My first real React project, still online: product grid, cart, quantity controls, and all of the state handled in plain React rather than a library.",
    tags: [
      "React.js", "E-commerce", "State Management",
      "Cart System", "Responsive Design",
    ],
    demo: "https://moazzam35.github.io/ShopCraft/#/",
    code: "https://github.com/moazzam35/ShopCraft",
    num: "08",
    color: "#1a9e6e",
  },
  {
    id: 8,
    title: "Country Cards",
    year: "2024",
    role: "Frontend Developer",
    desc: "Pulls country data from the REST Countries API. Live search by name, filter by region, a detail route per country, and a dark mode.",
    tags: [
      "React.js", "REST API", "Data Fetching",
      "Routing", "Dark Mode",
    ],
    demo: "https://moazzam35.github.io/country-cards",
    code: "https://github.com/moazzam35/country-cards",
    num: "09",
    color: "#f59e0b",
  },
  {
    id: 9,
    title: "CRUD Manager",
    year: "2024",
    role: "Frontend Developer",
    desc: "Built to practise the unglamorous half of frontend work: creating, editing, and deleting records through a REST API with Axios, form validation and the error states that come with it.",
    tags: [
      "React.js", "Axios", "REST API",
      "CRUD Operations", "Form Handling",
    ],
    demo: "https://moazzam35.github.io/crud/",
    code: "https://github.com/moazzam35/crud",
    num: "10",
    color: "#ef4444",
  },
  {
    id: 10,
    title: "Pokémon Data",
    year: "2024",
    role: "Frontend Developer",
    desc: "Pokédex that loads the full list from PokéAPI, with search and type filters, and rendering that stays smooth while you scroll through all of them.",
    tags: [
      "React.js", "PokéAPI", "Search",
      "Filtering", "Performance",
    ],
    demo: "https://moazzam35.github.io/pokemon-data/",
    code: "https://github.com/moazzam35/pokemon-data",
    num: "11",
    color: "#10b981",
  },
];

/* ════════════════════════════════════════════════════════════════
   ICONS
   ════════════════════════════════════════════════════════════════ */

const ArrowIcon = () => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 14 14"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M2 7h10M8 3l4 4-4 4"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const ChevronLeftIcon = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 16 16"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M10 3L5 8l5 5"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const ChevronRightIcon = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 16 16"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M6 3l5 5-5 5"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/* ════════════════════════════════════════════════════════════════
   SECTION HEADER
   ════════════════════════════════════════════════════════════════ */

const SectionHeader = () => {
  return (
    <div className="pc-header">
      <SwarmBlock
        id="projects-header-eyebrow"
        section="projects"
        wave={0}
        order={0}
        kind="box"
        className="pc-header-eyebrow-block"
      >
        <p className="pc-header-eyebrow" style={{ margin: 0 }}>
          Selected work
        </p>
      </SwarmBlock>

      <SwarmBlock
        id="projects-header-title"
        section="projects"
        wave={0}
        order={1}
        kind="text"
        isHeading
        fullText="Projects I actually built."
        className="pc-header-title-block"
      >
        <h1 className="pc-header-title" style={{ margin: 0 }}>
          <SwarmText text="Projects I actually built." isHeading />
        </h1>
      </SwarmBlock>

      <SwarmBlock
        id="projects-header-sub"
        section="projects"
        wave={0}
        order={2}
        kind="text"
        fullText="Each one is live. Open it, use it, and read the code if you want the details."
        className="pc-header-sub-block"
      >
        <p className="pc-header-sub" style={{ margin: 0 }}>
          <SwarmText text="Each one is live. Open it, use it, and read the code if you want the details." />
        </p>
      </SwarmBlock>
    </div>
  );
};

/* ════════════════════════════════════════════════════════════════
   TAGS
   ════════════════════════════════════════════════════════════════ */

const TagList = ({ tags, visible = true, baseDelay = 0 }) => (
  <ul className="pc-tags" aria-label="Technologies">
    {tags.map((t, i) => (
      <li key={t} className="pc-tag">
        <AnimSpan
          visible={visible}
          config={VARIANTS.pop}
          duration={350}
          delay={baseDelay + i * TAG_DELAY_MS}
        >
          {t}
        </AnimSpan>
      </li>
    ))}
  </ul>
);

/* ════════════════════════════════════════════════════════════════
   BUTTONS
   ════════════════════════════════════════════════════════════════ */

const LIVE_BTN_COLOR = "var(--ds-blue, #1769FF)"; // Racing blue — used for every primary "View live" button

const ProjectActions = ({ demo, visible, delay = 0 }) => {
  const liveRef = useRef(null);
  const previewRef = useRef(null);
  const [loading, setLoading] = useState(false);

  const hoverIn = (ref, scale) => {
    if (isTouch() || !ref.current) return;
    gsap.to(ref.current, { scale, y: HOVER_Y_OFFSET, duration: 0.3, ease: "power2.out" });
  };
  const hoverOut = (ref) => {
    if (isTouch() || !ref.current) return;
    gsap.to(ref.current, {
      scale: 1,
      y: 0,
      duration: 0.35,
      ease: "power2.out",
    });
  };

  const handlePreview = (e) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setTimeout(() => setLoading(false), 10000);
  };

  if (demo) {
    return (
      <div
        className="pc-actions"
        style={{
          transition: visible
            ? `opacity 500ms ${VARIANTS.fade.easing} ${delay}ms, transform 500ms ${VARIANTS.fadeUp.easing} ${delay}ms`
            : "none",
          opacity: visible ? 1 : 0,
          transform: visible ? "translateY(0px)" : "translateY(10px)",
        }}
      >
        <a
          ref={liveRef}
          href={/^(https?:|\/)/i.test(demo || "") ? demo : "#"}
          target="_blank"
          rel="noopener noreferrer"
          className="pc-btn pc-btn--live"
          style={{ background: LIVE_BTN_COLOR }}
          onMouseDown={() => { if (!isTouch() && liveRef.current) gsap.to(liveRef.current, { scale: 0.93, duration: 0.1 }); }}
          onMouseUp={() => { if (!isTouch() && liveRef.current) gsap.to(liveRef.current, { scale: 1, duration: 0.2 }); }}
          onMouseEnter={() => hoverIn(liveRef, HOVER_SCALE_ACTIVE)}
          onMouseLeave={() => hoverOut(liveRef)}
        >
          View live <ArrowIcon />
        </a>
      </div>
    );
  }

  return (
    <div
      className="pc-actions"
      style={{
        transition: visible
          ? `opacity 500ms ${VARIANTS.fade.easing} ${delay}ms, transform 500ms ${VARIANTS.fadeUp.easing} ${delay}ms`
          : "none",
        opacity: visible ? 1 : 0,
        transform: visible ? "translateY(0px)" : "translateY(10px)",
      }}
    >
      <a
        ref={previewRef}
        href="#"
        className={`pc-btn pc-btn--live pc-btn--preview${loading ? " pc-btn--loading" : ""}`}
        style={{ background: LIVE_BTN_COLOR }}
        onMouseDown={() => { if (!isTouch() && !loading && previewRef.current) gsap.to(previewRef.current, { scale: 0.93, duration: 0.1 }); }}
        onMouseUp={() => { if (!isTouch() && previewRef.current) gsap.to(previewRef.current, { scale: 1, duration: 0.2 }); }}
        onClick={handlePreview}
        onMouseEnter={() => hoverIn(previewRef, HOVER_SCALE_PREVIEW)}
        onMouseLeave={() => hoverOut(previewRef)}
      >
        {loading ? (
          <span className="pc-btn-loading-text">
            <span className="pc-btn-spinner" />
            Preview is creating
          </span>
        ) : (
          <>
            View live <ArrowIcon />
          </>
        )}
      </a>
    </div>
  );
};

/* ════════════════════════════════════════════════════════════════
   COVERFLOW
   ════════════════════════════════════════════════════════════════ */

function getMetrics(width) {
  if (width <= 480) {
    return {
      cardW: 84,
      cardH: 136,
      centerW: Math.min(width - 28, 330),
      centerH: 520,
      step: 46,
    };
  }
  if (width <= 768) {
    return {
      cardW: 115,
      cardH: 175,
      centerW: 360,
      centerH: 520,
      step: 72,
    };
  }
  if (width <= 1100) {
    return {
      cardW: 145,
      cardH: 210,
      centerW: 420,
      centerH: 530,
      step: 100,
    };
  }
  return {
    cardW: 165,
    cardH: 230,
    centerW: 480,
    centerH: 540,
    step: 135,
  };
}

function useMetrics() {
  const [metrics, setMetrics] = useState(() =>
    getMetrics(typeof window !== "undefined" ? window.innerWidth : 1200),
  );
  useEffect(() => {
    let raf = null;
    const onResize = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() =>
        setMetrics(getMetrics(window.innerWidth)),
      );
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return metrics;
}

/* Pointer-based swipe → prev/next */
function useSwipeNav(ref, onPrev, onNext) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const s = {
      down: false,
      captured: false,
      pointerId: null,
      startX: 0,
      dx: 0,
    };
    const THRESHOLD = SWIPE_THRESHOLD;
    const CAPTURE_THRESHOLD = 6;

    const down = (e) => {
      if (e.target.closest("a, button")) return;
      s.down = true;
      s.captured = false;
      s.pointerId = e.pointerId;
      s.dx = 0;
      s.startX = e.clientX;
    };
    const move = (e) => {
      if (!s.down) return;
      s.dx = e.clientX - s.startX;
      // Capture only once this is a real drag. Capturing on pointerdown
      // retargets the release to the track and swallows the card's click,
      // so side projects showed a pointer cursor but did not select.
      if (!s.captured && Math.abs(s.dx) > CAPTURE_THRESHOLD) {
        s.captured = true;
        el.setPointerCapture?.(s.pointerId);
      }
    };
    const up = () => {
      if (!s.down) return;
      s.down = false;
      s.captured = false;
      s.pointerId = null;
      if (s.dx > THRESHOLD) onPrev();
      else if (s.dx < -THRESHOLD) onNext();
    };

    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
  }, [ref, onPrev, onNext]);
}

const CoverflowCard = memo(({
  project,
  index,
  totalCount,
  activeIndex,
  setActiveIndex,
  registerRef,
  metrics,
}) => {
  const isActive = index === activeIndex;
  const contentVisible = useRevealOnActive(isActive);

  const handleKeyDown = (e) => {
    if (isActive) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setActiveIndex(index);
    }
  };

  return (
    <div className="pc-cf-card-block">
      <div
        ref={(el) => registerRef(el, index)}
        data-swarm-target
        className={`pc-cf-card${isActive ? " pc-cf-card--active" : ""}`}
        style={{
          width: isActive ? metrics.centerW : metrics.cardW,
          height: isActive ? metrics.centerH : metrics.cardH,
        }}
        onClick={() => !isActive && setActiveIndex(index)}
        onKeyDown={handleKeyDown}
        role="group"
        aria-roledescription="slide"
        tabIndex={isActive ? -1 : 0}
        aria-label={`${project.title}, ${isActive ? "current slide" : `slide ${index + 1} of ${totalCount || 10}`}`}
        aria-current={isActive ? "true" : undefined}
      >
        <div className="pc-cf-card-inner">
          <div className="pc-cf-top-block">
            <div className="pc-cf-top">
              <span className="pc-num">{project.num}</span>
              {isActive && <span className="pc-role-badge">{project.role}</span>}
            </div>
          </div>

          {isActive && <div className="pc-cf-divider" />}

          {isActive ? (
            <div className="pc-cf-content">
              <div className="pc-cf-title-block">
                <h3 className="pc-cf-title">{project.title}</h3>
              </div>

              <span className="pc-cf-year">{project.year}</span>

              <div className="pc-cf-desc-block">
                <p className="pc-cf-desc">{project.desc}</p>
              </div>

              <div className="pc-cf-tags-block">
                <TagList
                  tags={project.tags || []}
                  visible={contentVisible}
                  baseDelay={180}
                />
              </div>

              <div className="pc-cf-actions-block">
                <ProjectActions
                  demo={project.demo}
                  visible={contentVisible}
                  delay={TAG_BASE_DELAY_MS + (project.tags || []).length * TAG_DELAY_MS + ACTION_BUFFER_MS}
                />
              </div>
            </div>
          ) : (
            <div className="pc-cf-content pc-cf-content--mini">
              <h3 className="pc-cf-title pc-cf-title--mini">{project.title}</h3>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

const CoverflowTrack = ({ projects = PROJECTS, activeIndex, setActiveIndex, metrics }) => {
  const cardRefs = useRef([]);
  const trackRef = useRef(null);
  const isFirstMount = useRef(true);

  const registerRef = useCallback((el, i) => {
    cardRefs.current[i] = el;
  }, []);

  useLayoutEffect(() => {
    const reduced = prefersReducedMotion();
    const isFirst = isFirstMount.current;
    if (isFirst) {
      isFirstMount.current = false;
    }

    projects.forEach((_, i) => {
      const el = cardRefs.current[i];
      if (!el) return;

      const delta = i - activeIndex;
      const abs = Math.abs(delta);
      const dir = Math.sign(delta);
      const active = delta === 0;

      const x = delta * metrics.step;
      const scale = active ? 1 : Math.max(COVERFLOW_MIN_SCALE, 0.94 - abs * COVERFLOW_SCALE_STEP);
      const opacity =
        active ? 1 : Math.max(COVERFLOW_DISTANT_OPACITY, 0.95 - abs * COVERFLOW_OPACITY_STEP);
      const blur = active ? 0 : Math.min(COVERFLOW_MAX_BLUR, Math.max(0, (abs - 1) * COVERFLOW_BLUR_PER_STEP));
      const rotateY = active ? 0 : dir * -Math.min(COVERFLOW_MAX_ROTATE, COVERFLOW_ROTATE_BASE + abs * COVERFLOW_ROTATE_STEP);
      const z = -abs * COVERFLOW_Z_STEP;
      const zIndex = 100 - abs;

      if (isFirst || reduced) {
        gsap.set(el, {
          xPercent: -50,
          yPercent: -50,
          x,
          y: 0,
          z,
          rotateY,
          scale,
          opacity,
          zIndex,
          filter: `blur(${blur}px)`,
          pointerEvents: abs > 5 ? "none" : "auto",
        });
      } else {
        gsap.to(el, {
          xPercent: -50,
          yPercent: -50,
          x,
          y: 0,
          z,
          rotateY,
          scale,
          opacity,
          zIndex,
          filter: `blur(${blur}px)`,
          duration: COVERFLOW_ANIM_DURATION,
          delay: Math.min(abs * 0.025, 0.12),
          ease: "power4.out",
          pointerEvents: abs > 5 ? "none" : "auto",
          overwrite: "auto",
        });
      }
    });
  }, [activeIndex, metrics, projects]);

  /* wheel navigation */
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let locked = false;
    const onWheel = (e) => {
      if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
      e.preventDefault();
      if (locked) return;
      locked = true;
      setActiveIndex((prev) => {
        const dir = e.deltaY > 0 ? 1 : -1;
        return Math.min(projects.length - 1, Math.max(0, prev + dir));
      });
      setTimeout(() => (locked = false), WHEEL_LOCK_MS);
    };
    track.addEventListener("wheel", onWheel, { passive: false });
    return () => track.removeEventListener("wheel", onWheel);
  }, [setActiveIndex, projects.length]);

  /* keyboard navigation — ignored while typing in a field elsewhere on the page */
  useEffect(() => {
    const onKey = (e) => {
      if (isTypingTarget(document.activeElement)) return;
      if (e.key === "ArrowRight")
        setActiveIndex((p) => Math.min(projects.length - 1, p + 1));
      if (e.key === "ArrowLeft") setActiveIndex((p) => Math.max(0, p - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setActiveIndex, projects.length]);

  const goPrev = useCallback(
    () => setActiveIndex((p) => Math.max(0, p - 1)),
    [setActiveIndex],
  );
  const goNext = useCallback(
    () => setActiveIndex((p) => Math.min(projects.length - 1, p + 1)),
    [setActiveIndex, projects.length],
  );
  useSwipeNav(trackRef, goPrev, goNext);

  return (
    <div
      ref={trackRef}
      className="pc-cf-track"
      style={{ perspective: "1400px", height: metrics.centerH + 40 }}
      role="region"
      aria-roledescription="carousel"
      aria-label="Projects"
    >
      {projects.map((project, i) => (
        <CoverflowCard
          key={project.id}
          project={project}
          index={i}
          totalCount={projects.length}
          activeIndex={activeIndex}
          setActiveIndex={setActiveIndex}
          registerRef={registerRef}
          metrics={metrics}
        />
      ))}
    </div>
  );
};

/* ════════════════════════════════════════════════════════════════
   CONTROLS / FOOTER
   ════════════════════════════════════════════════════════════════ */

const NavChevron = ({ dir, onClick, disabled }) => {
  const ref = useRef(null);

  const hoverIn = () => {
    if (isTouch() || disabled) return;
    gsap.to(ref.current, {
      scale: 1.08,
      borderColor: "rgba(255,255,255,0.35)",
      duration: 0.28,
      ease: "power2.out",
    });
  };
  const hoverOut = () => {
    if (isTouch()) return;
    gsap.to(ref.current, {
      scale: 1,
      borderColor: "rgba(255,255,255,0.1)",
      duration: 0.32,
      ease: "power2.out",
    });
  };

  return (
    <button
      ref={ref}
      onClick={onClick}
      disabled={disabled}
      aria-label={dir === -1 ? "Previous project" : "Next project"}
      className={`pc-cf-chevron ${dir === -1 ? "pc-cf-chevron--left" : "pc-cf-chevron--right"}`}
      style={{ opacity: disabled ? 0.2 : 1, transition: "opacity 0.25s ease-out" }}
      onMouseDown={() => { if (!isTouch() && !disabled && ref.current) gsap.to(ref.current, { scale: 0.9, duration: 0.1 }); }}
      onMouseUp={() => { if (!isTouch() && ref.current) gsap.to(ref.current, { scale: 1, duration: 0.15 }); }}
      onMouseEnter={hoverIn}
      onMouseLeave={hoverOut}
    >
      {dir === -1 ? <ChevronLeftIcon /> : <ChevronRightIcon />}
    </button>
  );
};

const Controls = ({ projects = PROJECTS, activeIndex, setActiveIndex }) => {
  const prev = useCallback(
    () => setActiveIndex((p) => Math.max(0, p - 1)),
    [setActiveIndex],
  );
  const next = useCallback(
    () => setActiveIndex((p) => Math.min(projects.length - 1, p + 1)),
    [setActiveIndex, projects.length],
  );

  return (
    <>
      <SwarmBlock
        id="projects-ctrl-prev"
        section="projects"
        wave={3}
        order={0}
        kind="box"
        className="pc-cf-chevron-block pc-cf-chevron-block--left"
      >
        <NavChevron dir={-1} onClick={prev} disabled={activeIndex === 0} />
      </SwarmBlock>

      <SwarmBlock
        id="projects-ctrl-next"
        section="projects"
        wave={3}
        order={1}
        kind="box"
        className="pc-cf-chevron-block pc-cf-chevron-block--right"
      >
        <NavChevron
          dir={1}
          onClick={next}
          disabled={activeIndex === projects.length - 1}
        />
      </SwarmBlock>

      <SwarmBlock
        id="projects-ctrl-dots"
        section="projects"
        wave={3}
        order={2}
        kind="box"
        className="pc-controls-block"
      >
        <div className="pc-controls">
          <div className="pc-dots-nav">
            {projects.map((p, i) => (
              <button
                key={p.id}
                onClick={() => setActiveIndex(i)}
                aria-label={`Go to ${p.title}`}
                className={`pc-dot-nav${i === activeIndex ? " pc-dot-nav--active" : ""}`}
              />
            ))}
          </div>
        </div>
      </SwarmBlock>
    </>
  );
};

/* ════════════════════════════════════════════════════════════════
   MERGE
   ════════════════════════════════════════════════════════════════ */

/* The admin panel owns the project list: the API response replaces the bundled
   showcase and its ordering. The card number is derived from position so it
   always matches the live order. */
function withPositionNumbering(list) {
  return (Array.isArray(list) ? list : []).map((p, i) => ({
    ...p,
    num: String(i + 1).padStart(2, "0"),
  }));
}

/* ════════════════════════════════════════════════════════════════
   ROOT
   ════════════════════════════════════════════════════════════════ */

const ProjectCoverflow = () => {
  const [projects, setProjects] = useState(() => withPositionNumbering(PROJECTS));
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [activeIndex, setActiveIndex] = useState(0);
  const metrics = useMetrics();

  // The carousel is the visitor's control surface. On first navigation, finish
  // the section's stable chrome and let the agent overlay step aside rather than
  // leaving cursor labels and frames over the card the visitor is reading.
  const { activeSection, takeOverSection } = useSwarmOptional() || {};
  const navigateProjects = useCallback(
    (next) => {
      if (activeSection === "projects") takeOverSection?.("projects");
      setActiveIndex(next);
    },
    [activeSection, takeOverSection],
  );

  useEffect(() => {
    let active = true;
    fetchProjects()
      .then((data) => {
        if (!active) return;
        if (Array.isArray(data)) {
          // The API is the source of truth — including a genuinely empty list.
          setProjects(withPositionNumbering(data));
          setStatus("ready");
        } else {
          // Backend unreachable/unconfigured: keep the bundled showcase.
          setStatus("error");
        }
      })
      .catch(() => {
        if (active) setStatus("error");
      });
    return () => {
      active = false;
    };
  }, []);

  // Clamp while rendering instead of writing back in an effect: the remote
  // list can be shorter than the bundled one activeIndex was set against.
  const safeIndex =
    projects.length > 0 ? Math.min(activeIndex, projects.length - 1) : activeIndex;

  const isEmpty = status === "ready" && projects.length === 0;

  return (
    <SwarmSection
      name="projects"
      id="projects"
      isLoaded={status !== "loading" || projects.length > 0}
    >
      <section className="pc-section">
        <SectionHeader />

        {isEmpty ? (
          <div className="pc-empty-state">
            <p className="pc-empty-title">No projects published yet.</p>
            <p className="pc-empty-sub">
              Projects added in the admin panel will appear here.
            </p>
          </div>
        ) : (
          <div className="pc-cf-wrap">
            <CoverflowTrack
              projects={projects}
              activeIndex={safeIndex}
              setActiveIndex={navigateProjects}
              metrics={metrics}
            />
            <Controls
              projects={projects}
              activeIndex={safeIndex}
              setActiveIndex={navigateProjects}
            />
          </div>
        )}
      </section>
    </SwarmSection>
  );
};

export default ProjectCoverflow;
