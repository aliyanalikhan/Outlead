export function LogoMark({ className }: { className?: string }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="#047857" />
      <circle cx="10.5" cy="13.5" r="6" fill="none" stroke="#FFFFFF" strokeWidth="2" />
      <path d="M12.5 11.5 18.5 5.5M14.5 5.5h4v4" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
