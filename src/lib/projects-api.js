// Shared projects data layer — fetches real projects from the backend API.
// API base URL comes from VITE_API_URL (managed via src/lib/api.js).

import { fetchProjects as apiFetchProjects } from "./api";

/**
 * GET /api/public/projects — published projects ordered by sortOrder asc.
 *
 * Resolves to an array (possibly empty) when the API answers, or null when the
 * backend is unavailable. The public section keeps its bundled showcase only
 * for the null case: an empty array is a real, admin-controlled empty list and
 * must not silently repopulate the hardcoded projects.
 */
export async function fetchProjects() {
  try {
    const data = await apiFetchProjects();
    return Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}
