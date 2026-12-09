import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";

const Motion = motion;
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import ReviewCard from "./review-card";
import AddReviewModal from "./add-review-modal";
import ThanksOverlay from "./thanks-overlay";
import { fetchReviews, subscribeReviews } from "../../lib/reviews-api";
import { withDeveloperReview } from "../../lib/reviews-identity";
import { routeHref, navigate } from "../../lib/router";
import { SwarmSection, SwarmBlock, SwarmText } from "../AgentSwarm";
import {
  FiAlertCircle,
  FiPlus,
  FiStar,
  FiArrowRight,
  FiCheck,
} from "react-icons/fi";
import "./reviews.css";

gsap.registerPlugin(ScrollTrigger);

// Thresholds controlling layout & marquee behavior:
// 1..REVIEWS_FOR_MARQUEE: static responsive grid (no animation)
// (REVIEWS_FOR_MARQUEE + 1)..REVIEWS_FOR_TWO_ROWS: single marquee row
// > REVIEWS_FOR_TWO_ROWS: two alternating marquee rows in opposite directions
const REVIEWS_FOR_MARQUEE = 4;
const REVIEWS_FOR_TWO_ROWS = 8;

// Speed tuning (seconds per card-slot; higher = slower scroll).
// Row 2 runs at a slightly different duration factor so rows never align rigidly.
const MARQUEE_SECONDS_PER_CARD = 7;
const ROW_TWO_DURATION_FACTOR = 0.86;
// Minimum cards per half-track so even a 4–5 card row spans wide screens without gaps.
const MIN_CARDS_PER_HALF = 8;

const fadeUp = {
  hidden: { opacity: 0, y: 32 },
  visible: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.8, delay: (i % 8) * 0.1, ease: [0.34, 1.56, 0.64, 1] },
  }),
};

const stagger = {
  visible: { transition: { staggerChildren: 0.1 } },
};

/**
 * Fallback copy of the pinned developer review. The admin-panel review returned
 * by the API is preferred when present, so text edited there appears on the
 * site; this copy keeps the card available when the API is unreachable or the
 * review is not published yet.
 */
const DEV_REVIEW = {
  id: "review-dev-moazzam-pasha",
  name: "Moazzam Pasha",
  role: "Full-Stack Developer",
  company: "Independent",
  rating: 5,
  message:
    "Delivered our full-stack platform ahead of schedule. The code was clean, the architecture scaled without issues, and communication was clear throughout. A developer you can trust with the whole product, from database to deployment.",
  createdAt: "2026-02-14T10:00:00.000Z",
  isDeveloper: true,
};

function ReviewSkeleton() {
  return (
    <div className="rv-card rv-card--skeleton" aria-hidden="true">
      <div className="rv-skel-top" />
      <div className="rv-skel-line rv-skel-line--1" />
      <div className="rv-skel-line rv-skel-line--2" />
      <div className="rv-skel-line rv-skel-line--3" />
      <div className="rv-skel-sep" />
      <div className="rv-skel-footer">
        <div className="rv-skel-avatar" />
        <div className="rv-skel-who">
          <div className="rv-skel-name" />
          <div className="rv-skel-role" />
        </div>
      </div>
    </div>
  );
}

/**
 * Splits the list across one or two rows. Alternating keeps both rows a similar
 * length and avoids one row looking like a repeat of the other.
 */
function buildRows(list) {
  if (!Array.isArray(list) || list.length === 0) return [];
  if (list.length <= REVIEWS_FOR_TWO_ROWS) return [list];

  const first = [];
  const second = [];
  list.forEach((review, i) => {
    (i % 2 === 0 ? first : second).push(review);
  });
  return [first, second].filter((row) => row.length > 0);
}

