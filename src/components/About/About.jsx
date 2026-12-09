import { useEffect, useRef, useState } from "react";
import { motion, useInView } from "framer-motion";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { FaFileDownload } from "react-icons/fa";
import {
  SwarmSection,
  SwarmBlock,
  SwarmText,
  useSwarmOptional,
} from "../AgentSwarm";
import "./about.css";

gsap.registerPlugin(ScrollTrigger);

const Motion = motion;

const INTRO =
  "I'm Moazzam Pasha, a Full Stack Developer passionate about building meaningful digital experiences and solving real-world problems through code.";

const META = [
  "Full Stack Developer",
  "Based in Pakistan",
  "Building Digital Experiences",
];

const DETAILS = [
  { label: "Role", value: "Full Stack MERN Developer" },
  { label: "Experience", value: "2+ Years Building Web Apps" },
  { label: "Education", value: "BS Information Technology" },
  { label: "Current Focus", value: "Scalable Products & UI/UX" },
];

const STACK = [
  "React",
  "Next.js",
  "Node.js",
  "MongoDB",
  "TypeScript",
  "REST APIs",
];

const STATS = [
  { value: 10, suffix: "+", label: "Projects Completed" },
  { value: 10, suffix: "+", label: "Technologies" },
  { value: 100, suffix: "%", label: "Responsive Designs" },
  { value: 14, suffix: "+", label: "APIs Integrated" },
];

const CODE_LINES = [
  [
    ["const ", "key"],
    ["developer ", "plain"],
    ["= {", "plain"],
  ],
  [
    ["  name: ", "plain"],
    ['"Moazzam Pasha"', "str"],
    [",", "plain"],
  ],
  [
    ["  stack: ", "plain"],
    ['["React", "Node", "MongoDB"]', "str"],
    [",", "plain"],
  ],
  [
    ["  focus: ", "plain"],
    ['"Scalable products"', "str"],
    [",", "plain"],
  ],
  [["};", "plain"]],
];

const EASE = [0.16, 1, 0.3, 1];

const fadeUp = {
  hidden: { opacity: 0, y: 26 },
  visible: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, delay: 0.08 + i * 0.09, ease: EASE },
  }),
};

const listParent = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: 0.4, ease: EASE, staggerChildren: 0.12 },
  },
};

const listItem = {
  hidden: { opacity: 0, x: -22 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.65, ease: EASE },
  },
};

const gridParent = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: 0.4, ease: EASE, staggerChildren: 0.1 },
  },
};

const gridItem = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.65, ease: EASE },
  },
};

const chipParent = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: 0.3, staggerChildren: 0.07 },
  },
};

const chipItem = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: EASE },
  },
};

const codeParent = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: 0.4, ease: EASE, staggerChildren: 0.14, delayChildren: 0.25 },
  },
};

const codeLine = {
  hidden: { opacity: 0, x: -10 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.5, ease: EASE },
  },
};

function CounterStat({ value, suffix, label, inView, index }) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!inView) return;
    const obj = { val: 0 };
    gsap.to(obj, {
      val: value,
      duration: 1.8,
      delay: index * 0.12,
      ease: "power2.out",
      onUpdate: () => setCount(Math.round(obj.val)),
    });
    return () => gsap.killTweensOf(obj);
  }, [inView, value, index]);

  return (
    <div className="ab-figure">
      <Motion.span
        className="ab-figure-line"
        aria-hidden="true"
        initial={{ scaleX: 0 }}
        animate={{ scaleX: inView ? 1 : 0 }}
        transition={{ duration: 1.1, delay: index * 0.12, ease: EASE }}
      />
      <div className="ab-figure-num">
        {count}
        {suffix}
      </div>
      <div className="ab-figure-label">{label}</div>
    </div>
  );
}

function HeadlineLine({ text, className = "" }) {
  return (
    <span className={`ab-line ${className}`} aria-hidden="true">
      {[...text].map((char, i) => (
        <span className="ab-letter" key={`${char}-${i}`}>
          {char === " " ? "\u00A0" : char}
        </span>
      ))}
    </span>
  );
}

