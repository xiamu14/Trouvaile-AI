import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRightIcon, SparklesIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth/hooks";

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  const { user } = useAuth();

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
          <h1 className="max-w-5xl text-3xl leading-tight font-semibold tracking-normal md:text-5xl">
            “我们每天度过的所谓日常，实际上可能是接连不断的奇迹”
          </h1>
          <p className="mt-8 max-w-2xl text-lg leading-8 text-muted-foreground">
            Trouvaile AI 帮你记录那些平凡、却不断发生的「奇迹」
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            {user ? (
              <Button
                render={<Link to="/app" />}
                nativeButton={false}
                size="lg"
                className="h-12 min-w-32 px-6 text-[0.95rem] [&_svg]:size-4.5"
              >
                时间轴
                <ArrowRightIcon data-icon="inline-end" />
              </Button>
            ) : (
              <Button
                render={<Link to="/login" />}
                nativeButton={false}
                variant="outline"
                size="lg"
                className="h-12 min-w-32 px-6 text-[0.95rem]"
              >
                登录
              </Button>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
