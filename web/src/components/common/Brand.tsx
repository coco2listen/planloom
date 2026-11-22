export function Brand({ markOnly = false }: { markOnly?: boolean }) {
  const size = markOnly ? 64 : 28;
  const mark = <img
    src="/logo-mark-64.png"
    srcSet="/logo-mark-64.png 64w, /logo-mark-128.png 128w, /logo-mark-256.png 256w, /logo-mark-512.png 512w"
    sizes={`${size}px`}
    width={size}
    height={size}
    alt={markOnly ? 'Planloom' : ''}
  />;

  return markOnly ? mark : <span className="wordmark">{mark}Planloom</span>;
}