export default function UseReviews() {
  const sectionRef = useRef(null);

  const [reviews, setReviews] = useState(() =>
    withDeveloperReview([], DEV_REVIEW)
  );
  const [status, setStatus] = useState("loading"); // loading | error | ready
  const [modalOpen, setModalOpen] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [showThanks, setShowThanks] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [pausedRow, setPausedRow] = useState(null);

  const load = useCallback(async (force = false) => {
    try {
      const data = await fetchReviews(force);
      setReviews(withDeveloperReview(data, DEV_REVIEW));
      setStatus("ready");
    } catch (err) {
      setStatus("error");
      setErrorMessage(err.message || "Failed to load reviews");
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    (async () => {
      try {
        const data = await fetchReviews();
        if (!ignore) {
          setReviews(withDeveloperReview(data, DEV_REVIEW));
          setStatus("ready");
        }
      } catch (err) {
        if (!ignore) {
          setStatus("error");
          setErrorMessage(err.message || "Failed to load reviews");
        }
      }
    })();
    return () => {
      ignore = true;
    };
  }, []);

  // The /reviews page can submit a review while this section is still mounted
  // (hidden). Subscribing keeps the main section on the same persisted list
  // instead of showing whatever it fetched at mount.
  useEffect(() => {
    return subscribeReviews((data) => {
      setReviews((prev) => {
        const highlighted = new Set(
          (Array.isArray(prev) ? prev : [])
            .filter((review) => review.isHighlighted)
            .map((review) => String(review.id))
        );
        return withDeveloperReview(data, DEV_REVIEW).map((review) =>
          highlighted.has(String(review.id))
            ? { ...review, isHighlighted: true }
            : review
        );
      });
      setStatus("ready");
    });
  }, []);

  // Revalidate against the database when the tab becomes visible again, so a
  // backend restart or a review approved elsewhere is reflected without a
  // hard reload.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") load(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  const shouldAnimate = reviews.length > REVIEWS_FOR_MARQUEE;
  const rows = buildRows(reviews);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from(".rv-sec-label", {
        scrollTrigger: { trigger: ".rv-sec-label", start: "top 85%" },
        opacity: 0,
        x: -20,
        duration: 0.6,
      });
      gsap.from(".rv-sec-heading", {
        scrollTrigger: { trigger: ".rv-sec-heading", start: "top 85%" },
        opacity: 0,
        y: 20,
        duration: 0.7,
        delay: 0.15,
      });
      gsap.from(".rv-sec-desc", {
        scrollTrigger: { trigger: ".rv-sec-desc", start: "top 85%" },
        opacity: 0,
        y: 16,
        duration: 0.6,
        delay: 0.3,
      });
    }, sectionRef);
    return () => ctx.revert();
  }, []);

  // Instantly appends the saved review to state so it appears immediately at the front
  function handleReviewSuccess(savedReview, statusInfo) {
    setModalOpen(false);
    if (savedReview) {
      setReviews((prev) => {
        const withoutSaved = (Array.isArray(prev) ? prev : []).filter(
          (r) => String(r.id) !== String(savedReview.id) && r.id !== DEV_REVIEW.id
        );
        return withDeveloperReview(
          [{ ...savedReview, isHighlighted: true }, ...withoutSaved],
          DEV_REVIEW
        );
      });
      setStatus("ready");
      // `showThanks` was never set, so the existing celebration overlay was
      // unreachable dead code. Show it after a real successful submission.
      setShowThanks(true);
      setSuccessMsg("Thanks for your review! It's pending verification.");

      // Fade highlight after about 4 seconds per design spec
      setTimeout(() => {
        setReviews((prev) =>
          prev.map((r) =>
            r.id === savedReview.id ? { ...r, isHighlighted: false } : r
          )
        );
      }, 4000);

      setTimeout(() => setSuccessMsg(""), 4500);

      if (sectionRef.current) {
        sectionRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    } else if (statusInfo?.code === "REVIEW_ALREADY_EXISTS") {
      setStatus("ready");
      setSuccessMsg("You've already submitted a review. Thank you for your feedback!");
      setTimeout(() => setSuccessMsg(""), 5000);
    } else if (!savedReview) {
      load(true);
    }
  }

  // Compute UI state
  const hasReviews = reviews.length > 0;
  const avgRating = hasReviews
    ? (reviews.reduce((s, r) => s + (r.rating ?? 0), 0) / reviews.length).toFixed(1)
    : "--";
  const total = hasReviews ? `${reviews.length}` : "--";
  const pct5 = hasReviews
    ? `${Math.round(
        (reviews.filter((r) => r.rating === 5).length / reviews.length) * 100
      )}%`
    : "--";
  const statSource = hasReviews ? "From real reviews" : "No data yet";

  // The pinned developer review survives a failed fetch, so an API error is
  // a banner above the cards instead of replacing them.
  const errorBanner =
    status === "error" ? (
      <div className="rv-state" role="alert">
        <div className="rv-state-row">
          <FiAlertCircle size={18} className="rv-state-err-icon" />
          <span>{errorMessage || "Couldn't load all reviews right now."}</span>
        </div>
        <button
          type="button"
          className="rv-btn rv-btn-outline"
          onClick={() => {
            setStatus("loading");
            load(true);
          }}
        >
          Try Again
        </button>
      </div>
    ) : null;

  // Determine which content to render
  let content;
  if (status === "loading" && reviews.length <= 1) {
    content = (
      <div className="rv-carousel-wrap">
        <div className="rv-fade-left" />
        <div className="rv-fade-right" />
        <div className="rv-set rv-set--skeletons" role="status" aria-label="Loading reviews">
          <ReviewSkeleton />
          <ReviewSkeleton />
          <ReviewSkeleton />
        </div>
      </div>
    );
  } else if (!hasReviews) {
    content = (
      <div className="rv-state">
        <p className="rv-empty-title">No reviews yet.</p>
        <p className="rv-empty-sub">Be the first to leave a review.</p>
        <button
          type="button"
          className="rv-btn rv-btn-primary"
          onClick={() => setModalOpen(true)}
        >
          <FiPlus size={14} />Write the first review
        </button>
      </div>
    );
  } else if (shouldAnimate && rows.length > 0) {
    content = (
      <div className="rv-marquee-wrap">
        <SwarmBlock
          id="reviews-cards"
          section="reviews"
          wave={1}
          order={0}
          kind="box"
        >
          <div
            className={`rv-marquee${rows.length > 1 ? " rv-marquee--two" : ""}`}
          >
            {rows.map((row, rowIndex) => {
              const isReverse = rowIndex === 1;
              const copiesPerHalf = Math.max(
                1,
                Math.ceil(MIN_CARDS_PER_HALF / row.length)
              );
              const totalCopies = copiesPerHalf * 2;
              const baseDuration =
                row.length * copiesPerHalf * MARQUEE_SECONDS_PER_CARD;
              const durationSeconds = Number(
                (isReverse
                  ? baseDuration * ROW_TWO_DURATION_FACTOR
                  : baseDuration
                ).toFixed(2)
              );

              return (
                <div
                  className={`rv-marquee-row${
                    isReverse ? " rv-marquee-row--reverse" : ""
                  }`}
                  key={`row-${rowIndex}`}
                  data-touch-paused={pausedRow === rowIndex ? "true" : undefined}
                  onTouchStart={() => setPausedRow(rowIndex)}
                  onTouchEnd={() =>
                    setPausedRow((prev) => (prev === rowIndex ? null : prev))
                  }
                  onTouchCancel={() =>
                    setPausedRow((prev) => (prev === rowIndex ? null : prev))
                  }
                >
                  <div
                    className="rv-track"
                    style={{ "--rv-marquee-duration": `${durationSeconds}s` }}
                  >
                    {Array.from({ length: totalCopies }).map((_, copyIndex) => {
                      const isDuplicate = copyIndex > 0;
                      return (
                        <div
                          className={`rv-set${
                            isDuplicate ? " rv-set--clone" : ""
                          }`}
                          key={`set-${copyIndex}`}
                          aria-hidden={isDuplicate || undefined}
                          inert={isDuplicate || undefined}
                        >
                          {row.map((review, i) => (
                            <ReviewCard
                              key={`${copyIndex}-${review.id}-${i}`}
                              review={review}
                              index={i % 6}
                              isHighlighted={
                                !isDuplicate && Boolean(review.isHighlighted)
                              }
                              isDuplicate={isDuplicate}
                            />
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </SwarmBlock>
      </div>
    );
  } else {
    // Four or fewer reviews: no scroll animation — cards sit in a static,
    // centred row (they wrap on narrow screens).
    content = (
      <div className="rv-static-grid">
        {reviews.map((r, i) => (
          <SwarmBlock
            key={r.id}
            id={`review-card-${r.id || i}`}
            section="reviews"
            wave={1}
            order={i}
            kind="box"
          >
            <ReviewCard
              review={r}
              index={i}
              isHighlighted={Boolean(r.isHighlighted)}
            />
          </SwarmBlock>
        ))}
      </div>
    );
  }

  return (
    <SwarmSection name="reviews" id="reviews" isLoaded={status !== "loading"}>
      <section className="rv-section" ref={sectionRef}>
        <div className="rv-inner">
          {/* ── Header ── */}
          <div className="rv-header">
            <SwarmBlock
              id="reviews-label"
              section="reviews"
              wave={0}
              order={0}
              kind="text"
              fullText="Reviews"
            >
              <div className="rv-sec-label">
                <FiStar size={14} />
                <SwarmText text="Reviews" />
              </div>
            </SwarmBlock>

            <SwarmBlock
              id="reviews-heading"
              section="reviews"
              wave={0}
              order={1}
              kind="text"
              isHeading
              fullText="What people wrote"
            >
              <h2 className="rv-sec-heading">
                <SwarmText text="What people wrote" isHeading />
              </h2>
            </SwarmBlock>

            <SwarmBlock
              id="reviews-desc"
              section="reviews"
              wave={0}
              order={2}
              kind="text"
              fullText="Notes from people I've worked with. New reviews are checked before they appear."
            >
              <p className="rv-sec-desc">
                <SwarmText text="Notes from people I've worked with. New reviews are checked before they appear." />
              </p>
            </SwarmBlock>
          </div>

          {/* ── Action buttons ── */}
          <div className="rv-actions">
            <SwarmBlock
              id="reviews-add-btn"
              section="reviews"
              wave={2}
              order={0}
              kind="box"
            >
              <button
                type="button"
                className="rv-btn rv-btn-primary"
                onClick={() => setModalOpen(true)}
              >
                <FiPlus size={14} />Add Review
              </button>
            </SwarmBlock>
            <SwarmBlock
              id="reviews-all-link"
              section="reviews"
              wave={2}
              order={1}
              kind="box"
            >
              <a
                href={routeHref("reviews")}
                className="rv-btn rv-btn-outline rv-btn-arrow"
                onClick={(e) => {
                  if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                    e.preventDefault();
                    navigate("reviews");
                  }
                }}
              >
                See All Reviews
                <FiArrowRight size={14} />
              </a>
            </SwarmBlock>
          </div>

          {successMsg && (
            <div className="rv-toast-notice" role="status" aria-live="polite">
              <span className="rv-toast-dot" />
              <FiCheck className="rv-toast-check" size={16} />
              <span>{successMsg}</span>
            </div>
          )}

          {errorBanner}

          {content}

          {/* ── Bottom stats (computed from real data) ── */}
          {hasReviews && (
            <Motion.div
              className="rv-bottom-stats"
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, margin: "-60px" }}
              variants={stagger}
            >
              {[
                { num: avgRating, label: "Average Rating" },
                { num: total, label: "Total Reviews" },
                { num: pct5, label: "5-Star Rate" },
              ].map((s) => (
                <Motion.div
                  key={s.label}
                  className="rv-bottom-stat"
                  variants={fadeUp}
                >
                  <div className="rv-bottom-num">{s.num}</div>
                  <div className="rv-bottom-label">{s.label}</div>
                  <div className="rv-bottom-sub">{statSource}</div>
                </Motion.div>
              ))}
            </Motion.div>
          )}

          <AddReviewModal
            open={modalOpen}
            onClose={() => setModalOpen(false)}
            onSuccess={handleReviewSuccess}
          />

          {showThanks && (
            <ThanksOverlay
              duration={3000}
              onDone={() => setShowThanks(false)}
            />
          )}
        </div>
      </section>
    </SwarmSection>
  );
}
