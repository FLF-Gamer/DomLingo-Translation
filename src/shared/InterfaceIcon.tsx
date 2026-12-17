const paths = {
  page: 'M3 2.5h7l3 3V14H3z M9.5 2.8V6H13 M5.5 8.5h5 M5.5 11h3.5',
  region: 'M6 2.5H2.5V6 M10 2.5h3.5V6 M13.5 10v3.5H10 M6 13.5H2.5V10 M5.5 7h5 M5.5 9.5H9',
  panel: 'M2 3h12v10H2z M9 3v10',
  retry: 'M3 7a5 5 0 1 1 .8 4 M3 3v4h4',
  stop: 'M4.5 4.5h7v7h-7z',
  sliders: 'M2 5h4m4 0h4 M2 11h7m4 0h1 M6 3v4h3V3z M9 9v4h3V9z',
  feedback:
    'M4 2.5h8a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H7l-3.5 2.5v-2.6A2 2 0 0 1 2 9.5v-5a2 2 0 0 1 2-2Z M5 6h6 M5 8.5h3.5',
} as const;

export function InterfaceIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      className="interface-icon"
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={paths[name]} />
    </svg>
  );
}
