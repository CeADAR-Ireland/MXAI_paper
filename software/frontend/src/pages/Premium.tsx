import { useState } from "react";

const STEPS = [
  {
    number: "01",
    actor: "You",
    title: "Request access",
    description:
      "Complete the Google Form to request access to the MXAI Premium Service.",
  },
  {
    number: "02",
    actor: "ceADAR team",
    title: "Request review",
    description:
      "The ceADAR team reviews your request and contacts you to discuss the service agreement. Access conditions are evaluated and agreed together.",
  },
  {
    number: "03",
    actor: "ceADAR team",
    title: "Receive your credentials",
    description:
      "Once the agreement is finalized, the ceADAR team provides your Premium Service credentials and the required connection details.",
  },
  {
    number: "04",
    actor: "You",
    title: "Configure your environment",
    description:
      "Update your environment with the credentials provided, save the changes, then restart the MXAI service to enable Premium.",
  },
];

const ENV_SNIPPET = [
  "Set the CEADAR_CLIENT_ID and CEADAR_CLIENT_SECRET into .env",
  "CEADAR_CLIENT_ID=<from ceADAR team>",
  "CEADAR_CLIENT_SECRET=<from ceADAR team>",
  "Rebuild Backend Docker image",
].join("\n");

export default function MXAIPremiumAccessPage({
  formUrl = "https://forms.gle/BTfzDdXex1RnDba99",
  serviceDescription = null,
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      console.log("test");
      await navigator.clipboard.writeText(ENV_SNIPPET);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch (err) {
      // Clipboard API unavailable — fail silently, snippet is still selectable.
    }
  };

  return (
    <div className="mxai-page">
      <style>{`
        .mxai-page {
          --ink: #14171c;
          --ink-muted: #5b6169;
          --ink-faint: #8a8f97;
          --paper: rgb(248, 250, 252);
          --card: #ffffff;
          --line: #e4e3de;
          --steel: #2b4c7e;
          --steel-tint: #eaf0f8;
          --amber: #b9791f;
          --amber-tint: linear-gradient(135deg, rgb(14, 165, 233), rgb(99, 102, 241));
          --radius-card: 14px;
          --radius-pill: 999px;
          font-family: 'IBM Plex Sans', -apple-system, sans-serif;
          background: var(--paper);
          color: var(--ink);
          box-sizing: border-box;
        }
        .mxai-page *, .mxai-page *::before, .mxai-page *::after {
          box-sizing: inherit;
        }
        .mxai-container {
  max-width: 1400px;
  margin: 0 auto;
  background: var(--card);
  border: 1px solid var(--line);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);
  min-height: 100vh;
  padding: 28px 44px 56px;
}
        .mxai-eyebrow {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 0.75rem;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: var(--steel);
          margin-bottom: 0.9rem;
        }
        .mxai-hero h1 {
          font-family: 'Space Grotesk', 'IBM Plex Sans', sans-serif;
          font-weight: 600;
          font-size: clamp(1.9rem, 1.5rem + 1.6vw, 2.6rem);
          line-height: 1.15;
          letter-spacing: -0.01em;
          margin: 0 0 0.9rem;
        }
        .mxai-lede {
          font-size: 1.05rem;
          line-height: 1.6;
          color: var(--ink-muted);
          margin: 0 0 1.6rem;
          max-width: 52ch;
        }
        .mxai-tiers {
          display: flex;
          gap: 0.6rem;
          flex-wrap: wrap;
          margin-bottom: 1.6rem;
        }
        .mxai-tier {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0.45rem 0.85rem;
          border-radius: var(--radius-pill);
          border: 1px solid var(--line);
          background: var(--card);
          font-size: 0.85rem;
        }
        .mxai-tier-label {
          font-family: 'IBM Plex Mono', monospace;
          font-weight: 500;
          font-size: 0.72rem;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          padding: 0.15rem 0.5rem;
          border-radius: var(--radius-pill);
        }
        .mxai-tier--core .mxai-tier-label {
          background: var(--steel-tint);
          color: var(--steel);
        }
        .mxai-tier--premium .mxai-tier-label {
          background: var(--amber-tint);
          color: #000000;
        }
        .mxai-tier-modalities {
          color: var(--ink-muted);
        }
        .mxai-service-desc {
          font-size: 0.98rem;
          line-height: 1.65;
          color: var(--ink-muted);
          border-top: 1px solid var(--line);
          padding-top: 1.6rem;
          margin: 0 0 3rem;
        }
        .mxai-steps {
          list-style: none;
          margin: 0 0 3rem;
          padding: 0;
        }
        .mxai-step {
          display: flex;
          gap: 1.1rem;
          align-items: stretch;
        }
        .mxai-step-rail {
          display: flex;
          flex-direction: column;
          align-items: center;
          flex-shrink: 0;
          width: 2.5rem;
        }
        .mxai-step-badge {
          width: 2.5rem;
          height: 2.5rem;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: 'IBM Plex Mono', monospace;
          font-size: 0.85rem;
          font-weight: 500;
          background: var(--steel-tint);
          color: var(--steel);
          border: 1px solid transparent;
        }
        .mxai-step.is-granted .mxai-step-badge {
          background: var(--amber-tint);
          color: #FFFFFF;
        }
        .mxai-step-line {
          flex: 1;
          width: 1px;
          margin: 0.35rem 0;
          background: var(--steel);
          opacity: 0.35;
        }
        .mxai-step-line.to-granted {
          background: var(--amber);
          opacity: 0.45;
        }
        .mxai-step-card {
          flex: 1;
          background: var(--card);
          border: 1px solid var(--line);
          border-radius: var(--radius-card);
          padding: 1.3rem 1.5rem 1.5rem;
          margin-bottom: 1.1rem;
          transition: transform 0.15s ease, box-shadow 0.15s ease;
        }
        @media (hover: hover) {
          .mxai-step-card:hover {
            transform: translateY(-1px);
            box-shadow: 0 4px 16px rgba(20, 23, 28, 0.06);
          }
        }
        .mxai-step-top {
          display: flex;
          align-items: center;
          gap: 0.7rem;
          margin-bottom: 0.5rem;
          flex-wrap: wrap;
        }
        .mxai-step-top h2 {
          font-family: 'Space Grotesk', sans-serif;
          font-size: 1.1rem;
          font-weight: 600;
          margin: 0;
          color: var(--ink);
        }
        .mxai-step-tag {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 0.68rem;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          padding: 0.2rem 0.55rem;
          border-radius: var(--radius-pill);
        }
        .mxai-step-tag--you {
          background: var(--steel-tint);
          color: var(--steel);
        }
        .mxai-step-tag--team {
          background: var(--amber-tint);
          color: #FFFFFF;
        }
        .mxai-step-card p {
          font-size: 0.95rem;
          line-height: 1.6;
          color: var(--ink-muted);
          margin: 0;
        }
        .mxai-cta {
          display: inline-flex;
          align-items: center;
          gap: 0.4rem;
          margin-top: 1rem;
          padding: 0.6rem 1.05rem;
          background: var(--ink);
          color: var(--paper);
          text-decoration: none;
          border-radius: 8px;
          font-size: 0.9rem;
          font-weight: 500;
          transition: background 0.15s ease;
        }
        .mxai-cta:hover {
          background: var(--steel);
        }
        .mxai-code-block {
          margin-top: 1rem;
          background: #14171c;
          border-radius: 10px;
          padding: 1rem 1.1rem;
          position: relative;
        }
        .mxai-code-block pre {
          margin: 0;
          font-family: 'IBM Plex Mono', monospace;
          font-size: 0.82rem;
          line-height: 1.6;
          color: #e8e6e1;
          white-space: pre-wrap;
          word-break: break-word;
          padding-right: 4.5rem;
        }
        .mxai-copy-btn {
          position: absolute;
          top: 0.7rem;
          right: 0.7rem;
          font-family: 'IBM Plex Mono', monospace;
          font-size: 0.72rem;
          padding: 0.3rem 0.6rem;
          background: rgba(255, 255, 255, 0.08);
          color: #e8e6e1;
          border: 1px solid rgba(255, 255, 255, 0.15);
          border-radius: 6px;
          cursor: pointer;
          transition: background 0.15s ease;
        }
        .mxai-copy-btn:hover {
          background: rgba(255, 255, 255, 0.16);
        }
        .mxai-help {
          border-top: 1px solid var(--line);
          padding-top: 1.6rem;
        }
        .mxai-help h3 {
          font-family: 'Space Grotesk', sans-serif;
          font-size: 1rem;
          font-weight: 600;
          margin: 0 0 0.5rem;
        }
        .mxai-help p {
          font-size: 0.92rem;
          line-height: 1.6;
          color: var(--ink-muted);
          margin: 0 0 0.8rem;
        }
        .mxai-help-link {
          font-size: 0.9rem;
          font-weight: 500;
          color: var(--steel);
          text-decoration: none;
          border-bottom: 1px solid transparent;
        }
        .mxai-help-link:hover {
          border-bottom-color: var(--steel);
        }
        .mxai-page a:focus-visible,
        .mxai-page button:focus-visible {
          outline: 2px solid var(--amber);
          outline-offset: 2px;
        }
        @media (prefers-reduced-motion: reduce) {
          .mxai-step-card, .mxai-cta, .mxai-copy-btn {
            transition: none;
          }
        }
        @media (max-width: 480px) {
  .mxai-container {
    padding: 2.5rem 1.1rem 3.5rem;
  }

  .mxai-step {
    gap: 0.8rem;
  }

  .mxai-step-card {
    padding: 1.1rem 1.1rem 1.3rem;
  }
}
      `}</style>
      <div className="mxai-container">
        <header className="mxai-hero">
          <h1
            style={{
              fontSize: 60,
              lineHeight: 1.02,
              letterSpacing: "-0.03em",
              fontWeight: 800,
            }}
          >
            MXAI Premium Service Access
          </h1>
          <p className="mxai-lede">
            Access to the MXAI Premium Service is provided upon request.
            Complete the steps below to obtain your credentials.
          </p>

          <div className="mxai-tiers">
            <div className="mxai-tier mxai-tier--core">
              <span className="mxai-tier-label">Core</span>
              <span className="mxai-tier-modalities">Tabular</span>
            </div>
            <div className="mxai-tier mxai-tier--premium">
              <span className="mxai-tier-label">Premium</span>
              <span className="mxai-tier-modalities">
                Tabular · Image · Text · Timeseries
              </span>
            </div>
          </div>

          <p className="mxai-service-desc">
            {serviceDescription ??
              "The MXAI Premium Service extends the free Core service — tabular explainability only — with image, text, and timeseries explainability. Access is provisioned and managed by the ceADAR team, separately from Core."}
          </p>
        </header>

        <ol className="mxai-steps">
          {STEPS.map((step, i) => {
            const isGranted = i >= 2;
            const lineToGranted = i === 1 || i === 2;
            return (
              <li
                key={step.number}
                className={`mxai-step${isGranted ? " is-granted" : ""}`}
              >
                <div className="mxai-step-rail">
                  <span className="mxai-step-badge">{step.number}</span>
                  {i < STEPS.length - 1 && (
                    <span
                      className={`mxai-step-line${
                        lineToGranted ? " to-granted" : ""
                      }`}
                    />
                  )}
                </div>
                <div className="mxai-step-card">
                  <div className="mxai-step-top">
                    <span
                      className={`mxai-step-tag mxai-step-tag--${
                        step.actor === "You" ? "you" : "team"
                      }`}
                    >
                      {step.actor}
                    </span>
                    <h2>{step.title}</h2>
                  </div>
                  <p>{step.description}</p>

                  {i === 0 && (
                    <a
                      className="mxai-cta"
                      href={formUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open the request form →
                    </a>
                  )}

                  {i === 3 && (
                    <div className="mxai-code-block">
                      <pre>{ENV_SNIPPET}</pre>
                      <button
                        type="button"
                        className="mxai-copy-btn"
                        onClick={handleCopy}
                      >
                        {copied ? "Copied" : "Copy"}
                      </button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        <footer className="mxai-help">
          <h3>Need help?</h3>
          <p>
            If you have any questions regarding access or configuration, contact
            the ceADAR team using the same Google Form.
          </p>
          <a
            className="mxai-help-link"
            href={formUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open the request form →
          </a>
        </footer>
      </div>
    </div>
  );
}
