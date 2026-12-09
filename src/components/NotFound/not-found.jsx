import { useEffect } from "react";
import { FiArrowLeft, FiHome, FiAlertTriangle } from "react-icons/fi";
import { routeHref, navigate } from "../../lib/router";
import "./not-found.css";

export default function NotFound() {
  useEffect(() => {
    document.title = "Page Not Found | Moazzam";
  }, []);

  return (
    <section className="nf-section">
      <div className="nf-inner">
        <p className="nf-code">
          4<span className="nf-code-accent">0</span>4
        </p>
        <div className="nf-label">
          <FiAlertTriangle size={14} />
          <span>Error</span>
        </div>
        <h1 className="nf-heading">This page isn&apos;t here.</h1>
        <p className="nf-sub">
          The link may be old, or the address may have a typo.
        </p>
        <div className="nf-actions">
          <a
            href={routeHref("home")}
            className="nf-btn nf-btn-primary"
            onClick={(e) => {
              if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                e.preventDefault();
                navigate("home");
              }
            }}
          >
            <FiHome size={15} />
            Back to Home
          </a>
          <a
            href={routeHref("reviews")}
            className="nf-btn nf-btn-outline"
            onClick={(e) => {
              if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                e.preventDefault();
                navigate("reviews");
              }
            }}
          >
            <FiArrowLeft size={15} />
            See Reviews
          </a>
        </div>
        <div className="nf-footer">
          &#169; {new Date().getFullYear()} Moazzam Pasha
        </div>
      </div>
    </section>
  );
}
