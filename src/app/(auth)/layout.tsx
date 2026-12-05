"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { asset } from "@/lib/nav";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  // Already signed in: go straight to the app.
  useEffect(() => {
    createClient().auth.getSession().then(({ data }) => {
      if (data.session) router.replace("/dashboard");
    });
  }, [router]);

  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center justify-center gap-2 text-lg font-semibold tracking-tight">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={asset("/icon.svg")} alt="" className="size-7 rounded-md" />
          Steady
        </div>
        {children}
        <p className="mt-8 text-center text-xs text-muted-foreground">
          Private by design: no ads, no tracking, no sharing. Your records are only readable by your account.
        </p>
      </div>
    </div>
  );
}
