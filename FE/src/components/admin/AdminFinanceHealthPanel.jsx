import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  CreditCard,
  DollarSign,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Sliders,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { adminApi } from '../../services/adminApi';
import {
  exportAiRunsCsv,
  exportAppointmentsCsv,
  exportPatientsCsv,
  openExecutivePdfReport,
} from '../../utils/adminExport';

const PAYMENT_LABELS = {
  sinpe_movil: 'SINPE Móvil',
  card: 'Tarjeta',
  transfer: 'Transferencia',
  cash: 'Efectivo',
  insurance: 'Seguro Médico',
};

const SPECIALTY_TARIFFS_USD = [
  { id: 'general', name: 'Medicina General', regex: /medicina\s+general|atenci[oó]n\s+primaria/i, avgUsd: 65, color: '#0D9488' },
  { id: 'dental', name: 'Odontología 3D', regex: /odontolog|ortodon|dent/i, avgUsd: 115, color: '#0891B2' },
  { id: 'imaging', name: 'Imágenes Médicas', regex: /im[aá]genes|radiolog|ultrasonid|rayos/i, avgUsd: 140, color: '#2563EB' },
  { id: 'physio', name: 'Fisioterapia 3D', regex: /fisioterap|rehabilitaci[oó]n|kinesiol/i, avgUsd: 75, color: '#7C3AED' },
  { id: 'nutrition', name: 'Nutrición Clínica', regex: /nutrici[oó]n|diet[eé]t|metabolis/i, avgUsd: 70, color: '#059669' },
];

