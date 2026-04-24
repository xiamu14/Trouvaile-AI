import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex h-7 max-w-full items-center gap-1 rounded-full border px-2.5 text-xs font-semibold shadow-[0_8px_22px_oklch(0.7_0.08_285_/_0.08)]",
  {
    variants: {
      tone: {
        aura: "border-aura/20 bg-lilac text-lilac-foreground",
        rose: "border-rose-glow/20 bg-rose-glow/12 text-[oklch(0.43_0.12_348)]",
        gold: "border-gold/25 bg-gold/14 text-[oklch(0.42_0.1_92)]",
        quiet: "border-border bg-card text-muted-foreground",
      },
    },
    defaultVariants: {
      tone: "aura",
    },
  },
);

function Badge({
  className,
  tone,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone, className }))} {...props} />;
}

export { Badge, badgeVariants };
