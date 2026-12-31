export function AppMark({ compact = false }: { compact?: boolean }) {
  const size = compact ? 22 : 40;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a local SVG gains nothing from next/image
    <img
      src="/icon.svg"
      alt=""
      width={size}
      height={size}
      className={compact ? "title__icon title__icon--compact" : "title__icon"}
    />
  );
}
