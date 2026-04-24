import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRightIcon, SparklesIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  return (
    <main className="grid min-h-svh place-items-center overflow-hidden px-6 py-16">
      <section className="relative w-full max-w-5xl">
        <div className="absolute -top-24 -right-24 size-72 rounded-full bg-lilac blur-3xl" />
        <div className="relative">
          <div className="mb-8 flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-full bg-rose-glow/20 text-[oklch(0.48_0.14_348)]">
              <SparklesIcon className="size-5" />
            </span>
            <span className="font-display text-4xl text-aura-foreground italic">Trouvaile</span>
          </div>
          <h1 className="max-w-4xl text-5xl leading-tight font-semibold tracking-normal md:text-7xl">
            记录那些看似平凡、其实不断发生的奇迹。
          </h1>
          <p className="mt-8 max-w-2xl text-lg leading-8 text-muted-foreground">
            用时间轴浏览日常，用 AI chat 记录、筛选和整理事件。界面只展示生活，操作都交给一句话。
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Button render={<Link to="/app" />} nativeButton={false} size="lg">
              打开时间轴
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
            <Button render={<Link to="/login" />} nativeButton={false} variant="outline" size="lg">
              登录
            </Button>
          </div>
        </div>
      </section>
    </main>
  );
}
