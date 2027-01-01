import type { ReactElement } from "react";

interface DieShapeProps {
  die: number;
  className?: string;
}

function renderGeometry(die: number): ReactElement {
  switch (die) {
    case 4:
      return (
        <>
          <polygon
            points="50,8 92,84 8,84"
            fill="var(--die-fill, #29211b)"
            stroke="var(--die-stroke, #cc6a29)"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M50,8 L50,58 M50,58 L92,84 M50,58 L8,84"
            fill="none"
            stroke="var(--die-facet, rgba(255, 122, 31, 0.25))"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </>
      );
    case 6:
      return (
        <>
          <rect
            x="14"
            y="14"
            width="72"
            height="72"
            rx="12"
            fill="var(--die-fill, #29211b)"
            stroke="var(--die-stroke, #cc6a29)"
            strokeWidth="3"
          />
          <rect
            x="23"
            y="23"
            width="54"
            height="54"
            rx="7"
            fill="none"
            stroke="var(--die-facet, rgba(255, 122, 31, 0.25))"
            strokeWidth="1.5"
          />
        </>
      );
    case 8:
      return (
        <>
          <polygon
            points="50,6 90,50 50,94 10,50"
            fill="var(--die-fill, #29211b)"
            stroke="var(--die-stroke, #cc6a29)"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M10,50 L90,50 M50,6 L28,50 L50,94 M50,6 L72,50 L50,94"
            fill="none"
            stroke="var(--die-facet, rgba(255, 122, 31, 0.25))"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </>
      );
    case 10:
      return (
        <>
          <polygon
            points="50,6 88,42 74,74 50,94 26,74 12,42"
            fill="var(--die-fill, #29211b)"
            stroke="var(--die-stroke, #cc6a29)"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M12,42 L50,58 L88,42 M50,6 L50,58 L50,94 M26,74 L50,58 L74,74"
            fill="none"
            stroke="var(--die-facet, rgba(255, 122, 31, 0.25))"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </>
      );
    case 12:
      return (
        <>
          <polygon
            points="50,7 91,37 75,85 25,85 9,37"
            fill="var(--die-fill, #29211b)"
            stroke="var(--die-stroke, #cc6a29)"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <polygon
            points="50,24 75,42 65,71 35,71 25,42"
            fill="none"
            stroke="var(--die-facet, rgba(255, 122, 31, 0.25))"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M50,7 L50,24 M91,37 L75,42 M75,85 L65,71 M25,85 L35,71 M9,37 L25,42"
            fill="none"
            stroke="var(--die-facet, rgba(255, 122, 31, 0.25))"
            strokeWidth="1.5"
          />
        </>
      );
    case 20:
      return (
        <>
          <polygon
            points="50,6 88,28 88,72 50,94 12,72 12,28"
            fill="var(--die-fill, #29211b)"
            stroke="var(--die-stroke, #cc6a29)"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <polygon
            points="50,24 74,68 26,68"
            fill="none"
            stroke="var(--die-facet, rgba(255, 122, 31, 0.25))"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M50,6 L50,24 M88,28 L50,24 M88,28 L74,68 M88,72 L74,68 M50,94 L74,68 M50,94 L26,68 M12,72 L26,68 M12,28 L26,68 M12,28 L50,24"
            fill="none"
            stroke="var(--die-facet, rgba(255, 122, 31, 0.25))"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </>
      );
    case 100:
      return (
        <>
          <polygon
            points="50,6 76,14 92,36 92,64 76,86 50,94 24,86 8,64 8,36 24,14"
            fill="var(--die-fill, #29211b)"
            stroke="var(--die-stroke, #cc6a29)"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <polygon
            points="50,18 69,24 80,40 80,60 69,76 50,82 31,76 20,60 20,40 31,24"
            fill="none"
            stroke="var(--die-facet, rgba(255, 122, 31, 0.25))"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </>
      );
    default:
      return (
        <polygon
          points="33,8 67,8 92,33 92,67 67,92 33,92 8,67 8,33"
          fill="var(--die-fill, #29211b)"
          stroke="var(--die-stroke, #cc6a29)"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      );
  }
}

export default function DieShape({ die, className }: DieShapeProps): ReactElement {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" focusable="false">
      {renderGeometry(die)}
    </svg>
  );
}
