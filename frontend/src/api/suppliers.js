/**
 * API calls for suppliers.
 *
 * Every call goes through `apiRequest` from `client.js`, so the bearer token
 * and the error normalisation are handled in one place and never duplicated
 * here.
 */

import { apiRequest } from './client';

// Gets the list of suppliers. Empty filters are left out of the URL.
/**
 * List suppliers.
 */
export async function getSuppliers(params = {}) {
  const cleanParams = {};
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      cleanParams[k] = v;
    }
  });
  const qs = new URLSearchParams(cleanParams).toString();
  return apiRequest(`/api/v1/suppliers${qs ? `?${qs}` : ''}`);
}

// Sends a new supplier to the server to save.
/**
 * Create a supplier.
 */
export async function createSupplier(payload) {
  return apiRequest('/api/v1/suppliers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// Gets one supplier's details and purchase numbers.
/**
 * Get one supplier profile with its purchase statistics.
 */
export async function getSupplier(supplierId) {
  return apiRequest(`/api/v1/suppliers/${supplierId}`);
}

// Gets all the purchases bought from one supplier.
/**
 * List the purchases recorded for one supplier.
 */
export async function getSupplierPurchases(supplierId, params = {}) {
  const cleanParams = {};
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      cleanParams[k] = v;
    }
  });
  const qs = new URLSearchParams(cleanParams).toString();
  return apiRequest(
    `/api/v1/suppliers/${supplierId}/purchases${qs ? `?${qs}` : ''}`
  );
}

// Saves a new purchase from a supplier. The server adds the stock and works out the
// totals.
/**
 * Record a purchase from a supplier.
 *
 * The server recomputes every line total and the purchase total, raises each
 * product's stock and writes a stock movement and an audit row, all in one
 * transaction. `total_amount` is left out so the server's sum is used.
 */
export async function createPurchase(payload) {
  return apiRequest('/api/v1/purchases', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// Gets one purchase with its product lines.
/**
 * Get one purchase with its product lines.
 */
export async function getPurchase(purchaseId) {
  return apiRequest(`/api/v1/purchases/${purchaseId}`);
}
