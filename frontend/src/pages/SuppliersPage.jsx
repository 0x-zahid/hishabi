import React, { useEffect, useState } from 'react';
import { getProducts } from '../api/products';
import {
  createPurchase,
  createSupplier,
  getPurchase,
  getSupplier,
  getSupplierPurchases,
  getSuppliers,
} from '../api/suppliers';

/**
 * Supplier management page.
 *
 * The table lists every supplier with their phone number and contact
 * details. Clicking a supplier opens their profile: the purchase statistics
 * from `/api/v1/suppliers/{id}` and the purchases recorded for them from
 * `/api/v1/suppliers/{id}/purchases`.
 *
 * The profile also records a new purchase (`POST /api/v1/purchases`). The
 * server raises each product's stock, so after saving the page reloads the
 * products and shows the stock before and after, as the server reports it.
 */

// Removes extra zeros from a quantity ('2.000' -> '2', '1.500' -> '1.5').
/** "2.000" -> "2", "1.500" -> "1.5": quantities without trailing zeros. */
function formatQty(value) {
  const text = String(value ?? '');
  return text.includes('.') ? text.replace(/\.?0+$/, '') : text;
}

// Shows a quick line total (quantity x cost) in paisa. The server works out the real
// total.
/**
 * Preview of a line total in BDT, using whole paisa and thousandths of a unit
 * so no floating-point error shows. The server recomputes the real total.
 */
function previewLineTotal(quantity, unitCost) {
  const q = Math.round(Number(quantity) * 1000);
  const c = Math.round(Number(unitCost) * 100);
  if (!Number.isFinite(q) || !Number.isFinite(c) || q <= 0 || c < 0) return null;
  return Math.round((q * c) / 1000); // paisa
}

// Turns paisa into taka text with 2 decimals (1250 -> '12.50').
function paisaToText(paisa) {
  return (paisa / 100).toFixed(2);
}

const EMPTY_LINE = { product_id: '', quantity: '', unit_cost: '' };

const EMPTY_SUPPLIER = {
  name: '',
  phone: '',
  email: '',
  contact_person: '',
  address: '',
};

