"use client";
import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Alert, Card, CardBody } from "@/components/ui/primitives";

/**
 * Error boundary for the signed-in area (portal and admin), so a server error
 * shows a readable message instead of a blank screen. In development Next.js
 * passes the real message; in production it passes only a digest, which you can
 * match against the server log.
 */
export default function PortalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  const dev = process.env.NODE_ENV !== "production";
  return (
    <Card className="mx-auto max-w-2xl">
      <CardBody className="space-y-4">
        <h1 className="font-serif text-2xl text-navy-900">Something went wrong on this page</h1>
        <Alert tone="error">
          {dev || !error.digest ? error.message || "Unknown error" : "The server could not load this page."}
        </Alert>
        {error.digest && <p className="text-xs text-muted">Reference: <code>{error.digest}</code> (search for it in the server log / terminal).</p>}
        {dev && /SERVICE_ROLE/i.test(error.message) && (
          <p className="text-sm text-ink">
            Open <code>.env.local</code> in the project folder, set <code>SUPABASE_SERVICE_ROLE_KEY</code> to the
            service_role (secret) key from Supabase → Project Settings → API keys, save, then stop and restart <code>npm run dev</code>.
          </p>
        )}
        <div className="flex gap-2">
          <Button onClick={reset}>Try again</Button>
          <Link href="/dashboard" className="inline-flex items-center rounded-md border border-line px-4 text-sm">Back to dashboard</Link>
        </div>
      </CardBody>
    </Card>
  );
}
