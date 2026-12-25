import type { CSSProperties } from "react";

interface IconProps {
  style?: CSSProperties;
  className?: string;
}

const base = (style?: CSSProperties) => ({ width: 22, height: 22, ...style });

export function FlameIcon({ style }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" style={base(style)} aria-hidden="true" fill="none">
      <path
        d="M12.4 2.4c.4 3-1.7 4.2-3 6.1-1.1 1.6-1.6 3-1.6 4.6a5.2 5.2 0 0 0 10.4 0c0-1.9-.9-3.4-2-4.6-.2 1.4-1 2.2-1.9 2.5.5-2.9.4-5.7-1.9-8.6Z"
        fill="#ff8a2e"
        stroke="#3a1d12"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M12.1 12.6c.2 1.5-.9 2.1-1.2 3.2a2.2 2.2 0 0 0 4.4.1c0-1.6-1.5-2.3-3.2-3.3Z" fill="#ffe07a" />
    </svg>
  );
}

export function WokIcon({ style }: IconProps) {
  return (
    <svg viewBox="0 0 32 24" style={base(style)} aria-hidden="true" fill="none">
      <path d="M3 10h20c0 5.4-4.2 10-10 10S3 15.4 3 10Z" fill="#3a3d49" stroke="#1b1220" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M23 10h5.5" stroke="#9b5f30" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M5 7.2c2-2 4.6-3 7.4-3 2.6 0 5 .9 6.8 2.6" stroke="#ffb347" strokeWidth="1.8" strokeLinecap="round" strokeDasharray="2.4 3" />
      <circle cx="9" cy="6.4" r="1.2" fill="#ffe7b6" />
      <circle cx="14" cy="4.6" r="1.1" fill="#ff8b63" />
      <circle cx="18.4" cy="6" r="1.1" fill="#63c64c" />
    </svg>
  );
}

export function TossIcon({ style }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" style={base(style)} aria-hidden="true" fill="none">
      <path d="M12 19V6" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M6.5 11.5 12 5.6l5.5 5.9" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function LeftIcon({ style }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" style={base(style)} aria-hidden="true" fill="none">
      <path d="M14.5 5.5 8 12l6.5 6.5" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function RightIcon({ style }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" style={base(style)} aria-hidden="true" fill="none">
      <path d="M9.5 5.5 16 12l-6.5 6.5" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PauseIcon({ style }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" style={base(style)} aria-hidden="true" fill="none">
      <rect x="6.5" y="5" width="4" height="14" rx="1.4" fill="currentColor" />
      <rect x="13.5" y="5" width="4" height="14" rx="1.4" fill="currentColor" />
    </svg>
  );
}

export function PlayIcon({ style }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" style={base(style)} aria-hidden="true">
      <path d="M7.5 4.8v14.4c0 .9 1 1.4 1.8.9l10.4-7.2c.7-.5.7-1.4 0-1.9L9.3 3.9c-.8-.5-1.8 0-1.8.9Z" fill="currentColor" />
    </svg>
  );
}

export function SoundOnIcon({ style }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" style={base(style)} aria-hidden="true" fill="none">
      <path d="M4 9.5h3.4L12 5.6v12.8l-4.6-3.9H4V9.5Z" fill="currentColor" />
      <path d="M15.4 9a4.4 4.4 0 0 1 0 6M17.9 6.4a8 8 0 0 1 0 11.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function SoundOffIcon({ style }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" style={base(style)} aria-hidden="true" fill="none">
      <path d="M4 9.5h3.4L12 5.6v12.8l-4.6-3.9H4V9.5Z" fill="currentColor" />
      <path d="m15.5 9.5 5 5m0-5-5 5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function RetryIcon({ style }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" style={base(style)} aria-hidden="true" fill="none">
      <path d="M5 12a7 7 0 1 0 2.1-5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M4.5 4.5V9H9" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ClockIcon({ style }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" style={base(style)} aria-hidden="true" fill="none">
      <circle cx="12" cy="12.5" r="8" stroke="currentColor" strokeWidth="2.2" />
      <path d="M12 8v4.8l3.1 1.9" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M9 2.8h6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function TrophyIcon({ style }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" style={base(style)} aria-hidden="true" fill="none">
      <path d="M7 4h10v5.2a5 5 0 0 1-10 0V4Z" fill="#ffc93c" stroke="#3a1d12" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M7 6H4.2c0 2.4 1.2 3.8 3 4M17 6h2.8c0 2.4-1.2 3.8-3 4" stroke="#3a1d12" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M12 14v3.4M8.5 20h7M9.6 17.4h4.8l.8 2.6H8.8l.8-2.6Z" stroke="#3a1d12" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="#ffc93c" />
    </svg>
  );
}

export function StarIcon({ style }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" style={base(style)} aria-hidden="true">
      <path
        d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3.1L6.6 19.5l1.2-6L3.3 9.3l6.1-.7L12 3Z"
        fill="currentColor"
        stroke="#3a1d12"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
    </svg>
  );
}
