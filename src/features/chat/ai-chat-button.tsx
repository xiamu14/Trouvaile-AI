import { SparklesIcon } from "lucide-react";
import { useState } from "react";

import { Dialog, DialogPortal, DialogTrigger } from "@/components/ui/dialog";

import { AiChatModal } from "./ai-chat-modal";

export function AiChatButton({
  selectedMonth,
  timezone,
}: {
  selectedMonth: string;
  timezone: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <div className="pointer-events-none fixed inset-x-0 bottom-10 z-40 px-6 md:bottom-14">
        <div className="mx-auto flex w-full max-w-7xl justify-end">
          <DialogTrigger
            className="pointer-events-auto relative grid size-14 place-items-center rounded-full transition-transform duration-200 outline-none hover:scale-[1.04] focus-visible:ring-4 focus-visible:ring-ring/25 active:scale-95 md:size-16"
            aria-label="Open AI chat"
          >
            <span className="absolute inset-[-11px] [animation:aura-spin_4.5s_linear_infinite] rounded-full bg-[conic-gradient(from_90deg,var(--rose-glow),var(--orbit),var(--aura),var(--gold),var(--rose-glow))] opacity-70 blur-lg" />
            <span className="absolute inset-[-4px] [animation:liquid-glow_5.6s_ease-in-out_infinite] rounded-full bg-[radial-gradient(circle_at_20%_20%,oklch(0.98_0.02_296_/_0.8),transparent_30%),radial-gradient(circle_at_82%_70%,oklch(0.7_0.16_252_/_0.62),transparent_34%)] blur-md" />
            <span className="absolute inset-0 overflow-hidden rounded-full border border-lilac/70 bg-[radial-gradient(circle_at_35%_20%,oklch(0.98_0.01_296),transparent_32%),linear-gradient(135deg,oklch(0.8_0.12_348),oklch(0.68_0.18_252)_48%,oklch(0.86_0.07_292))] shadow-[0_20px_80px_oklch(0.55_0.16_276_/_0.34)]">
              <span className="absolute inset-2 [animation:orb-drift_6s_ease-in-out_infinite] rounded-full bg-[radial-gradient(ellipse_at_25%_35%,oklch(0.9_0.06_296_/_0.95),transparent_30%),radial-gradient(ellipse_at_75%_45%,oklch(0.74_0.15_348_/_0.65),transparent_36%)] blur-sm" />
              <span className="absolute top-1/2 left-1/2 h-6 w-20 -translate-x-1/2 -translate-y-1/2 [animation:light-river_4.8s_ease-in-out_infinite] rounded-full bg-[linear-gradient(90deg,transparent,oklch(0.76_0.19_252_/_0.85),oklch(0.78_0.15_315_/_0.7),transparent)] blur-md md:h-7 md:w-24" />
              <span className="absolute inset-1 rounded-full bg-[radial-gradient(circle_at_42%_18%,oklch(1_0.005_296_/_0.72),transparent_24%)]" />
            </span>
            <SparklesIcon className="relative size-5 text-primary-foreground drop-shadow md:size-6" />
          </DialogTrigger>
        </div>
      </div>
      <DialogPortal>
        <AiChatModal
          selectedMonth={selectedMonth}
          timezone={timezone}
          onDone={() => setOpen(false)}
        />
      </DialogPortal>
    </Dialog>
  );
}
