/** Runs as the page is read, before it shows. React warns about scripts it adds
 *  later (they don't run), so there it's only text. Rendered by client
 *  components only, which know which of the two it is. */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
