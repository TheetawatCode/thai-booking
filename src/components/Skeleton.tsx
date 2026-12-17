/** โครงระหว่างโหลด (loading state ของ Spec §10) */
export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`bg-brand-tint rounded-card motion-safe:animate-pulse ${className}`}
    />
  );
}
