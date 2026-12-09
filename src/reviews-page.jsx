import { useEffect, useState } from "react";
import { FiStar, FiPlus, FiArrowLeft, FiAlertCircle, FiCheck } from "react-icons/fi";
import ReviewCard, { Stars } from "./components/Reviews/review-card";
import AddReviewModal from "./components/Reviews/add-review-modal";
import ThanksOverlay from "./components/Reviews/thanks-overlay";
import { fetchReviews, subscribeReviews } from "./lib/reviews-api";
import { isDeveloperReview } from "./lib/reviews-identity";
import { routeHref, navigate } from "./lib/router";
import "./components/Reviews/reviews.css";
import "./components/Reviews/add-review.css";
import "./reviews-page.css";

// The admin/developer review is a normal public review; keep its Developer tag
// even when the API only exposes the owner identity rather than a flag.
function normalizeReviews(data) {
  return (Array.isArray(data) ? data : []).map((review) =>
    isDeveloperReview(review) ? { ...review, isDeveloper: true } : review
  );
}

export default function AllReviewsPage() {
  const [reviews, setReviews] = useState([]);
  const [status, setStatus] = useState("loading");
  const [modalOpen, setModalOpen] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [showThanks, setShowThanks] = useState(false);

  useEffect(() => {
    document.title = "Reviews | Moazzam";
  }, []);

  async function load(force = false) {
    try {
      const data = await fetchReviews(force);
      setReviews(normalizeReviews(data));
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }

  useEffect(() => {
    let ignore = false;
    (async () => {
      try {
        const data = await fetchReviews();
        if (!ignore) {
          setReviews(normalizeReviews(data));
          setStatus("ready");
        }
      } catch {
        if (!ignore) {
          setStatus("error");
        }
      }
    })();
    return () => {
      ignore = true;
    };
  }, []);

  // Keep this page on the same persisted list as the main section: a review
  // submitted on either view is published through the shared cache and lands
  // here without a reload.
  useEffect(() => {
    return subscribeReviews((data) => {
      setReviews((prev) => {
        const highlighted = new Set(
          (Array.isArray(prev) ? prev : [])
            .filter((review) => review.isHighlighted)
            .map((review) => String(review.id))
        );
        return normalizeReviews(data).map((review) =>
          highlighted.has(String(review.id))
            ? { ...review, isHighlighted: true }
            : review
        );
      });
      setStatus("ready");
    });
  }, []);

  // Called by the modal right after the API accepts the review.
  // Instantly appends the saved review (no refetch wait) and shows
  // the fullscreen thank-you overlay for ~3s.
  function handleReviewSuccess(savedReview) {
    setModalOpen(false);
    if (savedReview && savedReview.id) {
      setReviews((prev) => {
        const withoutSaved = (Array.isArray(prev) ? prev : []).filter(
          (r) => String(r.id) !== String(savedReview.id)
        );
        return [{ ...savedReview, isHighlighted: true }, ...withoutSaved];
      });
      setStatus("ready");
      // The overlay was rendered but never triggered — wire it to a real save.
      setShowThanks(true);
      setSuccessMsg("Thanks for your review! It's pending verification.");
      setTimeout(() => setSuccessMsg(""), 4500);
    } else {
      load(true);
    }
  }

  const hasReviews = reviews.length > 0;
  const avg = hasReviews
    ? (reviews.reduce((s, r) => s + (r.rating ?? 0), 0) / reviews.length).toFixed(1)
    : null;
  const fiveStarPct = hasReviews
    ? Math.round((reviews.filter((r) => (r.rating ?? 0) === 5).length / reviews.length) * 100)
    : 0;

  return (
    <section className="rv-section rv-all-page">
      <div className="rv-glow-1" />
      <div className="rv-glow-2" />

      <div className="rv-inner">
        <a
          href={routeHref("home")}
          className="rv-btn rv-btn-outline rv-back"
          onClick={(e) => {
            if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
              e.preventDefault();
              navigate("home");
            }
          }}
        >
          <FiArrowLeft size={14} />
          Back to Portfolio
        </a>

        <div className="rv-header arv-hero">
          <div className="rv-sec-label">
            <FiStar size={14} />
            <span>Reviews</span>
          </div>
          <h2 className="rv-sec-heading">
            All <span className="rv-accent">Reviews</span>
          </h2>
          <p className="rv-sec-desc">
            Every published review, newest first.
          </p>
        </div>

        {hasReviews && (
          <div className="arv-stats">
            <div className="arv-stat">
              <div className="arv-stat-top">
                <span className="arv-stat-num">{avg}</span>
                <Stars count={Math.round(Number(avg))} size={13} />
              </div>
              <span className="arv-stat-label">Average rating</span>
            </div>
            <div className="arv-stat">
              <span className="arv-stat-num">
                {String(reviews.length).padStart(2, "0")}
              </span>
              <span className="arv-stat-label">
                Review{reviews.length !== 1 ? "s" : ""} collected
              </span>
            </div>
            <div className="arv-stat">
              <span className="arv-stat-num">{fiveStarPct}%</span>
              <span className="arv-stat-label">Five-star rate</span>
            </div>
          </div>
        )}

        <div className="arv-toolbar">
          <span className="arv-toolbar-meta">Newest first</span>
          <div className="rv-actions">
            <button
              type="button"
              className="rv-btn rv-btn-primary"
              onClick={() => setModalOpen(true)}
            >
              <FiPlus size={14} />
              Add Review
            </button>
          </div>
        </div>

        {successMsg && (
          <div className="rv-toast-notice" role="status" aria-live="polite">
            <span className="rv-toast-dot" />
            <FiCheck className="rv-toast-check" size={16} />
            <span>{successMsg}</span>
          </div>
        )}

        {status === "loading" ? (
          <div className="rv-state">
            <div className="rv-state-row">
              <span className="rv-spinner" aria-hidden="true" />
              <span>Loading reviews…</span>
            </div>
          </div>
        ) : status === "error" ? (
          <div className="rv-state">
            <div className="rv-state-row">
              <FiAlertCircle size={18} className="rv-state-err-icon" />
              <span>Couldn&apos;t load reviews right now.</span>
            </div>
            <button type="button" className="rv-btn rv-btn-outline" onClick={load}>
              Try Again
            </button>
          </div>
        ) : !hasReviews ? (
          <div className="rv-state">
            <p className="rv-empty-title">No reviews yet.</p>
            <p className="rv-empty-sub">Be the first to leave a review.</p>
            <button
              type="button"
              className="rv-btn rv-btn-primary"
              onClick={() => setModalOpen(true)}
            >
              <FiPlus size={14} />
              Write the first review
            </button>
          </div>
        ) : (
          <div className="rv-all-grid">
            {reviews.map((r, i) => (
              <ReviewCard key={r.id} review={r} index={i % 6} />
            ))}
          </div>
        )}
      </div>

      <AddReviewModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSuccess={handleReviewSuccess}
      />

      {showThanks && (
        <ThanksOverlay
          duration={3000}
          onDone={() => {
            setShowThanks(false);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      )}
    </section>
  );
}
