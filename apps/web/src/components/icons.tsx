import type { ReactNode } from 'react';

type IconProps = { className?: string };

function Svg({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg className={className ?? 'icon'} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {children}
    </svg>
  );
}

const stroke = { stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export function IconDashboard(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" {...stroke} />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" {...stroke} />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" {...stroke} />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" {...stroke} />
    </Svg>
  );
}

export function IconAudits(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M8 4.5h8.5A2.5 2.5 0 0 1 19 7v12.5H8A2.5 2.5 0 0 1 5.5 17V7A2.5 2.5 0 0 1 8 4.5Z" {...stroke} />
      <path d="M9 9h6M9 12.5h6M9 16h3.5" {...stroke} />
    </Svg>
  );
}

export function IconEvidence(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M7 4.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V6A1.5 1.5 0 0 1 7 4.5Z" {...stroke} />
      <path d="M14 4.5V9h4.5M9 13h6M9 16.5h4" {...stroke} />
    </Svg>
  );
}

export function IconDocuments(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M8 7.5h9.5A1.5 1.5 0 0 1 19 9v10H8A1.5 1.5 0 0 1 6.5 17.5V9A1.5 1.5 0 0 1 8 7.5Z" {...stroke} />
      <path d="M6.5 16.5H5A1.5 1.5 0 0 1 3.5 15V6A1.5 1.5 0 0 1 5 4.5h9.5A1.5 1.5 0 0 1 16 6v1.5" {...stroke} />
    </Svg>
  );
}

export function IconControls(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="3.2" {...stroke} />
      <path d="M12 4.5v2.2M12 17.3v2.2M4.5 12h2.2M17.3 12h2.2M6.6 6.6l1.6 1.6M15.8 15.8l1.6 1.6M17.4 6.6l-1.6 1.6M8.2 15.8l-1.6 1.6" {...stroke} />
    </Svg>
  );
}

export function IconStandards(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 6.5h14M5 12h14M5 17.5h9" {...stroke} />
      <circle cx="18.5" cy="17.5" r="1.4" {...stroke} />
    </Svg>
  );
}

export function IconCompliance(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 3.8 19 7v5.2c0 4.1-2.8 6.9-7 8-4.2-1.1-7-3.9-7-8V7l7-3.2Z" {...stroke} />
      <path d="m9 12 2.1 2.1L15.4 10" {...stroke} />
    </Svg>
  );
}

export function IconFindings(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 4.5 20 19H4L12 4.5Z" {...stroke} />
      <path d="M12 10v4.2M12 16.8h.01" {...stroke} />
    </Svg>
  );
}

export function IconAssistant(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5.5 6.5h13A1.5 1.5 0 0 1 20 8v7a1.5 1.5 0 0 1-1.5 1.5H10L6 20v-3.5H5.5A1.5 1.5 0 0 1 4 15V8a1.5 1.5 0 0 1 1.5-1.5Z" {...stroke} />
      <path d="M8.5 11h7M8.5 14h4.5" {...stroke} />
    </Svg>
  );
}

export function IconReports(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 19V9.5M10 19V5M15 19v-7M20 19V8" {...stroke} />
    </Svg>
  );
}

export function IconAdmin(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="8.5" r="2.6" {...stroke} />
      <path d="M5.5 19c.8-3 3.2-4.5 6.5-4.5s5.7 1.5 6.5 4.5" {...stroke} />
    </Svg>
  );
}

export function IconSearch(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="11" cy="11" r="5.5" {...stroke} />
      <path d="m15.5 15.5 4 4" {...stroke} />
    </Svg>
  );
}

export function IconSend(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4.5 12 19 5.5 14.5 19 12 13.2 4.5 12Z" {...stroke} />
    </Svg>
  );
}

export function IconChevron(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m9 6 6 6-6 6" {...stroke} />
    </Svg>
  );
}
