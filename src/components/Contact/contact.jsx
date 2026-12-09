import { useEffect, useRef, useState } from "react";
import { checkRateLimit, recordSubmit, formatRetry } from "../../lib/rate-limit";
import { API_BASE, submitContact, isBackendConfigured } from "../../lib/api";
import { SwarmSection, SwarmBlock, SwarmText } from "../AgentSwarm";
import "./contact.css";

const WEB3FORMS_KEY = (import.meta.env.VITE_WEB3FORMS_KEY || "").trim();
const WEB3FORMS_ENDPOINT = "https://api.web3forms.com/submit";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const REQUEST_TIMEOUT_MS = 15000;

// The admin panel lives on the backend host. Derived from VITE_API_URL so no
// localhost URL is hardcoded and the link follows the deployed backend; the
// icon is omitted entirely when no backend is configured for this build.
const ADMIN_URL = API_BASE ? `${API_BASE}/admin` : "";

const SOCIALS = [
  {
    label: "Twitter",
    href: "https://twitter.com/moazzam35",
    path: "M23 3a10.9 10.9 0 01-3.14 1.53 4.48 4.48 0 00-7.86 3v1A10.66 10.66 0 013 4s-4 9 5 13a11.64 11.64 0 01-7 2c9 5 20 0 20-11.5a4.5 4.5 0 00-.08-.83A7.72 7.72 0 0023 3z",
  },
  {
    label: "GitHub",
    href: "https://github.com/moazzam35",
    path: "M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.17 6.839 9.49.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.463-1.11-1.463-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.578 9.578 0 0112 6.836c.85.004 1.705.114 2.504.336 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.578.688.48C19.137 20.167 22 16.418 22 12c0-5.523-4.477-10-10-10z",
  },
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/in/moazzam-pasha-9619783a9/",
    path: "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z",
  },
  {
    label: "Instagram",
    href: "https://www.instagram.com/no_one_live_there/",
    path: "M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z",
  },
  {
    label: "WhatsApp",
    href: "https://wa.me/+923081022824",
    path: "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z",
  },
  {
    label: "Gmail",
    href: "mailto:moazzampasha356@gmail.com",
    path: "M24 5.457v13.909c0 .904-.732 1.636-1.636 1.636h-3.819V11.73L12 16.64l-6.545-4.91v9.273H1.636A1.636 1.636 0 0 1 0 19.366V5.457c0-2.023 2.309-3.178 3.927-1.964L5.455 4.64 12 9.548l6.545-4.91 1.528-1.145C21.69 2.28 24 3.434 24 5.457z",
  },
];

