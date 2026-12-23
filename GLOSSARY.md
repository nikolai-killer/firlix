# Glossary

## Firlix
The product name of the inventory-count workspace. It is distinct from the company name Firlefanz.

## Firlefanz
The company name associated with the Firlix product. It is distinct from a **Supplier**, a business that provides catalog data.

## Supplier
A business that provides catalog data for products handled by Firlix. The domain term is **Supplier**; “Company” is a code-level name.

## Catalog item
A supplier-associated product record used to identify a product during an inventory-count session. Its identifying details include an article number and EAN.

## Inventory-count session
A named unit of work in which an operator counts inventory. Its item counts are not a persistent stock-on-hand balance.

## Session-summary CSV
An export of an inventory-count session’s matched-item counts and values. It does not contain the original scan attempts.

## Session import
The creation of a new inventory-count session from the counts and values in a session-summary CSV. The new session can be used to continue counting.

## Scan attempt
One barcode submission during an inventory-count session. Re-scanning the same barcode is a separate attempt. An attempt is matched, not found, or ambiguous.

## Scan undo
The removal of the most recent scan attempt from an inventory-count session. Each undo removes one attempt, even when the same barcode was scanned repeatedly.

## Matched scan
A scan attempt resolved to one catalog item. Matched scans contribute to that item's count and the session summary.

## Imported starting count
The quantity and value carried into a new inventory-count session for one catalog item by a session import. It is not a scan attempt and is unaffected by scan undo or count correction.

## Session total price
The sum of any imported starting values and the prices recorded at scan time for all matched scans still in the session.

## Count correction
The removal of a chosen number of matched scans for one catalog item from an inventory-count session. It does not change the catalog item or any other session.

## Not found
A scan attempt for which no catalog item can be identified. It remains part of the session's scan history but does not contribute to matched-item totals.

## Ambiguous
A scan attempt that cannot be resolved to one catalog item. It remains part of the session's scan history but does not contribute to matched-item totals.

## Scan span
The elapsed time from the first to the last scan attempt still in an inventory-count session. It includes breaks, including time between visits to the same session.

## Scan pace
The number of scan attempts after the first, per minute of scan span. The first attempt starts the clock.

## Longest scan gap
The longest elapsed time between consecutive scan attempts still in an inventory-count session.

## Scan match rate
The share of scan attempts still in an inventory-count session that matched a catalog item. Imported starting counts are not scan attempts.
