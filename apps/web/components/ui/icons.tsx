import type { ReactNode, SVGProps } from "react";

/* Temporary inline outline icons (24px grid, 1.75 stroke) until IconMCP is reachable.
   One family only, so surfaces stay visually consistent. */

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 16, children, ...props }: IconProps & { children: ReactNode }): ReactNode {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export const LogsIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M4 5h16M4 9h10M4 13h16M4 17h8" />
  </Icon>
);

export const BookIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" />
    <path d="M9 7h6M9 11h6" />
  </Icon>
);

export const RefreshIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M20 11a8 8 0 0 0-14.5-4.5L4 8" />
    <path d="M4 4v4h4" />
    <path d="M4 13a8 8 0 0 0 14.5 4.5L20 16" />
    <path d="M20 20v-4h-4" />
  </Icon>
);
export const PlayIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M7 5v14l11-7z" />
  </Icon>
);
export const PauseIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M8 5v14M16 5v14" />
  </Icon>
);
export const PlusIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);
export const DatabaseIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <ellipse cx="12" cy="6" rx="7" ry="3" />
    <path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6" />
    <path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" />
  </Icon>
);
export const ChartIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M4 4v16h16" />
    <path d="M8 15l3-4 3 2 4-6" />
  </Icon>
);
export const TableIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <rect x="4" y="5" width="16" height="14" rx="2" />
    <path d="M4 10h16M10 10v9" />
  </Icon>
);
export const QueryIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M8 7l-4 5 4 5M16 7l4 5-4 5" />
  </Icon>
);
export const GridIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <rect x="4" y="4" width="7" height="7" rx="1.5" />
    <rect x="13" y="4" width="7" height="7" rx="1.5" />
    <rect x="4" y="13" width="7" height="7" rx="1.5" />
    <rect x="13" y="13" width="7" height="7" rx="1.5" />
  </Icon>
);
export const DotsIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M12 6h.01M12 12h.01M12 18h.01" strokeWidth={3} />
  </Icon>
);
export const DragIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" strokeWidth={3} />
  </Icon>
);
export const CheckIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M5 12l5 5L20 7" />
  </Icon>
);
export const AlertIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M12 4l9 16H3z" />
    <path d="M12 10v4M12 17h.01" />
  </Icon>
);
export const ArrowUpIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </Icon>
);
export const ArrowDownIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M12 5v14M6 13l6 6 6-6" />
  </Icon>
);
export const LockIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <rect x="5" y="11" width="14" height="9" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </Icon>
);
export const SunIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1" />
  </Icon>
);
export const MoonIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
  </Icon>
);
export const MonitorIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <rect x="3" y="4" width="18" height="12" rx="2" />
    <path d="M8 20h8M12 16v4" />
  </Icon>
);
export const PaletteIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.8 1.6-1.6 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.7-1.6 1.6-1.6H16a5 5 0 0 0 5-5c0-4-4-7.4-9-7.4z" />
    <circle cx="7.5" cy="11" r="1" />
    <circle cx="10" cy="7" r="1" />
    <circle cx="15" cy="7.5" r="1" />
  </Icon>
);
export const ExpandIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
  </Icon>
);
export const ShrinkIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
  </Icon>
);
export const LinkIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M7 17L17 7M9 7h8v8" />
  </Icon>
);
export const CopyIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <rect x="8" y="8" width="12" height="12" rx="2" />
    <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
  </Icon>
);
export const FilterIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M4 5h16l-6 8v6l-4-2v-4z" />
  </Icon>
);
export const SwitchIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M7 7h12l-3-3M17 17H5l3 3" />
  </Icon>
);
export const ResizeIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M20 12v8h-8M20 20l-7-7" />
  </Icon>
);
export const ChevronIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M9 6l6 6-6 6" />
  </Icon>
);
export const ColumnsIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <rect x="4" y="4" width="16" height="16" rx="2" />
    <path d="M10 4v16M15 4v16" />
  </Icon>
);
export const AlignIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M4 6h16M4 12h10M4 18h13" />
  </Icon>
);
export const ClockIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 8v4l3 2" />
  </Icon>
);
export const DownloadIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M12 4v10M8 11l4 4 4-4M5 19h14" />
  </Icon>
);
export const UploadIcon = (p: IconProps): ReactNode => (
  <Icon {...p}>
    <path d="M12 20V9M8 12l4-4 4 4M5 5h14" />
  </Icon>
);
