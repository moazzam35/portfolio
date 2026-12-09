import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { SwarmSection, SwarmBlock, useSwarm } from "../AgentSwarm";
import "./header.css";

/* ─────────────────────────────────────
   SPLIT TEXT (inline)
───────────────────────────────────── */
const VARIANTS = {
  fadeUp: {
    hidden: { opacity: 0, transform: "translateY(60%) skewY(8deg)" },
    visible: { opacity: 1, transform: "translateY(0%) skewY(0deg)" },
    easing: "cubic-bezier(0.16, 1, 0.3, 1)",
    overflow: "hidden",
  },
  blur: {
    hidden: { opacity: 0, filter: "blur(12px)", transform: "scale(1.08)" },
    visible: { opacity: 1, filter: "blur(0px)", transform: "scale(1)" },
    easing: "cubic-bezier(0.25, 1, 0.5, 1)",
    overflow: "visible",
  },
  glitch: {
    hidden: { opacity: 0, transform: "skewX(-12deg) translateX(-8px)" },
    visible: { opacity: 1, transform: "skewX(0deg) translateX(0px)" },
    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    overflow: "visible",
  },
  rotateUp: {
    hidden: { opacity: 0, transform: "rotateX(90deg) translateY(50%)", transformOrigin: "bottom" },
    visible: { opacity: 1, transform: "rotateX(0deg) translateY(0%)", transformOrigin: "bottom" },
    easing: "cubic-bezier(0.16, 1, 0.3, 1)",
    overflow: "hidden",
    perspective: "600px",
  },
  pop: {
    hidden: { opacity: 0, transform: "scale(0.4)" },
    visible: { opacity: 1, transform: "scale(1)" },
    easing: "cubic-bezier(0.34, 1.56, 0.64, 1)",
    overflow: "visible",
  },
  slideRight: {
    hidden: { opacity: 0, transform: "translateX(-40px)" },
    visible: { opacity: 1, transform: "translateX(0)" },
    easing: "cubic-bezier(0.16, 1, 0.3, 1)",
    overflow: "visible",
  },
  fade: {
    hidden: { opacity: 0 },
    visible: { opacity: 1 },
    easing: "ease-out",
    overflow: "visible",
  },
};

const RESET = { border:"none", outline:"none", boxShadow:"none", background:"transparent", padding:0, margin:0 };

function splitIntoChars(text) { return [...text].map((char,i) => ({ char, isSpace: char===" ", key: i })); }
function splitIntoWords(text) { return text.split(/(\s+)/).map((word,i) => ({ char: word, isSpace: /^\s+$/.test(word), key: i })); }

function TokenSpan({ char, visible, config, duration, tokenDelay, splitType }) {
  const style = {
    ...RESET,
    display: "inline-block",
    overflow: config.overflow === "hidden" ? "hidden" : "visible",
    transition: visible
      ? `opacity ${duration}ms ${config.easing} ${tokenDelay}ms,
         transform ${duration}ms ${config.easing} ${tokenDelay}ms,
         filter ${duration}ms ${config.easing} ${tokenDelay}ms`
      : "none",
    ...(visible ? config.visible : config.hidden),
  };
  return (
    <span style={style} aria-hidden="true">
      {splitType === "words"
        ? <span style={{ ...RESET, display: "inline-block" }}>{char}</span>
        : char}
    </span>
  );
}

function SplitText({
  text = "", tag = "p", splitType = "chars", variant = "fadeUp",
  delay = 40, duration = 700, initialDelay = 0, threshold = 0.1,
  rootMargin = "0px", once = true, className = "", style = {},
  start = true,
}) {
  const containerRef = useRef(null);
  const [visible, setVisible] = useState(false);
  const hasAnimated = useRef(false);
  const config = VARIANTS[variant] || VARIANTS.fadeUp;

  const tokens = useMemo(() => {
    if (splitType === "words") return splitIntoWords(text);
    return splitIntoChars(text);
  }, [text, splitType]);

  useEffect(() => {
    if (!start) {
      setVisible(false);
      hasAnimated.current = false;
      return;
    }
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (once && hasAnimated.current) return;
          setVisible(true);
          hasAnimated.current = true;
          if (once) observer.disconnect();
        } else if (!once) setVisible(false);
      },
      { threshold, rootMargin }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold, rootMargin, once, start]);

  const Tag = tag;
  let animIndex = 0;

  return (
    <Tag ref={containerRef} className={className} style={{ display:"inline", ...style }} aria-label={text}>
      {config.perspective ? (
        <span style={{ display:"inline-block", perspective: config.perspective, border:"none", outline:"none", background:"transparent" }}>
          {tokens.map(token => {
            if (token.isSpace) return <span key={token.key} aria-hidden="true" style={RESET}>&nbsp;</span>;
            const idx = animIndex++;
            return <TokenSpan key={token.key} char={token.char} visible={visible} config={config} duration={duration} tokenDelay={initialDelay + idx * delay} splitType={splitType} />;
          })}
        </span>
      ) : (
        tokens.map(token => {
          if (token.isSpace) return <span key={token.key} aria-hidden="true" style={RESET}>&nbsp;</span>;
          const idx = animIndex++;
          return <TokenSpan key={token.key} char={token.char} visible={visible} config={config} duration={duration} tokenDelay={initialDelay + idx * delay} splitType={splitType} />;
        })
      )}
    </Tag>
  );
}