export default function About() {
  const headlineRef = useRef(null);
  const statsRef = useRef(null);
  const timelineRef = useRef(null);
  const playedRef = useRef(false);
  const revealedRef = useRef(false);
  const playRef = useRef(() => {});

  const statsInView = useInView(statsRef, { once: true, margin: "-60px" });

  const swarm = useSwarmOptional() || {};
  const { isBlockRevealed, isSectionCompleted, reducedMotion = false } = swarm;

  const sectionDone = isSectionCompleted ? isSectionCompleted("about") : false;
  const shown = (id) =>
    reducedMotion ||
    !isBlockRevealed ||
    isBlockRevealed(id) ||
    sectionDone;

  const headlineShown = shown("about-headline");
  revealedRef.current = headlineShown;

  useEffect(() => {
    if (reducedMotion) return;
    const el = headlineRef.current;
    if (!el) return;
    const letters = el.querySelectorAll(".ab-letter");
    if (!letters.length) return;

    const from = {
      yPercent: 118,
      opacity: 0,
      rotateX: -70,
      scale: 0.94,
      filter: "blur(7px)",
    };
    gsap.set(letters, from);

    const timeline = gsap.timeline({ paused: true });
    timeline.to(letters, {
      yPercent: 0,
      opacity: 1,
      rotateX: 0,
      scale: 1,
      filter: "blur(0px)",
      duration: 1,
      ease: "power3.out",
      stagger: 0.034,
    });
    timelineRef.current = timeline;
    playedRef.current = false;

    const tryPlay = () => {
      if (!revealedRef.current || playedRef.current || !timelineRef.current) {
        return;
      }
      playedRef.current = true;
      timelineRef.current.play(0);
    };
    playRef.current = tryPlay;

    const trigger = ScrollTrigger.create({
      trigger: el,
      start: "top 90%",
      end: "bottom 10%",
      onEnter: tryPlay,
      onEnterBack: tryPlay,
    });

    const rect = el.getBoundingClientRect();
    const inView = rect.top < window.innerHeight * 0.9 && rect.bottom > 0;

    const onReplay = () => {
      playedRef.current = false;
      timeline.pause(0);
      gsap.set(letters, from);
    };
    window.addEventListener("swarm:replay", onReplay);

    if (inView) tryPlay();

    return () => {
      trigger.kill();
      timeline.kill();
      timelineRef.current = null;
      playRef.current = () => {};
      window.removeEventListener("swarm:replay", onReplay);
    };
  }, [reducedMotion]);

  useEffect(() => {
    if (headlineShown) playRef.current();
  }, [headlineShown]);

  return (
    <SwarmSection name="about" id="about">
      <section className="ab-section">
        <div className="ab-shell">
          <div className="ab-eyebrow">
            <SwarmBlock
              id="about-label"
              section="about"
              wave={0}
              order={0}
              kind="text"
              fullText="01 / About Me"
            >
              <Motion.span
                className="ab-eyebrow-text"
                initial={reducedMotion ? false : "hidden"}
                animate={shown("about-label") ? "visible" : "hidden"}
                variants={fadeUp}
              >
                <SwarmText text="About Me" />
              </Motion.span>
            </SwarmBlock>
            <Motion.span
              className="ab-eyebrow-rule"
              aria-hidden="true"
              initial={reducedMotion ? false : { scaleX: 0 }}
              animate={{ scaleX: shown("about-label") ? 1 : 0 }}
              transition={{ duration: 1.2, delay: 0.25, ease: EASE }}
            />
          
          </div>

          <SwarmBlock
            id="about-headline"
            section="about"
            wave={0}
            order={1}
            kind="box"
            className="ab-masthead"
          >
            <h2 className="ab-headline" ref={headlineRef}>
              <span className="sr-only">Behind the code.</span>
              <HeadlineLine text="BEHIND THE" />
              <HeadlineLine text="CODE." className="ab-line--outline" />
            </h2>
          </SwarmBlock>

          <div className="ab-body">
            <div className="ab-main">
              <SwarmBlock
                id="about-intro"
                section="about"
                wave={1}
                order={0}
                kind="text"
                fullText={INTRO}
              >
                <Motion.p
                  className="ab-lead"
                  initial={reducedMotion ? false : "hidden"}
                  animate={shown("about-intro") ? "visible" : "hidden"}
                  variants={fadeUp}
                >
                  <SwarmText text={INTRO} />
                </Motion.p>
              </SwarmBlock>

              <SwarmBlock
                id="about-cv-btn"
                section="about"
                wave={1}
                order={1}
                kind="box"
                className="ab-actions"
              >
                <div className="ab-actions-row">
                  <Motion.a
                    href={`${import.meta.env.BASE_URL}Resume.pdf`}
                    download="Moazzam_pasha_Resume.pdf"
                    className="ab-cv"
                    initial={reducedMotion ? false : "hidden"}
                    animate={shown("about-cv-btn") ? "visible" : "hidden"}
                    variants={fadeUp}
                    custom={1}
                    whileTap={{ scale: 0.97 }}
                  >
                    <FaFileDownload size={15} aria-hidden="true" />
                    <span>Download CV</span>
                  </Motion.a>
                  <Motion.a
                    href="#contact"
                    className="ab-talk"
                    initial={reducedMotion ? false : "hidden"}
                    animate={shown("about-cv-btn") ? "visible" : "hidden"}
                    variants={fadeUp}
                    custom={2}
                    whileTap={{ scale: 0.97 }}
                  >
                    <span>Let&apos;s Talk</span>
                  </Motion.a>
                </div>
              </SwarmBlock>

              <SwarmBlock
                id="about-code"
                section="about"
                wave={2}
                order={2}
                kind="box"
                className="ab-code-block"
              >
                <Motion.div
                  className="ab-code"
                  initial={reducedMotion ? false : "hidden"}
                  animate={shown("about-code") ? "visible" : "hidden"}
                  variants={fadeUp}
                  custom={2}
                >
                  <div className="ab-code-bar" aria-hidden="true">
                    <span className="ab-code-dot" />
                    <span className="ab-code-dot" />
                    <span className="ab-code-dot" />
                    <span className="ab-code-file">developer.js</span>
                  </div>
                  <Motion.pre
                    className="ab-code-body"
                    initial={reducedMotion ? false : "hidden"}
                    animate={shown("about-code") ? "visible" : "hidden"}
                    variants={codeParent}
                  >
                    <code>
                      {CODE_LINES.map((line, i) => (
                        <Motion.span
                          className="ab-code-line"
                          key={i}
                          variants={codeLine}
                        >
                          {line.map(([text, tone], j) => (
                            <span className={`ab-tok ab-tok--${tone}`} key={j}>
                              {text}
                            </span>
                          ))}
                          {i === CODE_LINES.length - 1 && (
                            <span className="ab-caret" aria-hidden="true" />
                          )}
                        </Motion.span>
                      ))}
                    </code>
                  </Motion.pre>
                </Motion.div>
              </SwarmBlock>
            </div>

            <aside className="ab-aside">
              <SwarmBlock
                id="about-meta"
                section="about"
                wave={1}
                order={3}
                kind="box"
              >
                <Motion.ul
                  className="ab-meta"
                  initial={reducedMotion ? false : "hidden"}
                  animate={shown("about-meta") ? "visible" : "hidden"}
                  variants={listParent}
                >
                  {META.map((item, i) => (
                    <Motion.li
                      className="ab-meta-item"
                      key={item}
                      variants={listItem}
                    >
                      <span className="ab-meta-index">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="ab-meta-value">{item}</span>
                      <span className="ab-meta-arrow" aria-hidden="true">
                        →
                      </span>
                    </Motion.li>
                  ))}
                </Motion.ul>
              </SwarmBlock>

              <SwarmBlock
                id="about-details"
                section="about"
                wave={2}
                order={4}
                kind="box"
              >
                <Motion.dl
                  className="ab-details"
                  initial={reducedMotion ? false : "hidden"}
                  animate={shown("about-details") ? "visible" : "hidden"}
                  variants={gridParent}
                >
                  {DETAILS.map((detail) => (
                    <Motion.div
                      className="ab-detail"
                      key={detail.label}
                      variants={gridItem}
                    >
                      <dt className="ab-detail-label">{detail.label}</dt>
                      <dd className="ab-detail-value">{detail.value}</dd>
                    </Motion.div>
                  ))}
                </Motion.dl>
              </SwarmBlock>

              <SwarmBlock
                id="about-stack"
                section="about"
                wave={2}
                order={5}
                kind="box"
              >
                <Motion.ul
                  className="ab-stack"
                  initial={reducedMotion ? false : "hidden"}
                  animate={shown("about-stack") ? "visible" : "hidden"}
                  variants={chipParent}
                >
                  {STACK.map((tech) => (
                    <Motion.li
                      className="ab-stack-item"
                      key={tech}
                      variants={chipItem}
                    >
                      {tech}
                    </Motion.li>
                  ))}
                </Motion.ul>
              </SwarmBlock>
            </aside>
          </div>

          <div className="ab-figures" ref={statsRef}>
            {STATS.map((stat, i) => (
              <SwarmBlock
                key={stat.label}
                id={`about-stat-${i}`}
                section="about"
                wave={3}
                order={i}
                kind="box"
              >
                <CounterStat {...stat} index={i} inView={statsInView} />
              </SwarmBlock>
            ))}
          </div>
        </div>
      </section>
    </SwarmSection>
  );
}