// Navigation helpers for the static (GitHub Pages) build.
// There is no server, so redirects and "not found" are signals that the page loader
// (src/components/client-page.tsx) turns into client-side navigation.

/** Base path the app is served under, e.g. "/steady" on GitHub Pages; "" locally. */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export class RedirectSignal extends Error {
  constructor(public readonly path: string) {
    super(`Redirect to ${path}`);
    this.name = "RedirectSignal";
  }
}

export class NotFoundSignal extends Error {
  constructor() {
    super("Not found");
    this.name = "NotFoundSignal";
  }
}

/** Used while loading a page: stops loading and sends the visitor elsewhere. */
export function redirect(path: string): never {
  throw new RedirectSignal(path);
}

/** Used while loading a page: shows the not-found screen. */
export function notFound(): never {
  throw new NotFoundSignal();
}

/** Prefixes an in-app path with the base path and the trailing slash the static export uses. */
export function withBase(path: string): string {
  const [p, q] = path.split(/(?=[?#])/, 2);
  const slash = p.endsWith("/") ? p : `${p}/`;
  return `${BASE_PATH}${slash}${q ?? ""}`;
}

/** Full page navigation, used after sign-in, sign-out and onboarding so all cached state resets. */
export function goTo(path: string): never {
  if (typeof window !== "undefined") window.location.assign(withBase(path));
  return undefined as never;
}

/** A public file (icon, manifest) under the base path. */
export function asset(path: string): string {
  return `${BASE_PATH}${path}`;
}
