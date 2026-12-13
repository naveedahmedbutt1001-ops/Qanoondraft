"use client";

/** Last-resort boundary (errors in the root layout). Plain markup: no app CSS is guaranteed here. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: 32, color: "#252A32" }}>
        <h1 style={{ color: "#142B45" }}>Something went wrong</h1>
        <p>{process.env.NODE_ENV !== "production" ? error.message : "The server could not load this page."}</p>
        {error.digest && <p style={{ fontSize: 12 }}>Reference: {error.digest}</p>}
        <button onClick={reset} style={{ padding: "8px 16px" }}>Try again</button>
      </body>
    </html>
  );
}
