import { useEffect, useState, useRef } from "react";
import { motion } from "framer-motion";
import { FiCheck, FiStar } from "react-icons/fi";
import randomPunchline from "../../lib/punchlines";
import "./thanks-overlay.css";

const Motion = motion;

/**
 * Full-screen celebration overlay shown for ~3 seconds after a
 * successful review submission, then fades out.
 */
export default function ThanksOverlay({ onDone, duration = 3000 }) {
  const [line] = useState(() => randomPunchline());
  const [leaving, setLeaving] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    // Start the fade-out slightly before removal so the exit is smooth.
    timerRef.current = setTimeout(() => setLeaving(true), duration - 450);
    const removeTimer = setTimeout(() => {
      if (onDone) onDone();
    }, duration);
    return () => {
      clearTimeout(timerRef.current);
      clearTimeout(removeTimer);
    };
  }, [duration, onDone]);

  return (
    <div className={`thx-overlay ${leaving ? "thx-overlay--leaving" : ""}`} role="status" aria-live="polite">
      <div className="thx-inner">
        <Motion.div
          className="thx-badge"
          initial={{ scale: 0.3, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 16 }}
        >
          <FiCheck size={30} strokeWidth={3} />
        </Motion.div>

        <Motion.h2
          className="thx-title"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.18, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          Thanks for <span className="thx-accent">review</span>
        </Motion.h2>

        <Motion.p
          className="thx-punchline"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.32, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          {line}
        </Motion.p>

        <Motion.div
          className="thx-stars"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5, duration: 0.4 }}
        >
          {Array.from({ length: 5 }, (_, i) => (
            <Motion.span
              key={i}
              initial={{ scale: 0, rotate: -30 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ delay: 0.55 + i * 0.08, type: "spring", stiffness: 300, damping: 12 }}
            >
              <FiStar size={18} className="thx-star" style={{ animationDelay: `${i * 0.15}s` }} />
            </Motion.span>
          ))}
        </Motion.div>

        <p className="thx-note">
          Your review is pending verification and is already on the site.
        </p>
      </div>
    </div>
  );
}
