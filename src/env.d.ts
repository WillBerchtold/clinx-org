/// <reference path="../.astro/types.d.ts" />

declare namespace App {
  /** Set by KPage while it draws a page, and read by the parts inside it. */
  interface Locals {
    /** True while the page's sections are drawn as rows that open. */
    kFold?: boolean;
    /** The page's date and source, handed from its head to the heading of its details. */
    kMeta?: { updated?: string | undefined; source?: import('./lib/kit').Source | undefined };
  }
}
