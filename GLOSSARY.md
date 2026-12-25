# Glossary

## Firlix
The product name of the inventory-count workspace. It is distinct from the company name Firlefanz.

## Firlefanz
The company name associated with the Firlix product. It is distinct from a **Supplier**, a business that provides catalog data.

## Supplier
A business that provides catalog data for products handled by Firlix. The domain term is **Supplier**; “Company” is a code-level name.

## Catalog item
A product record in a Supplier’s live catalog, identified by its article number and EAN.

## Duplicate EAN
An EAN listed on more than one live **Catalog item**.

## Import EAN overlap
An EAN on a ready row in a Supplier CSV import that another **Supplier** already lists in the live catalog.

## Inventory-count session
A named unit of work in which an operator counts inventory. Its item counts are not a persistent stock-on-hand balance.

## Session summary row
The combined count and value for one recorded Supplier name, article number, and EAN within an inventory-count session. Changes to the description or unit price do not create a separate row.

## Session-summary CSV
An export of an inventory-count session’s matched-item counts and values. It does not contain the original scan attempts.

## Session import
The creation of a new inventory-count session from the item details, quantities, and values in a session-summary CSV, without requiring the items to exist in the live catalog.

## Scan attempt
One barcode submission during an inventory-count session. Re-scanning the same barcode is a separate attempt. An attempt is either an item lookup or a quantity scan.

## Scan undo
The removal of the most recent scan attempt from an inventory-count session, reversing its effect on the count, if any. Each undo removes one attempt, even when the same barcode was scanned repeatedly.

## Matched scan
An item lookup that resolved to one catalog item at scan time and keeps its own copy of the item details and price, unaffected by later catalog changes or deletion. It contributes one unit to the session count unless adjusted by a quantity scan or count correction.

## Quantity barcode
A barcode that represents a quantity for a preceding matched scan rather than identifying a catalog item.

## Quantity scan
A scan attempt that submits a quantity barcode. It either adjusts a matched scan's count or is rejected without changing the count.

## Imported starting count
The recorded item details, quantity, and value carried into a new inventory-count session by a session import. It is not a scan attempt and is unaffected by scan undo or count correction.

## Session total price
The sum of any imported starting values and the value of the units contributed by matched scans, using each scan's recorded unit price.

## Count correction
The removal of a chosen number of units contributed by matched scans for one session summary row. It does not change the catalog or any other session.

## Not found
An item lookup for which no catalog item can be identified. It remains part of the session's scan history but does not contribute to matched-item totals.

## Ambiguous
An item lookup that cannot be resolved to one catalog item. It remains part of the session's scan history but does not contribute to matched-item totals.

## Scan span
The elapsed time from the first to the last scan attempt still in an inventory-count session. It includes breaks, including time between visits to the same session.

## Scan pace
The number of scan attempts after the first, per minute of scan span. The first attempt starts the clock.

## Articles per minute
The net units contributed by all remaining matched scans, including the first, per minute of scan span. It reflects quantity scans and count corrections, excludes imported starting counts, and is undefined without a positive scan span.

## Longest scan gap
The longest elapsed time between consecutive scan attempts still in an inventory-count session.

## Scan match rate
The share of item lookups still in an inventory-count session that matched a catalog item. Quantity scans and imported starting counts are excluded.
