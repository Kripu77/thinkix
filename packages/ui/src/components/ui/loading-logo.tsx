export function LoadingLogo() {
  return (
    <div className="shimmer-glint flex px-1 items-center gap-3 text-3xl font-semibold tracking-[-0.035em]">
      <svg viewBox="0 0 32 32" className="size-10" aria-hidden="true">
        <rect width="32" height="32" rx="9" className="fill-primary" />
        <path
          d="M8.8 10.4h6.4v11.3"
          className="fill-none stroke-primary-foreground"
          strokeWidth="5.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="23.2" cy="10.4" r="2.8" className="fill-primary-foreground" />
      </svg>
      Thinkix
    </div>
  );
}
