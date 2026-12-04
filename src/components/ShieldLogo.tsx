import React from 'react';

export const ShieldLogo: React.FC<{ className?: string }> = ({
  className = 'w-7 h-7',
}) => (
  <svg
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M18 3L5 8.2V17.4C5 25.3 10.55 31.85 18 33.5C25.45 31.85 31 25.3 31 17.4V8.2L18 3Z"
      fill="#161B26"
      stroke="#FFB81C"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path
      d="M13 22V14.5C13 11.74 15.24 9.5 18 9.5C20.76 9.5 23 11.74 23 14.5V22"
      stroke="#FFB81C"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <rect
      x="11"
      y="17.5"
      width="14"
      height="7"
      rx="1.5"
      fill="#FFB81C"
      fillOpacity="0.16"
      stroke="#FFB81C"
      strokeWidth="1.5"
    />
    <path d="M18 19.8V22.5" stroke="#FFB81C" strokeWidth="2" strokeLinecap="round" />
  </svg>
);
