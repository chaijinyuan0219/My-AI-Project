// Reserved POST contracts. No tools are exposed to the model. Before enabling any
// route, authenticate the caller and bind its store scope to verified sources.
export const capabilities = Object.freeze({
  "/api/drugs/search": { input: ["query"], source: "approved drug monographs" },
  "/api/products/recommend": { input: ["category"], source: "verified catalog and pharmacist rules" },
  "/api/analytics": { input: ["period", "metric"], source: "POS ledger" },
  "/api/marketing/copy": { input: ["campaignId"], source: "approved CRM campaign" },
  "/api/inventory/replenish": { input: ["sku", "days"], source: "ERP and POS" }
});
