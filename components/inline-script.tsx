"use client";

/**
 * Inline script that runs while the HTML is parsed, without React 19's
 * client-side script warning. Prevents a flash of the wrong theme.
 */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
