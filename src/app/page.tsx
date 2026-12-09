import Link from "next/link";
import { CoffeeIcon } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function Home() {
  return (
    <div className="bg-background flex flex-1 flex-col items-center justify-center p-6">
      <main className="flex w-full max-w-md flex-col items-center gap-6 text-center">
        <span className="bg-primary/10 text-primary flex size-14 items-center justify-center rounded-2xl">
          <CoffeeIcon className="size-7" />
        </span>
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-semibold tracking-tight">
            Vashnavi Cafe
          </h1>
          <p className="text-muted-foreground text-sm">
            Point of sale, kitchen orders, tables, and billing in one place.
          </p>
        </div>
        <div className="flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
          <Link href="/dashboard/pos" className={cn(buttonVariants({ size: "lg" }))}>
            Open POS
          </Link>
          <Link
            href="/dashboard"
            className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
          >
            Dashboard
          </Link>
        </div>
      </main>
    </div>
  );
}
