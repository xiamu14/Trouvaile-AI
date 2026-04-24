import { createFileRoute } from "@tanstack/react-router";

import { TimelinePage } from "@/features/timeline/timeline-page";

export const Route = createFileRoute("/_auth/app/")({
  component: AppIndex,
});

function AppIndex() {
  return <TimelinePage />;
}
