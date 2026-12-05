"use client";

// Handles email confirmation links (PKCE `code` or `token_hash`) in the browser.

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { goTo } from "@/lib/nav";

function Callback() {
  const sp = useSearchParams();
  useEffect(() => {
    const code = sp.get("code");
    const tokenHash = sp.get("token_hash");
    const type = sp.get("type") as EmailOtpType | null;
    const supabase = createClient();
    (async () => {
      let ok = false;
      if (code) ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
      else if (tokenHash && type) ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;
      goTo(ok ? "/welcome" : "/login?error=link");
    })();
  }, [sp]);
  return <p className="py-24 text-center text-sm text-muted-foreground">Signing you in…</p>;
}

export default function AuthCallbackPage() {
  return (
    <Suspense>
      <Callback />
    </Suspense>
  );
}