export default function Footer() {
  const [formData, setFormData] = useState({ name: "", email: "", message: "" });
  const [honeypot, setHoneypot] = useState("");
  const [status, setStatus] = useState("idle");
  const [limitMsg, setLimitMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  // Guards a rapid second submit (Enter key / double click) that can fire
  // before React re-renders the disabled button.
  const inFlightRef = useRef(false);
  const statusTimerRef = useRef(null);

  useEffect(() => () => clearTimeout(statusTimerRef.current), []);

  const scheduleIdle = (delay) => {
    clearTimeout(statusTimerRef.current);
    statusTimerRef.current = setTimeout(() => setStatus("idle"), delay);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (inFlightRef.current) return;

    // Honeypot check: if filled, silently pretend success (bots only)
    if (honeypot) {
      setStatus("success");
      setFormData({ name: "", email: "", message: "" });
      scheduleIdle(4000);
      return;
    }

    const name = formData.name.trim();
    const email = formData.email.trim();
    const message = formData.message.trim();

    setErrorMsg("");
    if (!name || !email || !message) {
      setErrorMsg("Please fill in your name, email, and message.");
      setStatus("error");
      return;
    }
    if (!EMAIL_RE.test(email)) {
      setErrorMsg("Please enter a valid email address.");
      setStatus("error");
      return;
    }

    // Frontend rate limit — best-effort cooldown for a static site.
    const limit = checkRateLimit("contact");
    if (!limit.allowed) {
      setLimitMsg(`Too many messages. Please ${formatRetry(limit.retryAfterMs)}.`);
      setStatus("limited");
      scheduleIdle(6000);
      return;
    }

    inFlightRef.current = true;
    setStatus("sending");
    clearTimeout(statusTimerRef.current);

    // Web3Forms delivery. The key is inlined at build time, so a build made
    // without VITE_WEB3FORMS_KEY would otherwise POST access_key:"" and get
    // rejected with no useful message — refuse that here instead.
    const viaWeb3Forms = async () => {
      if (!WEB3FORMS_KEY) {
        return {
          success: false,
          error:
            "This build has no contact key, so your message was not sent. Please email moazzampasha356@gmail.com.",
        };
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const res = await fetch(WEB3FORMS_ENDPOINT, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            access_key: WEB3FORMS_KEY,
            name,
            email,
            message,
            // Explicit Reply-To so hitting Reply in the inbox answers the sender.
            replyto: email,
            subject: `New message from ${name} — Portfolio`,
            from_name: "Portfolio Contact Form",
            date: new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
            time: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
          }),
          signal: controller.signal,
        });
        const data = await res.json().catch(() => null);
        // Never report success unless Web3Forms itself confirms delivery.
        if (res.ok && data?.success) return { success: true };
        return {
          success: false,
          error:
            data?.message ||
            (res.status === 403
              ? "Web3Forms rejected the request. Check that VITE_WEB3FORMS_KEY is a valid access key."
              : `Sending failed (HTTP ${res.status}).`),
        };
      } catch (err) {
        return {
          success: false,
          error:
            err?.name === "AbortError"
              ? "The email service did not respond in time, so your message was not sent."
              : "Network error — could not reach the email service, so your message was not sent.",
        };
      } finally {
        clearTimeout(timer);
      }
    };

    let result;
    try {
      if (isBackendConfigured()) {
        result = await submitContact({
          name,
          email,
          message,
          website_hp: honeypot || undefined,
        });
        // A configured-but-unreachable backend must not eat the message: fall
        // back to Web3Forms so the mail still reaches the inbox.
        if (!result.success && WEB3FORMS_KEY) {
          result = await viaWeb3Forms();
        }
      } else {
        result = await viaWeb3Forms();
      }
    } catch {
      result = {
        success: false,
        error: "Network error — your message was not sent.",
      };
    } finally {
      inFlightRef.current = false;
    }

    if (result.success) {
      recordSubmit("contact");
      setStatus("success");
      setFormData({ name: "", email: "", message: "" });
      scheduleIdle(4000);
    } else {
      // Keep failures on screen until the next attempt — an error that vanishes
      // after a few seconds is indistinguishable from "nothing happened".
      setErrorMsg(result.error || "Your message could not be sent.");
      setStatus("error");
    }
  };

  const copyright = `© ${new Date().getFullYear()} Moazzam Pasha. All rights reserved.`;

  return (
    <SwarmSection name="contact" id="contact">
      <footer className="footer">
        <SwarmBlock
          id="contact-banner"
          section="contact"
          wave={0}
          order={0}
          kind="box"
        >
          <div className="footer-inner">
            <div className="footer-top">
              <div className="footer-info">
                <SwarmBlock
                  id="contact-heading"
                  section="contact"
                  wave={1}
                  order={0}
                  kind="text"
                  isHeading
                  fullText="Let's work together"
                >
                  <h3 className="footer-heading">
                    <SwarmText text="Let's work together" isHeading />
                  </h3>
                </SwarmBlock>

                <SwarmBlock
                  id="contact-sub"
                  section="contact"
                  wave={1}
                  order={1}
                  kind="text"
                  fullText="Tell me what you're building, the deadline, and what you need from me."
                >
                  <p className="footer-sub">
                    <SwarmText text="Tell me what you're building, the deadline, and what you need from me." />
                  </p>
                </SwarmBlock>

                {/* The email gets its own block so a cursor writes it letter by
                    letter instead of it appearing fully formed. */}
                <SwarmBlock
                  id="contact-email"
                  section="contact"
                  wave={2}
                  order={5}
                  kind="text"
                  fullText="moazzampasha356@gmail.com"
                >
                  <a href="mailto:moazzampasha356@gmail.com" className="footer-email">
                    <SwarmText text="moazzampasha356@gmail.com" />
                  </a>
                </SwarmBlock>
              </div>

              <SwarmBlock
                id="contact-form"
                section="contact"
                wave={1}
                order={2}
                kind="box"
              >
                <form className="footer-form" onSubmit={handleSubmit} aria-label="Contact form">
                  {/* Bot trap. This must stay a checkbox: browser autofill used
                      to fill the old hidden text field (named "website"), the
                      handler below then faked success and returned before any
                      request was sent, so real messages were silently lost.
                      Autofill never checks a checkbox. */}
                  <div aria-hidden="true" style={{ position: "absolute", left: "-9999px", opacity: 0 }} tabIndex={-1}>
                    <label htmlFor="website">Leave this unchecked</label>
                    <input
                      id="website"
                      name="website"
                      type="checkbox"
                      tabIndex={-1}
                      autoComplete="off"
                      checked={honeypot === "1"}
                      onChange={(e) => setHoneypot(e.target.checked ? "1" : "")}
                    />
                  </div>
                  <SwarmBlock
                    id="contact-field-name"
                    section="contact"
                    wave={2}
                    order={0}
                    kind="box"
                  >
                    <input
                      type="text"
                      name="name"
                      placeholder="Your Name"
                      required
                      maxLength={60}
                      aria-label="Your name"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    />
                  </SwarmBlock>
                  <SwarmBlock
                    id="contact-field-email"
                    section="contact"
                    wave={2}
                    order={1}
                    kind="box"
                  >
                    <input
                      type="email"
                      name="email"
                      placeholder="Your Email"
                      required
                      maxLength={120}
                      aria-label="Your email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    />
                  </SwarmBlock>
                  <SwarmBlock
                    id="contact-field-message"
                    section="contact"
                    wave={2}
                    order={2}
                    kind="box"
                  >
                    <textarea
                      name="message"
                      placeholder="Your Message"
                      rows={4}
                      required
                      maxLength={1000}
                      aria-label="Your message"
                      value={formData.message}
                      onChange={(e) =>
                        setFormData({ ...formData, message: e.target.value })
                      }
                    />
                  </SwarmBlock>
                  {status === "limited" && limitMsg && (
                    <span className="footer-limit" role="status">
                      {limitMsg}
                    </span>
                  )}
                  {status === "error" && errorMsg && (
                    <span className="footer-error" role="alert">
                      {errorMsg}
                    </span>
                  )}
                  <SwarmBlock
                    id="contact-submit"
                    section="contact"
                    wave={2}
                    order={3}
                    kind="box"
                  >
                    <button type="submit" className="footer-send" disabled={status === "sending" || status === "limited"}>
                      {status === "sending" && "Sending..."}
                      {status === "success" && "Message Sent!"}
                      {status === "error" && "Failed. Try again"}
                      {status === "limited" && "Too many messages"}
                      {status === "idle" && "Send Message"}
                    </button>
                  </SwarmBlock>
                </form>
              </SwarmBlock>
            </div>

            <div className="footer-bottom">
              <div className="social-links">
                {SOCIALS.map((s, i) => (
                  <SwarmBlock
                    key={s.label}
                    id={`contact-social-${i}`}
                    section="contact"
                    wave={2}
                    order={i}
                    kind="box"
                  >
                    <a
                      href={s.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="social-icon"
                      aria-label={s.label}
                    >
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                        <path d={s.path} />
                      </svg>
                    </a>
                  </SwarmBlock>
                ))}
                {ADMIN_URL && (
                  <SwarmBlock
                    id="contact-admin-link"
                    section="contact"
                    wave={2}
                    order={SOCIALS.length}
                    kind="box"
                  >
                    <a
                      href={ADMIN_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="social-icon"
                      aria-label="Admin panel"
                      title="Admin panel"
                    >
                      <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.735H5.81a1 1 0 0 1-.957-.735L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z" />
                        <path d="M5 21h14" />
                      </svg>
                    </a>
                  </SwarmBlock>
                )}
              </div>
              <SwarmBlock
                id="contact-copyright"
                section="contact"
                wave={2}
                order={20}
                kind="text"
                fullText={copyright}
              >
                <p className="footer-copy">
                  <SwarmText text={copyright} />
                </p>
              </SwarmBlock>
            </div>
          </div>
        </SwarmBlock>
      </footer>
    </SwarmSection>
  );
}