/* ─── Magnetic Link ────────────────────────────────────────────── */
function MagLink({ href, children, isActive, onClick }) {
  const ref = useRef(null);

  const onMove = useCallback((e) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = e.clientX - (r.left + r.width / 2);
    const y = e.clientY - (r.top + r.height / 2);
    el.style.transform = `translate(${x * 0.3}px, ${y * 0.35}px)`;
  }, []);

  const onLeaveEl = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.transition = "transform 0.55s cubic-bezier(0.16,1,0.3,1)";
    el.style.transform = "translate(0,0)";
    setTimeout(() => { if (el) el.style.transition = ""; }, 560);
  }, []);

  return (
    <a
      ref={ref}
      href={href}
      className={`mag-link ${isActive ? "active" : ""}`}
      onMouseMove={onMove}
      onMouseLeave={onLeaveEl}
      onClick={onClick}
    >
      <span className="mag-inner">{children}</span>
    </a>
  );
}


/* ─── Header ─────────────────────────────────────────────────── */
export default function Header() {
  const [open, setOpen]           = useState(false);
  const [scrolled, setScrolled]   = useState(false);
  const [hidden, setHidden]       = useState(false);
  const [active, setActive]       = useState("home");
  const lastScrollYRef = useRef(0);
  const progBarRef = useRef(null);
  const progDotRef = useRef(null);
  const panelRef = useRef(null);
  const { isBlockRevealed } = useSwarm();

  const links = ["Home", "About", "Projects", "Reviews", "Contact"];

  // "Reviews" stays on this page — it scrolls to the embedded reviews
  // section instead of navigating to the all-reviews page.

  useEffect(() => {
    let ticking = false;
    lastScrollYRef.current = typeof window !== "undefined" ? window.scrollY : 0;
    const threshold = 8;

    const updateScroll = () => {
      const currentScrollY = Math.max(0, window.scrollY);
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;

      setScrolled(currentScrollY > 30);

      const progress = maxScroll > 0 ? Math.min(currentScrollY / maxScroll, 1) : 0;
      if (progBarRef.current) {
        progBarRef.current.style.transform = `scaleX(${progress})`;
      }
      if (progDotRef.current) {
        progDotRef.current.style.left = `${progress * 100}%`;
      }

      // Always show near top of page (hero view)
      if (currentScrollY <= 60) {
        setHidden(false);
        lastScrollYRef.current = currentScrollY;
        ticking = false;
        return;
      }

      // Guard against rubber-band bouncing past bottom of page
      if (maxScroll > 0 && currentScrollY >= maxScroll - 15) {
        ticking = false;
        return;
      }

      const diff = currentScrollY - lastScrollYRef.current;
      if (Math.abs(diff) > threshold) {
        // Scrolling down: hide header. Scrolling back up: show header.
        setHidden(diff > 0);
        lastScrollYRef.current = currentScrollY;
      }

      ticking = false;
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(updateScroll);
      }
    };

    const handleReplay = () => {
      setHidden(false);
      lastScrollYRef.current = 0;
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("swarm:replay", handleReplay);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("swarm:replay", handleReplay);
    };
  }, []);



  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  // Close mobile menu on outside click
  useEffect(() => {
    if (!open) return;
    const handleClick = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target) && !e.target.closest(".hd-ham")) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  const handleNav = (label) => {
    const sec = label.toLowerCase();
    setActive(sec);
    setOpen(false);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("swarm:nav", { detail: { section: sec } })
      );
    }
  };

  return (
    <>
      {/* Scroll progress */}
      <div className="prog-track">
        <div className="prog-bar" ref={progBarRef} style={{ transformOrigin: "left" }} />
        <div className="prog-dot" ref={progDotRef} />
      </div>

      {/* Mobile full-screen overlay */}
      <div ref={panelRef} className={`hd-panel ${open ? "open" : ""}`}>
        <nav className="hd-links">
          {links.map((l, i) => (
            <a
              key={l}
              href={l.toLowerCase() === "reviews" ? "#reviews" : `#${l.toLowerCase()}`}
              className={`hd-mlink ${active === l.toLowerCase() ? "act" : ""}`}
              onClick={() => handleNav(l)}
            >
              {/* Mobile menu — each item staggered with rotateUp on the label */}
              <span className="">0{i + 1}</span>
              <span className="hd-mlabel">
                <SplitText
                  text={l}
                  tag="span"
                  splitType="chars"
                  variant="rotateUp"
                  delay={45}
                  duration={600}
                  initialDelay={open ? i * 80 : 0}
                  threshold={0}
                  once={false}
                />
              </span>
              <span className="hd-marr">↗</span>
            </a>
          ))}
        </nav>
      </div>

      {/* Header bar */}
      <SwarmSection
        as="header"
        name="navbar"
        id="navbar"
        className={`hd ${scrolled ? "sc" : ""} ${!open && hidden ? "hd-hidden" : ""}`}
      >
        {/* Left section: Logo and name */}
        <div className="hd-left">
          <SwarmBlock
            id="navbar-logo"
            section="navbar"
            wave={0}
            order={0}
            isShortMarquee
            className="swarm-block-nav"
          >
            <a
              href="#home"
              className="hd-logo"
              onClick={() => handleNav("home")}
            >
              <div className="hd-mark">
                <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <rect width="36" height="36" rx="8" fill="var(--ds-blue, #1769FF)" />
                  <path
                    d="M7 27L13 9L18 21L23 9L29 27"
                    stroke="#FFFFFF"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <span className="hd-wordmark">
                {/* "Moazzam" — glitch per char */}
                <SplitText
                  text="Moazzam"
                  tag="span"
                  splitType="chars"
                  variant="glitch"
                  delay={40}
                  duration={550}
                  initialDelay={40}
                  threshold={0}
                  start={isBlockRevealed("navbar-logo")}
                />
                <em>.</em>
              </span>
            </a>
          </SwarmBlock>
        </div>

        {/* Right section: Nav links, CTA and mobile toggle */}
        <div className="hd-right">
          {/* Desktop nav — each link fadeUp chars, staggered by index */}
          <nav className="hd-nav">
            {links.map((l, i) => {
              const blockId = `navbar-link-${l.toLowerCase()}`;
              return (
                <SwarmBlock
                  key={l}
                  id={blockId}
                  section="navbar"
                  wave={0}
                  order={i + 1}
                  isShortMarquee
                  className="swarm-block-nav"
                >
                  <MagLink
                    href={l.toLowerCase() === "reviews" ? "#reviews" : `#${l.toLowerCase()}`}
                    isActive={active === l.toLowerCase()}
                    onClick={() => handleNav(l)}
                  >
                    <SplitText
                      text={l}
                      tag="span"
                      splitType="chars"
                      variant="fadeUp"
                      delay={35}
                      duration={450}
                      initialDelay={20}
                      threshold={0}
                      start={isBlockRevealed(blockId)}
                    />
                  </MagLink>
                </SwarmBlock>
              );
            })}
          </nav>

          {/* CTA "Let's Talk" — pop chars, arrives last */}
          <SwarmBlock
            id="navbar-cta"
            section="navbar"
            wave={0}
            order={7}
            isShortMarquee
            className="swarm-block-nav swarm-block-nav-cta"
          >
            <a
              href="#contact"
              className="hd-cta"
              onClick={() => handleNav("contact")}
            >
              <span>
                <SplitText
                  text="Let's Talk"
                  tag="span"
                  splitType="chars"
                  variant="pop"
                  delay={35}
                  duration={450}
                  initialDelay={20}
                  threshold={0}
                  start={isBlockRevealed("navbar-cta")}
                />
              </span>
              <span className="cta-arr">↗</span>
            </a>
          </SwarmBlock>

          {/* Mobile menu trigger — its own construction task, sized to the button */}
          <SwarmBlock
            id="navbar-mobile-menu"
            section="navbar"
            wave={0}
            order={8}
            isShortMarquee
            className="swarm-block-nav-ham"
          >
            <button
              className={`hd-ham ${open ? "open" : ""}`}
              onClick={() => setOpen((v) => !v)}
              aria-label="Toggle menu"
            >
              <span />
              <span />
            </button>
          </SwarmBlock>
        </div>
      </SwarmSection>
    </>
  );
}