export default function AdminFinanceHealthPanel({
  user,
  dashboard,
  patients = [],
  appointments = [],
  aiRuns = [],
  systemHealth = null,
  onRefreshHealth,
  refreshingHealth = false,
}) {
  const [currency, setCurrency] = useState('CRC'); // 'CRC' | 'USD'
  const [occupancyBoostPct, setOccupancyBoostPct] = useState(20);
  const [extraTelehealthPerMonth, setExtraTelehealthPerMonth] = useState(25);
  const [extraSpecialists, setExtraSpecialists] = useState(1);

  // Estado de Finanzas en Tiempo Real conectado a MySQL + Hacienda CR + FinOps IA
  const [liveFinance, setLiveFinance] = useState(null);
  const [loadingFinance, setLoadingFinance] = useState(true);
  const [showNewTx, setShowNewTx] = useState(false);
  const [savingTx, setSavingTx] = useState(false);
  const [txError, setTxError] = useState('');
  const [txForm, setTxForm] = useState({
    tx_type: 'income',
    category: 'Medicina General',
    description: '',
    amount: '',
    payment_method: 'sinpe_movil',
    status: 'paid',
  });

  const loadLiveFinance = useCallback(async () => {
    setLoadingFinance(true);
    try {
      const res = await adminApi.getLiveFinance();
      if (res?.data) setLiveFinance(res.data);
    } catch {
      // mantiene datos previos si falla red
    } finally {
      setLoadingFinance(false);
    }
  }, []);

  useEffect(() => {
    loadLiveFinance();
    const id = setInterval(loadLiveFinance, 20000);
    return () => clearInterval(id);
  }, [loadLiveFinance]);

  const handleCreateTx = async (e) => {
    e.preventDefault();
    setTxError('');
    const num = Number(txForm.amount);
    if (!txForm.description.trim() || !Number.isFinite(num) || num <= 0) {
      setTxError('Ingresa una descripción y un monto válido mayor a cero.');
      return;
    }
    setSavingTx(true);
    try {
      await adminApi.createFinancialTransaction({
        tx_type: txForm.tx_type,
        category: txForm.category,
        description: txForm.description.trim(),
        amount: num,
        currency,
        payment_method: txForm.payment_method,
        status: txForm.status,
      });
      setTxForm((prev) => ({ ...prev, description: '', amount: '' }));
      setShowNewTx(false);
      await loadLiveFinance();
    } catch (err) {
      setTxError(err?.message || 'No se pudo registrar el movimiento financiero.');
    } finally {
      setSavingTx(false);
    }
  };

  const handleTxStatus = async (id, status) => {
    try {
      await adminApi.updateFinancialTransactionStatus(id, status);
      await loadLiveFinance();
    } catch {
      // ignore
    }
  };

  const sellRate =
    Number(liveFinance?.exchange_rate?.sell_rate) ||
    Number(dashboard?.exchange_rate?.sell_rate) ||
    505;
  const buyRate =
    Number(liveFinance?.exchange_rate?.buy_rate) ||
    Number(dashboard?.exchange_rate?.buy_rate) ||
    498;
  const rateSource =
    liveFinance?.exchange_rate?.source ||
    dashboard?.exchange_rate?.source ||
    'Ministerio de Hacienda CR';

  const formatMoney = (usdAmount) => {
    const val = Number(usdAmount) || 0;
    if (currency === 'USD') {
      return `$${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    return `₡${Math.round(val * sellRate).toLocaleString('es-CR')}`;
  };

  // Desglose real de ingresos por especialidad desde MySQL (respaldo si aún está cargando)
  const financialBreakdown = useMemo(() => {
    if (Array.isArray(liveFinance?.by_specialty) && liveFinance.by_specialty.length > 0) {
      return liveFinance.by_specialty.map((row) => {
        const matched = SPECIALTY_TARIFFS_USD.find((s) => s.regex.test(row.category)) || SPECIALTY_TARIFFS_USD[0];
        return {
          id: row.category,
          name: row.category,
          color: matched.color,
          visits: row.count,
          monthlyUsd: Number(row.total_usd) || 0,
          paidUsd: Number(row.paid_usd) || 0,
          pendingUsd: Number(row.pending_usd) || 0,
        };
      });
    }
    const validAppts = appointments.filter((a) => a.status !== 'cancelled');
    return SPECIALTY_TARIFFS_USD.map((spec) => {
      const specAppts = validAppts.filter((a) =>
        spec.regex.test(a.medical_area || a.doctor?.specialty || '')
      ).length;
      return {
        ...spec,
        visits: specAppts,
        monthlyUsd: specAppts * spec.avgUsd,
        paidUsd: 0,
        pendingUsd: specAppts * spec.avgUsd,
      };
    });
  }, [liveFinance?.by_specialty, appointments]);

  const financeSummary = liveFinance?.summary || null;
  const liveTransactions = Array.isArray(liveFinance?.transactions) ? liveFinance.transactions : [];

  const currentMonthlyUsd = useMemo(
    () =>
      financeSummary
        ? Number(financeSummary.paid_income_usd) + Number(financeSummary.pending_income_usd)
        : financialBreakdown.reduce((acc, item) => acc + item.monthlyUsd, 0),
    [financeSummary, financialBreakdown]
  );

  const projectedMonthlyUsd = useMemo(() => {
    const withOccupancy = currentMonthlyUsd * (1 + occupancyBoostPct / 100);
    const telehealthAdded = extraTelehealthPerMonth * 55;
    const specialistsAdded = extraSpecialists * 3800;
    return withOccupancy + telehealthAdded + specialistsAdded;
  }, [currentMonthlyUsd, occupancyBoostPct, extraTelehealthPerMonth, extraSpecialists]);

  const deltaMonthlyUsd = Math.max(0, projectedMonthlyUsd - currentMonthlyUsd);
  const maxBarUsd = Math.max(1, ...financialBreakdown.map((f) => f.monthlyUsd));

  const services = Array.isArray(systemHealth?.services) ? systemHealth.services : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
      {/* 1. CENTRO DE EXPORTACIÓN EJECUTIVA (PDF + CSV) */}
      <section className="higea-card" style={{ padding: '1.25rem 1.35rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.32rem', fontSize: '0.7rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            <Download size={13} /> Reportería Corporativa
          </div>
          <h3 style={{ margin: '0.15rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.08rem', color: '#0F172A' }}>
            Informes de Junta Directiva y Exportación de Datos
          </h3>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: '#64748B' }}>
            Descarga reportes ejecutivos listos para imprimir en PDF o tablas CSV compatibles con Excel.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button
            type="button"
            onClick={() => openExecutivePdfReport({ user, dashboard, patients, appointments, systemHealth })}
            className="btn-primary"
            style={{ padding: '0.58rem 0.98rem', fontSize: '0.8rem' }}
          >
            <FileText size={15} /> Informe Ejecutivo PDF
          </button>
          <button
            type="button"
            onClick={() => exportPatientsCsv(patients)}
            className="btn-ghost-light"
            style={{ padding: '0.58rem 0.86rem', fontSize: '0.78rem' }}
          >
            <FileSpreadsheet size={14} /> Pacientes CSV
          </button>
          <button
            type="button"
            onClick={() => exportAppointmentsCsv(appointments)}
            className="btn-ghost-light"
            style={{ padding: '0.58rem 0.86rem', fontSize: '0.78rem' }}
          >
            <FileSpreadsheet size={14} /> Citas CSV
          </button>
          <button
            type="button"
            onClick={() => exportAiRunsCsv(aiRuns)}
            className="btn-ghost-light"
            style={{ padding: '0.58rem 0.86rem', fontSize: '0.78rem' }}
          >
            <FileSpreadsheet size={14} /> Auditoría IA CSV
          </button>
        </div>
      </section>

      {/* 1B. LIBRO FINANCIERO Y FACTURACIÓN EN TIEMPO REAL (MYSQL + HACIENDA CR + COSTO IA) */}
      <section className="higea-card" style={{ padding: '1.25rem 1.35rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.7rem', fontWeight: 700, color: '#059669', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              <span className="higea-live-dot" /> Finanzas en Tiempo Real · MySQL + {rateSource}
            </div>
            <h3 style={{ margin: '0.15rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.1rem', color: '#0F172A' }}>
              Facturación Clínica, Cobros y Utilidad Neta Real
            </h3>
            <div style={{ fontSize: '0.75rem', color: '#64748B', marginTop: '0.12rem' }}>
              Tipo de cambio en vivo: Venta <strong>₡{sellRate.toFixed(2)}</strong> · Compra <strong>₡{buyRate.toFixed(2)}</strong>
              {liveFinance?.synced_at ? ` · Sincronizado ${new Date(liveFinance.synced_at).toLocaleTimeString('es-CR')}` : ''}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <div style={{ display: 'inline-flex', padding: '0.2rem', borderRadius: '11px', backgroundColor: '#F1F5F9' }}>
              {['CRC', 'USD'].map((cur) => (
                <button
                  key={`top-${cur}`}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  style={{
                    border: 'none',
                    borderRadius: '9px',
                    padding: '0.3rem 0.68rem',
                    fontSize: '0.74rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    backgroundColor: currency === cur ? '#0D9488' : 'transparent',
                    color: currency === cur ? '#FFFFFF' : '#475569',
                  }}
                >
                  {cur === 'CRC' ? '₡ CRC' : '$ USD'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={loadLiveFinance}
              disabled={loadingFinance}
              className="btn-ghost-light"
              style={{ padding: '0.5rem 0.8rem', fontSize: '0.77rem' }}
            >
              <RefreshCw size={14} className={loadingFinance ? 'animate-spin' : ''} /> Actualizar
            </button>
            <button
              type="button"
              onClick={() => setShowNewTx((v) => !v)}
              className="btn-primary"
              style={{ padding: '0.52rem 0.9rem', fontSize: '0.78rem' }}
            >
              <Plus size={14} /> Registrar Factura / Gasto
            </button>
          </div>
        </div>

        {/* 4 KPIs Financieros Reales en Tiempo Real */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.75rem' }}>
          <div style={{ padding: '0.85rem 0.95rem', borderRadius: '14px', backgroundColor: '#F0FDFA', border: '1px solid rgba(13, 148, 136, 0.22)' }}>
            <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#0F766E', textTransform: 'uppercase' }}>Ingresos Cobrados (Real)</div>
            <div className="higea-tabular" style={{ fontSize: '1.28rem', fontWeight: 800, color: '#0F766E', marginTop: '0.18rem' }}>
              {formatMoney(financeSummary?.paid_income_usd || 0)}
            </div>
            <div style={{ fontSize: '0.7rem', color: '#0D9488' }}>
              {financeSummary?.paid_invoices_count || 0} factura(s) pagada(s) · Cobro {financeSummary?.collection_rate_pct ?? 100}%
            </div>
          </div>

          <div style={{ padding: '0.85rem 0.95rem', borderRadius: '14px', backgroundColor: '#FFFBEB', border: '1px solid rgba(217, 119, 6, 0.24)' }}>
            <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#B45309', textTransform: 'uppercase' }}>Cuentas por Cobrar</div>
            <div className="higea-tabular" style={{ fontSize: '1.28rem', fontWeight: 800, color: '#B45309', marginTop: '0.18rem' }}>
              {formatMoney(financeSummary?.pending_income_usd || 0)}
            </div>
            <div style={{ fontSize: '0.7rem', color: '#92400E' }}>
              {financeSummary?.pending_invoices_count || 0} factura(s) pendiente(s) de cobro
            </div>
          </div>

          <div style={{ padding: '0.85rem 0.95rem', borderRadius: '14px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.08)' }}>
            <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Gastos + Costo IA Real</div>
            <div className="higea-tabular" style={{ fontSize: '1.28rem', fontWeight: 800, color: '#0F172A', marginTop: '0.18rem' }}>
              {formatMoney((financeSummary?.operating_expenses_usd || 0) + (financeSummary?.ai_tokens_cost_usd || 0))}
            </div>
            <div style={{ fontSize: '0.7rem', color: '#64748B' }}>
              IA: ${(financeSummary?.ai_tokens_cost_usd || 0).toFixed(4)} ({(financeSummary?.ai_total_tokens || 0).toLocaleString()} tokens)
            </div>
          </div>

          <div style={{ padding: '0.85rem 0.95rem', borderRadius: '14px', backgroundColor: '#ECFDF5', border: '1px solid rgba(5, 150, 105, 0.24)' }}>
            <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#047857', textTransform: 'uppercase' }}>Utilidad Neta Real</div>
            <div className="higea-tabular" style={{ fontSize: '1.28rem', fontWeight: 800, color: '#047857', marginTop: '0.18rem' }}>
              {formatMoney(financeSummary?.net_profit_usd || 0)}
            </div>
            <div style={{ fontSize: '0.7rem', color: '#059669' }}>
              Ingresos cobrados − gastos − consumo IA
            </div>
          </div>
        </div>

        {/* Formulario rápido para registrar ingreso/gasto real en MySQL */}
        {showNewTx && (
          <form
            onSubmit={handleCreateTx}
            style={{
              padding: '1rem',
              borderRadius: '16px',
              backgroundColor: '#F8FAFC',
              border: '1px solid rgba(13, 148, 136, 0.24)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
              gap: '0.65rem',
              alignItems: 'end',
            }}
          >
            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, marginBottom: '0.25rem' }}>Tipo</label>
              <select
                className="higea-input"
                value={txForm.tx_type}
                onChange={(e) => setTxForm((p) => ({ ...p, tx_type: e.target.value }))}
              >
                <option value="income">Ingreso / Factura</option>
                <option value="expense">Gasto Operativo</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, marginBottom: '0.25rem' }}>Especialidad / Categoría</label>
              <select
                className="higea-input"
                value={txForm.category}
                onChange={(e) => setTxForm((p) => ({ ...p, category: e.target.value }))}
              >
                <option value="Medicina General">Medicina General</option>
                <option value="Odontología 3D">Odontología 3D</option>
                <option value="Imágenes Médicas">Imágenes Médicas</option>
                <option value="Fisioterapia 3D">Fisioterapia 3D</option>
                <option value="Nutrición Clínica">Nutrición Clínica</option>
                <option value="Operación / Insumos">Operación / Insumos</option>
                <option value="Infraestructura Cloud / IA">Infraestructura Cloud / IA</option>
              </select>
            </div>
            <div style={{ gridColumn: 'span 2' }}>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, marginBottom: '0.25rem' }}>Descripción</label>
              <input
                type="text"
                className="higea-input"
                placeholder="Ej. Pago consulta Odontología 3D · Carlos Morales"
                value={txForm.description}
                onChange={(e) => setTxForm((p) => ({ ...p, description: e.target.value }))}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, marginBottom: '0.25rem' }}>
                Monto ({currency})
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                className="higea-input"
                placeholder={currency === 'CRC' ? '35000' : '75'}
                value={txForm.amount}
                onChange={(e) => setTxForm((p) => ({ ...p, amount: e.target.value }))}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, marginBottom: '0.25rem' }}>Método de Pago</label>
              <select
                className="higea-input"
                value={txForm.payment_method}
                onChange={(e) => setTxForm((p) => ({ ...p, payment_method: e.target.value }))}
              >
                <option value="sinpe_movil">SINPE Móvil</option>
                <option value="card">Tarjeta</option>
                <option value="transfer">Transferencia</option>
                <option value="cash">Efectivo</option>
                <option value="insurance">Seguro Médico</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, marginBottom: '0.25rem' }}>Estado</label>
              <select
                className="higea-input"
                value={txForm.status}
                onChange={(e) => setTxForm((p) => ({ ...p, status: e.target.value }))}
              >
                <option value="paid">Pagada / Cobrada</option>
                <option value="pending">Pendiente de cobro</option>
              </select>
            </div>
            <div style={{ display: 'flex', gap: '0.45rem' }}>
              <button type="submit" disabled={savingTx} className="btn-primary" style={{ flex: 1, justifyContent: 'center', padding: '0.6rem', fontSize: '0.78rem' }}>
                {savingTx ? 'Guardando...' : 'Guardar'}
              </button>
              <button type="button" onClick={() => setShowNewTx(false)} className="btn-ghost-light" style={{ padding: '0.6rem', fontSize: '0.78rem' }}>
                Cancelar
              </button>
            </div>
            {txError && <div style={{ gridColumn: '1 / -1', fontSize: '0.76rem', color: '#B91C1C', fontWeight: 600 }}>{txError}</div>}
          </form>
        )}

        {/* Tabla de Movimientos Financieros Reales en MySQL */}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.79rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(15, 23, 42, 0.09)', textAlign: 'left', color: '#64748B', fontSize: '0.7rem', textTransform: 'uppercase' }}>
                <th style={{ padding: '0.55rem 0.5rem' }}>Factura</th>
                <th style={{ padding: '0.55rem 0.5rem' }}>Detalle / Especialidad</th>
                <th style={{ padding: '0.55rem 0.5rem' }}>Método</th>
                <th style={{ padding: '0.55rem 0.5rem' }}>Monto</th>
                <th style={{ padding: '0.55rem 0.5rem' }}>Estado</th>
                <th style={{ padding: '0.55rem 0.5rem', textAlign: 'right' }}>Acción</th>
              </tr>
            </thead>
            <tbody>
              {liveTransactions.slice(0, 12).map((tx) => {
                const isExpense = tx.tx_type === 'expense';
                const statusColors =
                  tx.status === 'paid'
                    ? { bg: 'rgba(16, 185, 129, 0.14)', color: '#047857', label: 'Pagada' }
                    : tx.status === 'pending'
                    ? { bg: 'rgba(245, 158, 11, 0.16)', color: '#B45309', label: 'Pendiente' }
                    : { bg: 'rgba(239, 68, 68, 0.12)', color: '#B91C1C', label: 'Anulada' };
                return (
                  <tr key={tx.id} className="higea-row-hover" style={{ borderBottom: '1px solid rgba(15, 23, 42, 0.06)' }}>
                    <td className="higea-tabular" style={{ padding: '0.6rem 0.5rem', fontWeight: 700, color: '#0F172A' }}>
                      {tx.invoice_number}
                    </td>
                    <td style={{ padding: '0.6rem 0.5rem' }}>
                      <div style={{ fontWeight: 600, color: '#0F172A' }}>{tx.description}</div>
                      <div style={{ fontSize: '0.7rem', color: '#64748B' }}>{tx.category}</div>
                    </td>
                    <td style={{ padding: '0.6rem 0.5rem', color: '#475569' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem' }}>
                        <CreditCard size={12} color="#0D9488" />
                        {PAYMENT_LABELS[tx.payment_method] || tx.payment_method}
                      </span>
                    </td>
                    <td className="higea-tabular" style={{ padding: '0.6rem 0.5rem', fontWeight: 800, color: isExpense ? '#B91C1C' : '#0F766E' }}>
                      {isExpense ? '−' : '+'}
                      {formatMoney(tx.amount_usd)}
                    </td>
                    <td style={{ padding: '0.6rem 0.5rem' }}>
                      <span style={{ fontSize: '0.69rem', fontWeight: 700, padding: '0.18rem 0.52rem', borderRadius: '999px', backgroundColor: statusColors.bg, color: statusColors.color }}>
                        {statusColors.label}
                      </span>
                    </td>
                    <td style={{ padding: '0.6rem 0.5rem', textAlign: 'right' }}>
                      {tx.status === 'pending' ? (
                        <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                          <button
                            type="button"
                            onClick={() => handleTxStatus(tx.id, 'paid')}
                            className="btn-primary"
                            style={{ padding: '0.28rem 0.6rem', fontSize: '0.7rem', borderRadius: '8px' }}
                          >
                            <CheckCircle2 size={11} /> Cobrar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTxStatus(tx.id, 'cancelled')}
                            className="btn-ghost-light"
                            style={{ padding: '0.28rem 0.5rem', fontSize: '0.7rem', borderRadius: '8px', color: '#B91C1C' }}
                          >
                            <XCircle size={11} />
                          </button>
                        </div>
                      ) : (
                        <span style={{ fontSize: '0.7rem', color: '#94A3B8', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                          <Clock size={11} /> {new Date(tx.occurred_at).toLocaleDateString('es-CR')}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. SIMULADOR FINANCIERO USD <-> CRC CON HACIENDA CR */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.1rem' }}>
        <section className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.6rem', flexWrap: 'wrap' }}>
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.7rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase' }}>
                <DollarSign size={13} /> Finanzas en Vivo · {rateSource}
              </div>
              <h3 style={{ margin: '0.12rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.06rem', color: '#0F172A' }}>
                Facturación Real por Especialidad (MySQL)
              </h3>
              <div style={{ fontSize: '0.73rem', color: '#64748B', marginTop: '0.14rem' }}>
                Venta: <strong>₡{sellRate.toFixed(2)}</strong> · Compra: <strong>₡{buyRate.toFixed(2)}</strong>
              </div>
            </div>

            <div style={{ display: 'inline-flex', padding: '0.2rem', borderRadius: '11px', backgroundColor: '#F1F5F9' }}>
              {['CRC', 'USD'].map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  style={{
                    border: 'none',
                    borderRadius: '9px',
                    padding: '0.3rem 0.68rem',
                    fontSize: '0.74rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    backgroundColor: currency === cur ? '#0D9488' : 'transparent',
                    color: currency === cur ? '#FFFFFF' : '#475569',
                  }}
                >
                  {cur === 'CRC' ? '₡ CRC' : '$ USD'}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {financialBreakdown.map((item) => {
              const pct = Math.max(8, Math.round((item.monthlyUsd / maxBarUsd) * 100));
              return (
                <div key={item.id} style={{ display: 'flex', flexDirection: 'column', gap: '0.24rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                    <span style={{ fontWeight: 600, color: '#0F172A' }}>
                      {item.name} <span style={{ color: '#64748B', fontWeight: 500 }}>({item.visits} cons/mes)</span>
                    </span>
                    <strong className="higea-tabular" style={{ color: '#0F766E' }}>{formatMoney(item.monthlyUsd)}</strong>
                  </div>
                  <div style={{ height: '8px', borderRadius: '999px', backgroundColor: '#F1F5F9', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', borderRadius: '999px', backgroundColor: item.color, transition: 'width 0.35s ease' }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem', paddingTop: '0.4rem', borderTop: '1px solid rgba(15, 23, 42, 0.07)' }}>
            <div style={{ padding: '0.75rem', borderRadius: '13px', backgroundColor: '#F8FAFC' }}>
              <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Base Mensual Actual</div>
              <div className="higea-tabular" style={{ fontSize: '1.22rem', fontWeight: 800, color: '#0F172A', marginTop: '0.12rem' }}>
                {formatMoney(currentMonthlyUsd)}
              </div>
              <div style={{ fontSize: '0.69rem', color: '#64748B' }}>
                {currency === 'CRC' ? `≈ $${Math.round(currentMonthlyUsd).toLocaleString('en-US')} USD` : `≈ ₡${Math.round(currentMonthlyUsd * sellRate).toLocaleString('es-CR')} CRC`}
              </div>
            </div>
            <div style={{ padding: '0.75rem', borderRadius: '13px', backgroundColor: '#F0FDFA', border: '1px solid rgba(13, 148, 136, 0.2)' }}>
              <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#0F766E', textTransform: 'uppercase' }}>Proyección Anual Actual</div>
              <div className="higea-tabular" style={{ fontSize: '1.22rem', fontWeight: 800, color: '#0F766E', marginTop: '0.12rem' }}>
                {formatMoney(currentMonthlyUsd * 12)}
              </div>
              <div style={{ fontSize: '0.69rem', color: '#0D9488' }}>12 meses operativos</div>
            </div>
          </div>
        </section>

        {/* Simulador Interactivo "¿Qué pasa si...?" */}
        <section className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.7rem', fontWeight: 700, color: '#7C3AED', textTransform: 'uppercase' }}>
                <Sliders size={13} /> Simulador de Rentabilidad
              </div>
              <h3 style={{ margin: '0.12rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.06rem', color: '#0F172A' }}>
                Escenario Gerencial Proyectado
              </h3>
            </div>
            <TrendingUp size={20} color="#0D9488" />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 600 }}>
                <span>Incremento de ocupación clínica</span>
                <strong className="higea-tabular" style={{ color: '#0D9488' }}>+{occupancyBoostPct}%</strong>
              </div>
              <input type="range" min={0} max={80} step={5} value={occupancyBoostPct} onChange={(e) => setOccupancyBoostPct(Number(e.target.value))} style={{ width: '100%', accentColor: '#0D9488' }} />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 600 }}>
                <span>Teleconsultas adicionales / mes</span>
                <strong className="higea-tabular" style={{ color: '#0D9488' }}>+{extraTelehealthPerMonth}</strong>
              </div>
              <input type="range" min={0} max={120} step={5} value={extraTelehealthPerMonth} onChange={(e) => setExtraTelehealthPerMonth(Number(e.target.value))} style={{ width: '100%', accentColor: '#0D9488' }} />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 600 }}>
                <span>Nuevos especialistas incorporados</span>
                <strong className="higea-tabular" style={{ color: '#0D9488' }}>+{extraSpecialists}</strong>
              </div>
              <input type="range" min={0} max={6} step={1} value={extraSpecialists} onChange={(e) => setExtraSpecialists(Number(e.target.value))} style={{ width: '100%', accentColor: '#0D9488' }} />
            </div>
          </div>

          <div style={{ padding: '0.95rem 1.05rem', borderRadius: '16px', background: 'linear-gradient(135deg, #F0FDFA 0%, #EFF6FF 100%)', border: '1px solid rgba(13, 148, 136, 0.24)', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#0F766E', textTransform: 'uppercase' }}>
              Ingreso Mensual Simulado
            </div>
            <div className="higea-tabular" style={{ fontFamily: 'var(--font-display)', fontSize: '1.65rem', fontWeight: 800, color: '#0F172A' }}>
              {formatMoney(projectedMonthlyUsd)}
            </div>
            <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#059669' }}>
              +{formatMoney(deltaMonthlyUsd)} / mes adicional (+{formatMoney(deltaMonthlyUsd * 12)} / año)
            </div>
          </div>
        </section>
      </div>

      {/* 3. MONITOR DE SALUD DEL SISTEMA EN TIEMPO REAL (SYSTEM HEALTH & SLA) */}
      <section className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.65rem' }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.7rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase' }}>
              <Server size={13} /> Infraestructura y Disponibilidad
            </div>
            <h3 style={{ margin: '0.12rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.06rem', color: '#0F172A' }}>
              Monitor de Salud del Sistema (System Health & SLA)
            </h3>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span
              className="higea-tabular"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.32rem 0.75rem',
                borderRadius: '999px',
                backgroundColor: systemHealth?.overall_status === 'degraded' ? '#FEF2F2' : '#F0FDFA',
                border: systemHealth?.overall_status === 'degraded' ? '1px solid rgba(239, 68, 68, 0.25)' : '1px solid rgba(13, 148, 136, 0.25)',
                color: systemHealth?.overall_status === 'degraded' ? '#B91C1C' : '#0F766E',
                fontSize: '0.76rem',
                fontWeight: 800,
              }}
            >
              <ShieldCheck size={14} /> SLA {systemHealth?.sla_pct ?? 100}%
            </span>
            <button
              type="button"
              disabled={refreshingHealth}
              onClick={onRefreshHealth}
              className="btn-ghost-light"
              style={{ padding: '0.42rem 0.8rem', fontSize: '0.76rem' }}
            >
              <RefreshCw size={14} className={refreshingHealth ? 'animate-spin' : ''} />
              Verificar ahora
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
          {services.map((svc) => {
            const ok = svc.status === 'operational';
            return (
              <div
                key={svc.id}
                style={{
                  padding: '0.9rem 1rem',
                  borderRadius: '15px',
                  backgroundColor: ok ? '#F8FAFC' : '#FEF2F2',
                  border: ok ? '1px solid rgba(15, 23, 42, 0.08)' : '1px solid rgba(239, 68, 68, 0.25)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.35rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.68rem', fontWeight: 800, color: ok ? '#059669' : '#B91C1C', textTransform: 'uppercase' }}>
                    {ok ? <CheckCircle2 size={13} /> : <Activity size={13} />}
                    {ok ? 'Operativo' : 'Degradado'}
                  </span>
                  <span className="higea-tabular" style={{ fontSize: '0.72rem', fontWeight: 700, color: '#475569' }}>
                    {svc.latency_ms} ms
                  </span>
                </div>
                <strong style={{ fontSize: '0.86rem', color: '#0F172A' }}>{svc.name}</strong>
                <div style={{ fontSize: '0.73rem', color: '#64748B', lineHeight: 1.4 }}>{svc.detail}</div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
