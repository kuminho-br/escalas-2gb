/** O ícone da enquete (mockup, `#t-enquete`): a medalha com a estrela. */
export function IconeDaEnquete({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <circle cx="12" cy="14.5" r="5.5" />
      <path d="M12 12.2l.8 1.6 1.7.2-1.25 1.2.3 1.7L12 16.1l-1.55.8.3-1.7L9.5 14l1.7-.2zM8.6 10.2L6 3h4l2 5.2M15.4 10.2L18 3h-4l-2 5.2" />
    </svg>
  );
}
