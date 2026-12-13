import type { HandoverStatus } from "../../../backend/src/types/handover";

const paths = {
  overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  folder: "M2 7V5a1 1 0 0 1 1-1h6l2 2h9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7z M2 10h20",
  chart: "M4 19V9m6 10V4m6 15v-6m5 6H2",
  graduation: "M2 9l10-5 10 5-10 5z M6 11v6q6 5 12 0v-6M22 9v7",
  mic: "M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4m-4 0h8",
  reset: "M3 11a9 9 0 1 1 2 7M3 5v6h6",
  logout: "M10 3H4v18h6m5-14 5 5-5 5M8 12h12",
  menu: "M3 6h18M3 12h18M3 18h18",
  close: "M5 5l14 14M5 19 19 5",
  chevron: "M9 6l6 6-6 6",
  down: "M6 9l6 6 6-6",
  back: "M20 12H4m7-7-7 7 7 7",
  plus: "M5 12h14M12 5v14",
  edit: "M4 16 17 3a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4",
  send: "M21 3 3 10l8 3 3 8zM11 13 21 3",
  check: "M8 12l3 3 5-6M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0",
  file: "M5 3h9l5 5v13H5zM14 3v6h5M9 13h6m-6 4h4",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6",
  filter: "M3 7h3m4 0h11M3 17h11m4 0h3M6 5h4v4H6zM14 15h4v4h-4z",
  team: "M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0m4-3a3.5 3.5 0 0 1 0 7m2 3q4 1 4 7",
  history: "M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l4 2",
  lock: "M5 10h14v11H5z M8 10V7a4 4 0 1 1 8 0v3m-4 4v3",
  local: "M3 4h18v13H3zM8 21h8m-4-4v4",
  layers: "M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
};

export type IconName = keyof typeof paths;

export function Icon({ name, size = 19 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]} />
  </svg>;
}

export function Brand() {
  return <span className="brand">
    <svg width="38" height="38" viewBox="0 0 40 40" aria-hidden="true" fill="none" strokeWidth="5" strokeLinecap="round">
      <path stroke="#609bff" d="M20 20 14 13C6 4-3 24 8 29q4 2 8-3l10-13" />
      <path stroke="#fff" d="m20 20 6 7c8 9 17-11 6-16q-4-2-8 3l-8 10" />
    </svg>Continuity<span>OS</span>
  </span>;
}

export function Avatar({ name }: { name: string }) {
  const initials = name.split(" ").slice(0, 2).map(word => word[0]).join("").toUpperCase();
  return <span className="avatar" data-tone={name.charCodeAt(0) % 3} aria-hidden="true">{initials}</span>;
}

export function StatusBadge({ status }: { status: HandoverStatus }) {
  return <span className="badge" data-status={status}>{status}</span>;
}

export function DemoBanner() {
  if (import.meta.env.PUBLIC_DEMO) return (
    <div className="demo-banner public-demo" role="note">
      <Icon name="local" size={16} />
      <div>
        Public Demonstration — Fictional Data. AWS deployment pending.
        <span>Fictional identities. Changes stay in this browser only. No connection to Cognito, DynamoDB, S3 or Bedrock.</span>
      </div>
    </div>
  );
  return <div className="demo-banner"><Icon name="local" size={16} />Local Development Mode — Fictional Data</div>;
}
