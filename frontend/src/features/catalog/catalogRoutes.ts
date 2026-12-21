export type CatalogRoute =
  | { kind: "overview" }
  | { kind: "supplier-detail"; supplierId: string };

export function parseCatalogRoute(pathname: string): CatalogRoute | null {
  if (pathname === "/catalog" || pathname === "/catalog/") {
    return { kind: "overview" };
  }

  const match = pathname.match(/^\/catalog\/suppliers\/([^/]+)\/?$/);
  if (!match) return null;

  let supplierId: string;
  try {
    supplierId = decodeURIComponent(match[1]);
  } catch {
    supplierId = match[1];
  }

  return { kind: "supplier-detail", supplierId };
}