// The suppliers page: list suppliers, add a new one, open a profile, and record a
// purchase from a supplier.
export default function SuppliersPage() {
  const [suppliers, setSuppliers] = useState([]);
  const [total, setTotal] = useState(0);
  const [skip, setSkip] = useState(0);
  const [search, setSearch] = useState('');
  const limit = 20;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Create form
  const [form, setForm] = useState(EMPTY_SUPPLIER);
  const [saving, setSaving] = useState(false);

  // Profile modal
  const [selected, setSelected] = useState(null);
  const [profile, setProfile] = useState(null);
  const [purchases, setPurchases] = useState([]);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');

  // Purchase line items shown under a purchase row: { [purchaseId]: items[] | 'loading' }
  const [openPurchases, setOpenPurchases] = useState({});

  // Record-a-purchase form
  const [products, setProducts] = useState([]);
  const [lines, setLines] = useState([EMPTY_LINE]);
  const [invoiceNo, setInvoiceNo] = useState('');
  const [note, setNote] = useState('');
  const [purchaseSaving, setPurchaseSaving] = useState(false);
  const [purchaseError, setPurchaseError] = useState('');
  const [stockChanges, setStockChanges] = useState(null);

  // Loads one page of suppliers (with search).
  const fetchSuppliers = async (currentSkip = 0, currentSearch = '') => {
    try {
      setLoading(true);
      setError('');
      const res = await getSuppliers({
        skip: currentSkip,
        limit,
        search: currentSearch,
      });
      setSuppliers(res?.items || []);
      setTotal(res?.total || 0);
      setSkip(currentSkip);
    } catch (err) {
      setError(err.message || 'Failed to load suppliers.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSuppliers(0);
  }, []);

  // Runs when the add-supplier form is sent: checks the name and saves the new supplier.
  const handleCreate = async (event) => {
    event.preventDefault();
    if (!form.name.trim()) {
      setError('A supplier needs a name.');
      return;
    }
    try {
      setSaving(true);
      setError('');
      setSuccess('');
      const created = await createSupplier({
        name: form.name.trim(),
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        contact_person: form.contact_person.trim() || null,
        address: form.address.trim() || null,
      });
      setSuccess(`Supplier "${created.name}" was created.`);
      setForm(EMPTY_SUPPLIER);
      fetchSuppliers(0);
    } catch (err) {
      setError(err.message || 'Failed to create the supplier.');
    } finally {
      setSaving(false);
    }
  };

  // Loads the products for the purchase form dropdown.
  const loadProducts = async () => {
    const res = await getProducts({ limit: 100 });
    const items = res?.items || [];
    setProducts(items);
    return items;
  };

  // Loads a supplier's details and purchases again.
  const reloadProfile = async (supplierId) => {
    const [detailRes, purchasesRes] = await Promise.all([
      getSupplier(supplierId),
      getSupplierPurchases(supplierId),
    ]);
    setProfile(detailRes);
    setPurchases(purchasesRes?.items || []);
  };

  // Clears the purchase form.
  const resetPurchaseForm = () => {
    setLines([EMPTY_LINE]);
    setInvoiceNo('');
    setNote('');
    setPurchaseError('');
  };

  // Opens a supplier's profile and loads their details, purchases and products.
  const openProfile = async (supplier) => {
    setSelected(supplier);
    setProfile(null);
    setPurchases([]);
    setOpenPurchases({});
    setStockChanges(null);
    resetPurchaseForm();
    setProfileError('');
    setProfileLoading(true);
    try {
      await Promise.all([reloadProfile(supplier.id), loadProducts()]);
    } catch (err) {
      setProfileError(err.message || 'Failed to load the supplier profile.');
    } finally {
      setProfileLoading(false);
    }
  };

  // Shows or hides the product lines of one purchase.
  const togglePurchaseItems = async (purchaseId) => {
    if (openPurchases[purchaseId]) {
      const next = { ...openPurchases };
      delete next[purchaseId];
      setOpenPurchases(next);
      return;
    }
    setOpenPurchases((prev) => ({ ...prev, [purchaseId]: 'loading' }));
    try {
      const detail = await getPurchase(purchaseId);
      setOpenPurchases((prev) => ({ ...prev, [purchaseId]: detail?.items || [] }));
    } catch (err) {
      setOpenPurchases((prev) => ({ ...prev, [purchaseId]: [] }));
      setProfileError(err.message || 'Failed to load the purchase items.');
    }
  };

  // Finds a product in the loaded list by its id.
  const productById = (id) => products.find((p) => String(p.id) === String(id));

  // Changes one field of a purchase line. Picking a product fills in its usual purchase
  // price.
  const updateLine = (index, field, value) => {
    setPurchaseError('');
    setLines((prev) =>
      prev.map((line, i) => {
        if (i !== index) return line;
        const next = { ...line, [field]: value };
        // Picking a product fills in its usual purchase price.
        if (field === 'product_id') {
          const product = productById(value);
          next.unit_cost = product ? String(product.purchase_price ?? '') : '';
        }
        return next;
      })
    );
  };

  const purchaseTotalPaisa = lines.reduce((sum, line) => {
    const t = previewLineTotal(line.quantity, line.unit_cost);
    return t === null ? sum : sum + t;
  }, 0);

  // Runs when the purchase form is sent: checks each line, saves the purchase, and shows
  // the stock before and after.
  const handleRecordPurchase = async (event) => {
    event.preventDefault();
    setPurchaseError('');
    setStockChanges(null);

    const filled = lines.filter((l) => l.product_id || l.quantity || l.unit_cost);
    if (filled.length === 0) {
      setPurchaseError('Add at least one product.');
      return;
    }
    for (const [i, line] of filled.entries()) {
      if (!line.product_id) {
        setPurchaseError(`Line ${i + 1}: choose a product.`);
        return;
      }
      if (!(Number(line.quantity) > 0)) {
        setPurchaseError(`Line ${i + 1}: quantity must be more than 0.`);
        return;
      }
      if (line.unit_cost === '' || !(Number(line.unit_cost) >= 0)) {
        setPurchaseError(`Line ${i + 1}: enter the unit cost.`);
        return;
      }
    }
    const ids = filled.map((l) => String(l.product_id));
    if (new Set(ids).size !== ids.length) {
      setPurchaseError('Each product can appear only once. Combine the quantities into one line.');
      return;
    }

    // Stock before, so the result can show before -> after.
    const before = Object.fromEntries(
      filled.map((l) => [String(l.product_id), productById(l.product_id)?.current_stock])
    );

    try {
      setPurchaseSaving(true);
      const created = await createPurchase({
        supplier_id: selected.id,
        items: filled.map((l) => ({
          product_id: Number(l.product_id),
          quantity: String(l.quantity),
          unit_cost: String(l.unit_cost),
        })),
        invoice_no: invoiceNo.trim() || null,
        note: note.trim() || null,
      });

      const [freshProducts] = await Promise.all([loadProducts(), reloadProfile(selected.id)]);
      setStockChanges({
        purchaseId: created?.id,
        total: created?.total_amount,
        rows: filled.map((l) => {
          const fresh = freshProducts.find((p) => String(p.id) === String(l.product_id));
          return {
            id: l.product_id,
            name: fresh?.name || productById(l.product_id)?.name,
            unit: fresh?.unit || '',
            added: l.quantity,
            before: before[String(l.product_id)],
            after: fresh?.current_stock,
          };
        }),
      });
      resetPurchaseForm();
    } catch (err) {
      setPurchaseError(err.message || 'Failed to record the purchase.');
    } finally {
      setPurchaseSaving(false);
    }
  };

  const totalPages = Math.ceil(total / limit);
  const currentPage = Math.floor(skip / limit) + 1;

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Suppliers</h1>
        <p className="page-subtitle">Who you buy from and what you have bought from them</p>
      </div>

      {error && <div className="error-banner">{error}</div>}
      {success && <div className="success-banner">{success}</div>}

      {/* Filter Bar */}
      <div className="filter-bar">
        <div className="form-group">
          <label className="form-label">Search</label>
          <input
            type="text"
            className="form-input"
            style={{ width: '220px' }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, phone or contact person"
          />
        </div>

        <button
          onClick={() => fetchSuppliers(0, search)}
          className="btn btn-primary"
          disabled={loading}
        >
          {loading ? 'Filtering...' : 'Search'}
        </button>
      </div>

      {/* Table */}
      <div className="table-container">
        {loading ? (
          <div className="state-box">
            <div className="spinner"></div>
            <p>Loading suppliers...</p>
          </div>
        ) : suppliers.length === 0 ? (
          <div className="state-box">No suppliers found. Add your first supplier below.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                <th>Contact Person</th>
                <th>Email</th>
                <th>Address</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {suppliers.map((supplier) => (
                <tr
                  key={supplier.id}
                  style={{ cursor: 'pointer' }}
                  onClick={() => openProfile(supplier)}
                >
                  <td style={{ fontWeight: 600 }}>{supplier.name}</td>
                  <td>{supplier.phone || '-'}</td>
                  <td>{supplier.contact_person || '-'}</td>
                  <td style={{ color: 'var(--text-muted)' }}>{supplier.email || '-'}</td>
                  <td style={{ color: 'var(--text-muted)' }}>{supplier.address || '-'}</td>
                  <td>
                    <button
                      className="btn btn-secondary"
                      style={{ padding: '0.2rem 0.6rem', fontSize: '0.8rem' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        openProfile(supplier);
                      }}
                    >
                      View purchases
                    </button>{' '}
                    <button
                      className="btn btn-primary"
                      style={{ padding: '0.2rem 0.6rem', fontSize: '0.8rem' }}
                      onClick={async (e) => {
                        e.stopPropagation();
                        await openProfile(supplier);
                        document.getElementById('record-purchase')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                    >
                      Record purchase
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem' }}>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Showing {skip + 1}–{Math.min(skip + limit, total)} of {total} suppliers
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              className="btn btn-secondary"
              disabled={skip === 0 || loading}
              onClick={() => fetchSuppliers(Math.max(0, skip - limit), search)}
            >
              Previous
            </button>
            <span style={{ display: 'flex', alignItems: 'center', padding: '0 0.5rem', fontSize: '0.9rem' }}>
              Page {currentPage} of {totalPages}
            </span>
            <button
              className="btn btn-secondary"
              disabled={skip + limit >= total || loading}
              onClick={() => fetchSuppliers(skip + limit, search)}
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Create Form */}
      <div className="card">
        <div className="card-title">Add a supplier</div>
        <p className="card-subtext" style={{ marginBottom: '1rem' }}>
          Only the name is required. The phone number must be unique when it is given.
        </p>

        <form onSubmit={handleCreate}>
          <div
            style={{
              display: 'flex',
              gap: '1rem',
              flexWrap: 'wrap',
              alignItems: 'flex-end',
              marginBottom: '1rem',
            }}
          >
            <div className="form-group">
              <label className="form-label">Name</label>
              <input
                type="text"
                className="form-input"
                style={{ width: '220px' }}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Phone</label>
              <input
                type="text"
                className="form-input"
                style={{ width: '160px' }}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="01811000001"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Contact person</label>
              <input
                type="text"
                className="form-input"
                style={{ width: '180px' }}
                value={form.contact_person}
                onChange={(e) => setForm({ ...form, contact_person: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Email</label>
              <input
                type="email"
                className="form-input"
                style={{ width: '200px' }}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Address</label>
              <input
                type="text"
                className="form-input"
                style={{ width: '200px' }}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Creating...' : 'Create supplier'}
          </button>
        </form>
      </div>

      {/* Supplier Profile Modal */}
      {selected && (
        <div className="modal-overlay" onClick={() => setSelected(null)}>
          <div
            className="modal-content"
            style={{ maxWidth: '880px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>
                {profile?.name || selected.name}
              </h2>
              <button
                onClick={() => setSelected(null)}
                style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer' }}
              >
                &times;
              </button>
            </div>

            {profileLoading ? (
              <div className="state-box">
                <div className="spinner"></div>
                <p>Loading supplier profile...</p>
              </div>
            ) : (
              <>
                {profileError && <div className="error-banner">{profileError}</div>}

                {/* Contact details */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '0.75rem',
                    marginBottom: '1.25rem',
                    fontSize: '0.85rem',
                  }}
                >
                  <div><strong>Phone:</strong> {profile?.phone || '-'}</div>
                  <div><strong>Email:</strong> {profile?.email || '-'}</div>
                  <div><strong>Contact person:</strong> {profile?.contact_person || '-'}</div>
                  <div><strong>Address:</strong> {profile?.address || '-'}</div>
                </div>

                {/* Purchase statistics */}
                <div className="grid-cards" style={{ marginBottom: '1.5rem' }}>
                  <div className="card">
                    <div className="card-title">Purchases</div>
                    <div className="card-value" style={{ fontSize: '1.25rem' }}>
                      {profile?.purchase_count ?? 0}
                    </div>
                    <div className="card-subtext">Recorded purchases</div>
                  </div>
                  <div className="card">
                    <div className="card-title">Total Purchased</div>
                    <div className="card-value" style={{ fontSize: '1.25rem' }}>
                      BDT {profile?.total_purchased ?? '-'}
                    </div>
                    <div className="card-subtext">Computed by the server</div>
                  </div>
                </div>

                {/* Purchases */}
                <h3 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: '0.5rem' }}>
                  Purchases
                </h3>
                <div className="table-container">
                  {purchases.length === 0 ? (
                    <div className="state-box">No purchases recorded for this supplier.</div>
                  ) : (
                    <table>
                      <thead>
                        <tr>
                          <th>ID</th>
                          <th>Date</th>
                          <th>Invoice</th>
                          <th>Items</th>
                          <th>Total</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {purchases.map((purchase) => {
                          const opened = openPurchases[purchase.id];
                          return (
                            <React.Fragment key={purchase.id}>
                              <tr>
                                <td>#{purchase.id}</td>
                                <td>{new Date(purchase.created_at).toLocaleString()}</td>
                                <td>{purchase.invoice_no || '-'}</td>
                                <td>{purchase.item_count ?? 0}</td>
                                <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                                  BDT {purchase.total_amount}
                                </td>
                                <td>
                                  <button
                                    className="btn btn-secondary"
                                    style={{ padding: '0.2rem 0.6rem', fontSize: '0.8rem', whiteSpace: 'nowrap' }}
                                    onClick={() => togglePurchaseItems(purchase.id)}
                                  >
                                    {opened ? 'Hide items' : 'View items'}
                                  </button>
                                </td>
                              </tr>
                              {opened && (
                                <tr>
                                  <td colSpan={6} style={{ background: 'var(--bg, #f8fafc)' }}>
                                    {opened === 'loading' ? (
                                      <span style={{ color: 'var(--text-muted)' }}>Loading items...</span>
                                    ) : opened.length === 0 ? (
                                      <span style={{ color: 'var(--text-muted)' }}>No items.</span>
                                    ) : (
                                      opened.map((item) => (
                                        <div key={item.id} style={{ marginBottom: '0.2rem' }}>
                                          <strong>{item.product_name || `Product #${item.product_id}`}</strong>
                                          <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                                            {' '}
                                            {formatQty(item.quantity)} {item.unit || ''} × BDT {item.unit_cost} = BDT{' '}
                                            {item.line_total}
                                          </span>
                                        </div>
                                      ))
                                    )}
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>

                {/* Stock result of the purchase just recorded */}
                {stockChanges && (
                  <div className="success-banner" style={{ marginTop: '1.25rem' }}>
                    <div style={{ fontWeight: 600, marginBottom: '0.35rem' }}>
                      Purchase #{stockChanges.purchaseId} recorded (BDT {stockChanges.total}). Stock updated:
                    </div>
                    {stockChanges.rows.map((row) => (
                      <div key={row.id}>
                        <strong>{row.name}</strong>: {formatQty(row.before)} → {formatQty(row.after)} {row.unit}{' '}
                        <span style={{ opacity: 0.8 }}>(+{formatQty(row.added)})</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Record a purchase */}
                <div id="record-purchase" className="card" style={{ marginTop: '1.25rem' }}>
                  <div className="card-title">Record a purchase</div>
                  <p className="card-subtext" style={{ marginBottom: '1rem' }}>
                    Goods bought from {profile?.name || selected.name}. Saving adds the quantities to stock.
                  </p>

                  {purchaseError && <div className="error-banner">{purchaseError}</div>}

                  {products.length === 0 ? (
                    <div className="state-box">No active products. Add a product on the Products page first.</div>
                  ) : (
                    <form onSubmit={handleRecordPurchase}>
                      <table style={{ width: '100%', marginBottom: '0.75rem' }}>
                        <thead>
                          <tr>
                            <th>Product</th>
                            <th>Quantity</th>
                            <th>Unit cost (BDT)</th>
                            <th>Line total</th>
                            <th></th>
                          </tr>
                        </thead>
                        <tbody>
                          {lines.map((line, index) => {
                            const product = productById(line.product_id);
                            const lineTotal = previewLineTotal(line.quantity, line.unit_cost);
                            return (
                              <tr key={index}>
                                <td>
                                  <select
                                    className="form-input"
                                    style={{ width: '100%', minWidth: '180px' }}
                                    value={line.product_id}
                                    onChange={(e) => updateLine(index, 'product_id', e.target.value)}
                                    disabled={purchaseSaving}
                                  >
                                    <option value="">Choose a product</option>
                                    {products.map((p) => (
                                      <option key={p.id} value={p.id}>
                                        {p.name} (stock {formatQty(p.current_stock)} {p.unit})
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                    <input
                                      type="number"
                                      min="0"
                                      step="0.001"
                                      className="form-input"
                                      style={{ width: '90px' }}
                                      value={line.quantity}
                                      onChange={(e) => updateLine(index, 'quantity', e.target.value)}
                                      disabled={purchaseSaving}
                                    />
                                    <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                                      {product?.unit || ''}
                                    </span>
                                  </div>
                                </td>
                                <td>
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    className="form-input"
                                    style={{ width: '100px' }}
                                    value={line.unit_cost}
                                    onChange={(e) => updateLine(index, 'unit_cost', e.target.value)}
                                    disabled={purchaseSaving}
                                  />
                                </td>
                                <td style={{ whiteSpace: 'nowrap' }}>
                                  {lineTotal === null ? '-' : `BDT ${paisaToText(lineTotal)}`}
                                </td>
                                <td>
                                  {lines.length > 1 && (
                                    <button
                                      type="button"
                                      className="btn btn-secondary"
                                      style={{ padding: '0.2rem 0.5rem', fontSize: '0.8rem' }}
                                      onClick={() => setLines(lines.filter((_, i) => i !== index))}
                                      disabled={purchaseSaving}
                                      title="Remove this line"
                                    >
                                      ✕
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>

                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ marginBottom: '1rem' }}
                        onClick={() => setLines([...lines, EMPTY_LINE])}
                        disabled={purchaseSaving}
                      >
                        + Add another product
                      </button>

                      <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
                        <div className="form-group">
                          <label className="form-label">Invoice no. (optional)</label>
                          <input
                            type="text"
                            className="form-input"
                            style={{ width: '160px' }}
                            value={invoiceNo}
                            onChange={(e) => setInvoiceNo(e.target.value)}
                            placeholder="INV-002"
                            disabled={purchaseSaving}
                          />
                        </div>
                        <div className="form-group">
                          <label className="form-label">Note (optional)</label>
                          <input
                            type="text"
                            className="form-input"
                            style={{ width: '260px' }}
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            disabled={purchaseSaving}
                          />
                        </div>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ fontWeight: 600 }}>
                          Total: BDT {paisaToText(purchaseTotalPaisa)}
                          <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                            {' '}
                            (the server recalculates it)
                          </span>
                        </div>
                        <button type="submit" className="btn btn-primary" disabled={purchaseSaving}>
                          {purchaseSaving ? 'Saving...' : 'Record purchase & add to stock'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                <div style={{ marginTop: '1.5rem', textAlign: 'right' }}>
                  <button onClick={() => setSelected(null)} className="btn btn-primary">
                    Close
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
