import type { ComponentProps } from "react";

/** การ์ดบนพื้น canvas: เส้นขอบ hairline แทนเงา (design README) */
export function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={["bg-surface border-hairline rounded-card border p-4", className]
        .filter(Boolean)
        .join(" ")}
      {...props}
    />
  );
}
