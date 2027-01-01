import { isValidPageType, normalizePageType, PAGE_LAYOUT_IDS, PAGE_TYPES_BY_SECTION } from "@/lib/constants";

/**
 * Checks a page's section / type / layout before it is saved (create, update, import).
 * Returns the normalized page type (retired types become their replacement) or an error message.
 */
export function checkPageShape(section: string, pageType: string, layout?: string | null): { pageType: string } | { error: string } {
  if (!isValidPageType(section, pageType)) {
    const valid = (PAGE_TYPES_BY_SECTION[section] ?? []).map((t) => t.id).join(", ");
    return { error: `pageType "${pageType}" is not a page type of section "${section}". Valid: ${valid}.` };
  }
  if (layout != null && !PAGE_LAYOUT_IDS.includes(layout)) {
    return { error: `layout "${layout}" is not a layout. Valid: ${PAGE_LAYOUT_IDS.join(", ")}.` };
  }
  return { pageType: normalizePageType(pageType) };
}
