import { useEffect, useRef, useState } from "react";
import { FiStar, FiX } from "react-icons/fi";
import { submitReview } from "../../lib/reviews-api";
import { checkRateLimit, recordSubmit, formatRetry } from "../../lib/rate-limit";
import "./add-review.css";
import { newReviewVisitorId } from "../../lib/visitor-id";
import { SwarmBlock } from "../AgentSwarm";

const LIMITS = { name: 60, message: 1000 };

function StarPicker({ value, onChange }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;

  const handleKeyDown = (e, n) => {
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = Math.min(5, (value || n) + 1);
      onChange(next);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      const prev = Math.max(1, (value || n) - 1);
      onChange(prev);
    }
  };

  return (
    <div className="arv-stars" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => {
        const isSelected = value === n;
        const isCurrentFocus = value ? isSelected : n === 1;
        return (
          <button
            key={n}
            type="button"
            role="radio"
            tabIndex={isCurrentFocus ? 0 : -1}
            aria-checked={isSelected}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            className={`arv-star-btn ${n <= shown ? "filled" : ""}`}
            onMouseEnter={() => setHover(n)}
            onMouseLeave={() => setHover(0)}
            onClick={() => onChange(n)}
            onKeyDown={(e) => handleKeyDown(e, n)}
          >
            <FiStar size={20} />
          </button>
        );
      })}
    </div>
  );
}

