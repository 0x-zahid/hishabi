import React, { useEffect, useState } from 'react';
import { api } from '../api/client';

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSummary = async () => {
    try {
      setLoading(true);
      setError('');
      const summary = await api.getDashboardSummary();
      setData(summary);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard summary.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSummary();
  }, []);

  // Low-stock email reminder (lab final Q2). The server already sends it
  // automatically; this button lets the owner send it right now and see what happened.
  const [reminderBusy, setReminderBusy] = useState('');
  const [reminderMessage, setReminderMessage] = useState('');
  const [reminderError, setReminderError] = useState('');

  // Turns the server's reminder summary into one readable sentence.
  const describeReminder = (label, result) => {
    if (result.skipped_reason && result.recipients.length === 0) {
      return `${label}: ${result.skipped_reason}`;
    }
    const delivered = result.sent + result.logged;
    let text = `${label}: emailed ${delivered} recipient(s)`;
    if (result.recipients.length) text += ` (${result.recipients.join(', ')})`;
    if (result.logged > 0) text += '. SMTP is not set, so the email was written to the server log';
    if (result.failed > 0) text += `. ${result.failed} email(s) failed`;
    return `${text}.`;
  };

  // Emails the low-stock list to the owner right now.
  const sendReminder = async (kind) => {
    setReminderBusy(kind);
    setReminderMessage('');
    setReminderError('');
    try {
      const result = await api.sendLowStockReminder();
      setReminderMessage(describeReminder('Low-stock reminder', result));
    } catch (err) {
      setReminderError(err.message || 'Could not send the reminder.');
    } finally {
      setReminderBusy('');
    }
  };

  if (loading) {
    return (
      <div className="state-box">
        <div className="spinner"></div>
        <p>Loading dashboard metrics...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="state-box">
        <div className="error-banner">{error}</div>
        <button onClick={loadSummary} className="btn btn-primary">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Owner Dashboard</h1>
        <p className="page-subtitle">Real-time overview of your shop's operations</p>
      </div>

      {/* Low-stock email reminder: send it to the owner right now */}
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-title">Low-Stock Email Reminder</div>
        <p className="card-subtext" style={{ marginBottom: '0.75rem' }}>
          Sent automatically by the server. Use these buttons to send one right now.
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            className="btn btn-secondary"
            onClick={() => sendReminder('low-stock')}
            disabled={reminderBusy !== ''}
          >
            {reminderBusy === 'low-stock' ? 'Sending...' : 'Email low-stock list to owner'}
          </button>
        </div>
        {reminderMessage && (
          <div className="success-banner" style={{ marginTop: '0.75rem', marginBottom: 0 }}>
            {reminderMessage}
          </div>
        )}
        {reminderError && (
          <div className="error-banner" style={{ marginTop: '0.75rem', marginBottom: 0 }}>
            {reminderError}
          </div>
        )}
      </div>

      {/* Top Metric Cards */}
      <div className="grid-cards">
        {/* Section 1: Today's Sales */}
        <div className="card">
          <div className="card-title">Today's Sales Amount</div>
          <div className="card-value">BDT {data?.today_sales_amount || '0.00'}</div>
          <div className="card-subtext">{data?.today_sales_count || 0} transaction(s) today</div>
        </div>

        {/* Section 2: Customer Dues */}
        <div className="card">
          <div className="card-title">Total Customer Dues</div>
          <div className="card-value" style={{ color: data?.total_customer_dues > 0 ? 'var(--danger)' : 'var(--text)' }}>
            BDT {data?.total_customer_dues || '0.00'}
          </div>
          <div className="card-subtext">Outstanding receivables</div>
        </div>

        {/* Section 3: Low-Stock Products Count */}
        <div className="card">
          <div className="card-title">Low-Stock Alert</div>
          <div className="card-value" style={{ color: data?.low_stock_count > 0 ? 'var(--warning)' : 'var(--success)' }}>
            {data?.low_stock_count || 0}
          </div>
          <div className="card-subtext">Product(s) at or below threshold</div>
        </div>
      </div>

      {/* Section 3 Details: Low-Stock Products Table */}
      <div style={{ marginBottom: '2.5rem' }}>
        <h2 style={{ fontSize: '1.2rem', fontWeight: 600, marginBottom: '0.75rem' }}>
          Low-Stock Products ({data?.low_stock_count || 0})
        </h2>
        <div className="table-container">
          {data?.low_stock_products?.length === 0 ? (
            <div className="state-box">All products are adequately stocked!</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Product Name</th>
                  <th>Unit</th>
                  <th>Current Stock</th>
                  <th>Threshold</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data?.low_stock_products?.map((p) => (
                  <tr key={p.id}>
                    <td style={{ fontWeight: 600 }}>{p.name}</td>
                    <td>{p.unit}</td>
                    <td style={{ color: 'var(--danger)', fontWeight: 700 }}>{p.current_stock}</td>
                    <td>{p.low_stock_threshold}</td>
                    <td>
                      <span style={{ background: 'var(--danger-soft)', color: 'var(--danger-ink)', padding: '0.2rem 0.5rem', borderRadius: 4, fontSize: '0.75rem', fontWeight: 600 }}>
                        LOW STOCK
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Section 4: 10 Most Recent Transactions */}
      <div>
        <h2 style={{ fontSize: '1.2rem', fontWeight: 600, marginBottom: '0.75rem' }}>
          Recent Transactions
        </h2>
        <div className="table-container">
          {data?.recent_transactions?.length === 0 ? (
            <div className="state-box">No recent transactions recorded yet.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Type</th>
                  <th>Party / Item</th>
                  <th>Amount</th>
                  <th>Date & Time</th>
                </tr>
              </thead>
              <tbody>
                {data?.recent_transactions?.map((t) => (
                  <tr key={`${t.transaction_type}-${t.id}`}>
                    <td>#{t.id}</td>
                    <td>
                      <span style={{ textTransform: 'capitalize', fontWeight: 500 }}>
                        {t.transaction_type.replace('_', ' ')}
                      </span>
                    </td>
                    <td>{t.reference_name || '-'}</td>
                    <td style={{ fontWeight: 600 }}>{t.amount}</td>
                    <td style={{ color: 'var(--text-muted)' }}>
                      {new Date(t.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
