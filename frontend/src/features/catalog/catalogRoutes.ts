export type CatalogRoute =
  | { kind: "overview" }
  | { kind: "supplier-detail"; supplierId: string }
  | { kind: "invalid" };

export function parseCatalogRoute(pathname: string): CatalogRoute | null {
  if (pathname === "/catalog" || pathname === "/catalog/") {
    return { kind: "overview" };
  }
  if (!pathname.startsWith("/catalog/")) return null;

  const match = pathname.match(/^\/catalog\/suppliers\/([^/]+)\/?$/);
  if (!match) return { kind: "invalid" };

  try {
    return { kind: "supplier-detail", supplierId: decodeURIComponent(match[1]) };
  } catch {
    return { kind: "invalid" };
  }
}
