/**
 * Empty Ticket SVG — front-desk design system §8.6
 * 104x60 outline ticket with notches and dashed tear line
 */
export default function EmptyTicketSvg({ className, ...props }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="104"
      height="60"
      viewBox="0 0 104 60"
      fill="none"
      stroke="var(--color-border-strong, #868686)"
      strokeWidth="1.5"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M9 1.5h86a7.5 7.5 0 0 1 7.5 7.5v12.5a8.5 8.5 0 0 0 0 17V51a7.5 7.5 0 0 1-7.5 7.5H9A7.5 7.5 0 0 1 1.5 51V38.5a8.5 8.5 0 0 0 0-17V9A7.5 7.5 0 0 1 9 1.5z" />
      <path d="M70 6v48" strokeDasharray="3 4" />
    </svg>
  );
}

