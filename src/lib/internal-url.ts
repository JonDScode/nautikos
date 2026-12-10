/**
 * Absolute URL for calling one of this app's own API routes from the server.
 *
 * Order: INTERNAL_BASE_URL if set; loopback on PORT when running as a Node
 * server (Docker / `next start`); otherwise the incoming request's origin
 * (Vercel, `next dev -p <port>`).
 */
export function internalUrl(request: Request, path: string): string {
  if (process.env.INTERNAL_BASE_URL) return new URL(path, process.env.INTERNAL_BASE_URL).toString();
  if (process.env.PORT && !process.env.VERCEL) return `http://127.0.0.1:${process.env.PORT}${path}`;
  return new URL(path, new URL(request.url).origin).toString();
}
