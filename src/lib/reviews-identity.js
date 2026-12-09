// Review identity helpers.
//
// The developer/admin review is managed in the backend admin panel. The public
// reviews endpoint already returns published reviews, so the site reads that
// copy instead of always rendering the bundled text. The fallback object is
// only used when the review is missing from the API or the API is unavailable.
// No backend or API contract changes are involved.

export const DEVELOPER_NAME = "Moazzam Pasha";

const DEVELOPER_NAME_KEY = DEVELOPER_NAME.toLowerCase();

function isTruthyFlag(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== "string") return false;
  return ["true", "1", "yes", "developer", "admin"].includes(
    value.trim().toLowerCase()
  );
}

function nameKey(value) {
  return String(value || "").replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * True when a review is the pinned developer review. Accepts the flags an
 * admin panel may expose and falls back to the owner's review identity.
 */
export function isDeveloperReview(review) {
  if (!review) return false;
  if (isTruthyFlag(review.isDeveloper) || isTruthyFlag(review.isAdmin)) {
    return true;
  }
  return nameKey(review.name) === DEVELOPER_NAME_KEY;
}

/**
 * Pins the developer review first and removes duplicate copies of it.
 *
 * When the API returns the admin-panel record, its editable content (message,
 * rating, id) is used, so text changes made in the admin panel show up here.
 * Identity and the Developer tag always come from the provided fallback.
 */
export function withDeveloperReview(list, fallback) {
  const all = Array.isArray(list) ? list : [];
  if (!fallback) return all;

  const devRecord = all.find(isDeveloperReview);
  const pinned = devRecord
    ? {
        ...fallback,
        ...devRecord,
        name: fallback.name,
        role: fallback.role,
        company: fallback.company,
        message: String(devRecord.message || "").trim() || fallback.message,
        isDeveloper: true,
      }
    : fallback;

  const rest = all.filter(
    (review) =>
      !isDeveloperReview(review) &&
      String(review?.id) !== String(fallback.id)
  );
  const highlighted = rest.filter((review) => review.isHighlighted);
  const normal = rest.filter((review) => !review.isHighlighted);

  return highlighted.length > 0
    ? [...highlighted, pinned, ...normal]
    : [pinned, ...normal];
}
