# Smart Purchase backend integration

The live Cloudflare website is static and does not deploy Google Apps Script. **The company owner must deploy the updated Code.gs separately** after validating against a dedicated test spreadsheet.

The complete, ready-to-review Code.gs was prepared from the uploaded backend source. To integrate manually, add the function in `SmartPurchase-Extension.gs` to the existing Code.gs and add `supplierSuggestions:mx8SupplierSuggestions_(u,d,events),` to the return object in `mx7List_(u,users)` immediately before `purchase:`.

Do not add the extension separately if using the already patched full Code.gs. These changes only derive suggestions from confirmed orders and inward deliveries, they do not add a new supplier master or duplicate financial writes.

Existing backend already validates request transitions, receipt remaining quantity, supplier rates, duplicate challans, user permissions, record-bank integrity, and receipt operation IDs. The record-bank commit and event history append are two writes, not a single transactional commit. Test failure/retry between them before production.

Do not use production credentials or real financial data for CI/browser smoke tests.