export default function AddReviewModal({ open, onClose, onSuccess }) {
  const modalRef = useRef(null);
  const [form, setForm] = useState({ name: "", rating: 0, message: "" });
  const [honeypot, setHoneypot] = useState("");
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rateInfo, setRateInfo] = useState(() => checkRateLimit("review"));

  // Reset the form whenever the modal opens
  useEffect(() => {
    if (open) {
      setForm({ name: "", rating: 0, message: "" });
      setHoneypot("");
      setErrors({});
      setServerError("");
      setBusy(false);
      setRateInfo(checkRateLimit("review"));
      document.body.style.overflow = "hidden";

      // Focus the name input automatically
      const timer = setTimeout(() => {
        const firstInput = modalRef.current?.querySelector("input:not([tabindex='-1'])");
        firstInput?.focus();
      }, 50);
      return () => {
        clearTimeout(timer);
        document.body.style.overflow = "";
      };
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  // Close on Escape & trap focus
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key === "Tab" && modalRef.current) {
        const focusables = modalRef.current.querySelectorAll(
          'button, [href], input:not([tabindex="-1"]), select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  function validate() {
    const errs = {};
    if (!form.name.trim()) errs.name = "Name is required.";
    else if (form.name.trim().length > LIMITS.name) errs.name = `Max ${LIMITS.name} characters.`;
    if (!form.rating) errs.rating = "Please select a rating.";
    const msg = form.message.trim();
    if (!msg) errs.message = "Review message is required.";
    else if (msg.length > LIMITS.message) errs.message = `Max ${LIMITS.message} characters.`;
    return errs;
  }

  function set(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  const canSubmit = Boolean(
    form.name.trim() &&
    form.rating &&
    form.message.trim() &&
    !busy
  );

  async function handleSubmit(e) {
    e.preventDefault();
    setServerError("");

    // Frontend rate limit — cooldown check
    const limit = checkRateLimit("review");
    if (!limit.allowed) {
      setServerError(`Too many reviews submitted. Please ${formatRetry(limit.retryAfterMs)}.`);
      return;
    }

    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length > 0 || busy) return;

    setBusy(true);

    try {
      const visitorId = newReviewVisitorId();
      const result = await submitReview({
        name: form.name.trim(),
        rating: form.rating,
        message: form.message.trim(),
        visitorId,
        website_hp: honeypot.trim() || undefined,
      });

      const savedReview = result?.review || (result?.id ? result : null);
      if (!savedReview || !savedReview.id) {
        throw new Error(
          "The server did not confirm that your review was saved. Please try again in a moment."
        );
      }

      recordSubmit("review");
      onSuccess(savedReview, { code: "OK" });
      onClose();
    } catch (err) {
      setServerError(err.message || "Failed to save review. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="arv-overlay" onClick={onClose} role="presentation">
      <div
        ref={modalRef}
        className="arv-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="arv-title"
        onClick={(e) => e.stopPropagation()}
      >
        <button className="arv-close" onClick={onClose} aria-label="Close dialog">
          <FiX size={18} />
        </button>

        <div className="arv-label">
          <FiStar size={12} />
          <span>Your Feedback</span>
        </div>
        <h3 id="arv-title" className="arv-title">
          Leave a <span className="arv-accent">Review</span>
        </h3>
        <p className="arv-sub">
          It will show as <strong>Pending</strong> until it is verified.
        </p>

        {!rateInfo.allowed ? (
          <div className="arv-alert" role="status">
            You&apos;ve reached the review limit for now — please {formatRetry(rateInfo.retryAfterMs)}.
          </div>
        ) : (
          rateInfo.remaining <= 1 && (
            <p className="arv-sub arv-limit-note">
              {rateInfo.remaining} review{rateInfo.remaining !== 1 ? "s" : ""} left in this session (limit 3 per 10 min).
            </p>
          )
        )}

        <form onSubmit={handleSubmit} noValidate>
          {/* Bot trap. This must stay a checkbox: browser/password-manager
              autofill used to fill the old hidden text field (it was labelled
              "Website"), the API treated that as spam and returned a fake
              review with id 0, and the modal reported "The server did not
              confirm that your review was saved." Autofill never checks it. */}
          <div
            style={{
              position: "absolute",
              width: 1,
              height: 1,
              padding: 0,
              margin: -1,
              overflow: "hidden",
              clip: "rect(0, 0, 0, 0)",
              whiteSpace: "nowrap",
              border: 0,
            }}
            aria-hidden="true"
          >
            <label htmlFor="arv-website-hp">Leave this unchecked</label>
            <input
              id="arv-website-hp"
              type="checkbox"
              name="website_hp"
              tabIndex={-1}
              autoComplete="off"
              checked={honeypot === "1"}
              onChange={(e) => setHoneypot(e.target.checked ? "1" : "")}
            />
          </div>

          <div className="arv-row">
            <div className="arv-field">
              <label htmlFor="arv-name">
                Name <span className="arv-req">*</span>
              </label>
              <SwarmBlock
                id="review-field-name"
                section="reviews"
                wave={2}
                order={0}
                kind="box"
                initialVisible
              >
                <input
                  id="arv-name"
                  type="text"
                  maxLength={LIMITS.name}
                  value={form.name}
                  onChange={(e) => set("name", e.target.value)}
                  placeholder="Your name"
                />
              </SwarmBlock>
              {errors.name && <span className="arv-err">{errors.name}</span>}
            </div>

            <div className="arv-field">
              <label htmlFor="arv-rating">
                Rating <span className="arv-req">*</span>
              </label>
              <StarPicker value={form.rating} onChange={(n) => set("rating", n)} />
              {errors.rating && <span className="arv-err">{errors.rating}</span>}
            </div>
          </div>

          <div className="arv-field">
            <div className="arv-field-header">
              <label htmlFor="arv-message">
                Review <span className="arv-req">*</span>
              </label>
              <span className="arv-char-count">{form.message.length} / {LIMITS.message}</span>
            </div>
            <SwarmBlock
              id="review-field-message"
              section="reviews"
              wave={2}
              order={4}
              kind="box"
              initialVisible
            >
              <textarea
                id="arv-message"
                rows={4}
                maxLength={LIMITS.message}
                value={form.message}
                onChange={(e) => set("message", e.target.value)}
                placeholder="How was your experience working together?"
              />
            </SwarmBlock>
            {errors.message && <span className="arv-err">{errors.message}</span>}
          </div>

          {serverError && (
            <div className="arv-alert" role="alert">
              {serverError}
            </div>
          )}

          <button type="submit" className="arv-submit" disabled={!canSubmit}>
            {busy ? (
              <>
                <span className="arv-spinner" aria-hidden="true" />
                <span>Submitting…</span>
              </>
            ) : (
              "Submit Review"
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
