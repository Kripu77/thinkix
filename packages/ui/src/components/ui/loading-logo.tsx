export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="9" className="fill-primary stroke-none" />
      <path
        d="M8.8 10.4h6.4v11.3"
        className="fill-none stroke-primary-foreground"
        strokeWidth="5.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="23.2" cy="10.4" r="2.8" className="fill-primary-foreground stroke-none" />
    </svg>
  );
}

export function LoadingLogo() {
  return (
    <div className="shimmer-glint flex items-center gap-3 px-1 text-3xl font-semibold tracking-[-0.035em]">
      <LogoMark className="size-10" />
      Thinkix
    </div>
  );
}
