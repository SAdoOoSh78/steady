"use client";

// Loads a page's data in the browser. Each page keeps its original async `load` function
// (formerly a Server Component); this wrapper runs it, shows a skeleton meanwhile,
// follows redirects, shows "not found", hands errors to the nearest error boundary,
// and reloads whenever data is saved anywhere in the app.

import { Suspense, useEffect, useState, type ReactNode } from "react";
import { notFound as nextNotFound, useParams, useRouter, useSearchParams } from "next/navigation";
import Loading from "@/app/(app)/loading";
import { NotFoundSignal, RedirectSignal } from "@/lib/nav";
import { useDataVersion } from "@/lib/refresh";

export type SearchParams = Record<string, string | string[] | undefined>;
export interface PageArgs {
  params: Promise<Record<string, string>>;
  searchParams: Promise<SearchParams>;
}

type State = { node?: ReactNode; error?: Error; missing?: boolean };

function Loader({ load, title }: { load: (args: PageArgs) => Promise<ReactNode>; title?: string }) {
  const routeParams = useParams<Record<string, string>>();
  const search = useSearchParams();
  const router = useRouter();
  const version = useDataVersion();
  const [state, setState] = useState<State>({});
  const key = search.toString();

  useEffect(() => {
    if (title) document.title = `${title} · Steady`;
  }, [title]);

  useEffect(() => {
    let alive = true;
    const sp: SearchParams = {};
    for (const k of new Set(search.keys())) {
      const all = search.getAll(k);
      sp[k] = all.length > 1 ? all : all[0];
    }
    // Record pages use ?id= instead of a dynamic route segment, so the export stays static.
    const params = { ...routeParams, ...(search.get("id") ? { id: search.get("id")! } : {}) };
    load({ params: Promise.resolve(params), searchParams: Promise.resolve(sp) })
      .then((node) => alive && setState({ node }))
      .catch((e: unknown) => {
        if (!alive) return;
        if (e instanceof RedirectSignal) router.replace(e.path);
        else if (e instanceof NotFoundSignal) setState({ missing: true });
        else setState({ error: e instanceof Error ? e : new Error(String(e)) });
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version, load]);

  if (state.missing) nextNotFound();
  if (state.error) throw state.error;
  if (state.node === undefined) return <Loading />;
  return <>{state.node}</>;
}

export function ClientPage(props: { load: (args: PageArgs) => Promise<ReactNode>; title?: string }) {
  return (
    <Suspense fallback={<Loading />}>
      <Loader {...props} />
    </Suspense>
  );
}
