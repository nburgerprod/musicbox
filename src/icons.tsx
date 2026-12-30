// Inline stroke icons (24px grid, rounded joins), in the same hand as picslide's.
import type { ReactNode } from "react";

const icon = (body: ReactNode) => (
  <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {body}
  </svg>
);

export const icons = {
  play: icon(<path d="M7 4.5v15l12-7.5z" fill="currentColor" />),
  pause: icon(<path d="M8 5v14M16 5v14" strokeWidth="4" />),
  start: icon(<path d="M6 5v14M19 5.5v13L9.5 12z" />),
  close: icon(<path d="M6 6l12 12M18 6 6 18" />),
  undo: icon(<path d="M8 5 4 9l4 4M4.5 9H14a5 5 0 0 1 0 10H9" />),
  redo: icon(<path d="m16 5 4 4-4 4M19.5 9H10a5 5 0 0 0 0 10h5" />),
  print: icon(<path d="M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z" />),
  file: icon(<path d="M12 16V5M7.5 9.5 12 5l4.5 4.5M4.5 15v4.5h15V15" />),
  copy: icon(<path d="M9 9h11v11H9zM15 5.5V4H4v11h1.5" />),
  check: icon(<path d="m5 12.5 4.5 4.5L19 7.5" />),
  box: icon(<path d="M4 10h12v9H4zM16 14h3V8M19 8h2" />),
  warn: icon(<path d="M12 4 2.8 20h18.4zM12 10v4.5M12 17.3v.1" />),
  up: icon(<path d="m6 14 6-6 6 6" />),
  down: icon(<path d="m6 10 6 6 6-6" />),
  left: icon(<path d="m14 6-6 6 6 6" />),
  right: icon(<path d="m10 6 6 6-6 6" />),
  plus: icon(<path d="M12 5v14M5 12h14" />),
  minus: icon(<path d="M5 12h14" />),
};
