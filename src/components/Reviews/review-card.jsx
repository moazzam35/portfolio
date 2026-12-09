import { SwarmBlock, SwarmText } from "../AgentSwarm";

/**
 * Deterministically picks a flat avatar tone from the reviewer's name, so the
 * same person always gets the same monogram ground. Solid colours only.
 */
function getAvatarGradient(name = "") {
  const tones = ["#2a251f", "#33291f", "#2c2b22", "#312622", "#272b29"];
  let hash = 0;
  const str = String(name || "").trim().toLowerCase();
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  const idx = Math.abs(hash) % tones.length;
  return tones[idx];
}

/**
 * Extracts 1-2 clean uppercase initials from a full name.
 */
function getInitials(name = "") {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "A";
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Verification state of a review.
 *
 * A review submitted from the site is stored by the backend and needs an admin
 * to verify it before it becomes a "Verified client". The public review payload
 * does not carry a verification field yet, so accept the usual shapes and treat
 * a missing/unrecognised value as PENDING instead of claiming a verification the
 * backend never granted (that fallback was why every fresh review said
 * "Verified client"). When the API starts returning the flag, no other change
 * is needed here.
 */
function getReviewVerification(review) {
  if (!review) return "pending";
  if (review.isDeveloper) return "developer";

  const raw =
    review.verified ??
    review.isVerified ??
    review.approved ??
    review.status;

  if (raw === true || raw === 1) return "verified";
  if (raw === false || raw === 0) return "pending";
  if (typeof raw === "string") {
    const value = raw.trim().toLowerCase();
    if (["verified", "approved", "published", "live", "true", "1"].includes(value)) {
      return "verified";
    }
    if (["pending", "unverified", "awaiting", "review", "false", "0"].includes(value)) {
      return "pending";
    }
  }
  return "pending";
}

const VERIFICATION_LABEL = {
  developer: "Developer",
  verified: "Verified client",
  pending: "Pending",
};

export function Stars({ count = 0, size = 15 }) {
  const validRating = Math.max(0, Math.min(5, Math.round(count)));
  return (
    <div
      className="rv-stars"
      role="img"
      aria-label={`${validRating} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <svg
          key={i}
          width={size}
          height={size}
          viewBox="0 0 24 24"
          className={i <= validRating ? "rv-star-fill" : "rv-star-empty"}
          fill={i <= validRating ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      ))}
    </div>
  );
}

export default function ReviewCard({
  review,
  index = 0,
  isHighlighted = false,
  isDuplicate = false,
}) {
  const name = review.name || "Anonymous";
  const initials = getInitials(name);
  const avatarBg = getAvatarGradient(name);
  const rating = Math.max(0, Math.min(5, review.rating ?? 5));

  const verification = getReviewVerification(review);
  const statusLabel = VERIFICATION_LABEL[verification];
  // The verification state is its own pill, so the footer never falls back to
  // the misleading "Verified client" role text.
  const roleText =
    [review.role, review.company].filter(Boolean).join(" · ") ||
    (verification === "developer" ? "Full-Stack Developer" : "");
  const statusTitle =
    verification === "pending" ? "Waiting for admin verification" : statusLabel;

  return (
    <article
      tabIndex={isDuplicate ? -1 : 0}
      className={`rv-card ${isHighlighted ? "rv-card--highlighted" : ""}`}
      aria-label={`Review by ${name}`}
    >
      {/* ── Top row: rating + verification ── */}
      <div className="rv-card-top">
        <Stars count={rating} size={15} />
        <div className="rv-card-meta-right">
          {isHighlighted && <span className="rv-card-badge-new">NEW</span>}
          <span
            className={`rv-card-status rv-card-status--${verification}`}
            title={statusTitle}
          >
            {statusLabel}
          </span>
        </div>
      </div>

      {/* ── Review text: main hero focus, clamped by the card CSS ── */}
      <SwarmBlock
        id={`review-card-${review.id}-msg`}
        section="reviews"
        wave={2}
        order={index}
        kind="text"
        fullText={review.message}
      >
        <blockquote className="rv-card-text" title={review.message}>
          <SwarmText text={review.message} />
        </blockquote>
      </SwarmBlock>

      {/* ── Subtle separator line ── */}
      <div className="rv-card-sep" aria-hidden="true" />

      {/* ── Footer: Avatar (initials), Name, Role ── */}
      <footer className="rv-card-footer">
        <div className="rv-card-author">
          <div
            className="rv-card-avatar"
            style={{ background: avatarBg }}
            aria-hidden="true"
          >
            <span>{initials}</span>
          </div>
          <div className="rv-card-who">
            {/* The verification pill in the top row already says "Developer",
                so the name keeps the full width instead of being squeezed by a
                second badge and truncated. */}
            <div className="rv-card-name">
              <span>{name}</span>
            </div>
            {roleText ? (
              <div className="rv-card-role" title={roleText}>
                {roleText}
              </div>
            ) : null}
          </div>
        </div>
      </footer>
    </article>
  );
}
