import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import Pagination from '../common/Pagination';
import CustomSelect from '../common/CustomSelect';
import './styles/dashboard.css';
import imgVolver from '../../assets/Volver.svg';
import imgSearch from '../../assets/lupa.svg';
import imgVentas from '../../assets/Ventas.svg';
import imgCash from '../../assets/cash-stack.svg';
import imgCheckAll from '../../assets/check-all.svg';
import imgReceipt from '../../assets/receipt.svg';
import imgHoteles from '../../assets/Hoteles.svg';
import imgAerolineas from '../../assets/Aerolineas.svg';
import imgTraslados from '../../assets/Traslados.svg';
import imgExcursiones from '../../assets/Excursiones.svg';
import imgPaquetes from '../../assets/Paqueteria.svg';
import imgVehiculos from '../../assets/Vehiculos.svg';
import imgFerrys from '../../assets/ferrys-01.svg';
import imgServicios from '../../assets/Servicios.svg';

const SERVICE_ICONS = {
  Hoteles: imgHoteles,
  Vuelos: imgAerolineas,
  Traslados: imgTraslados,
  Excursiones: imgExcursiones,
  Paquetes: imgPaquetes,
  Vehículos: imgVehiculos,
  Ferries: imgFerrys,
  Otros: imgServicios,
};

const SORT_OPTIONS = [
  { value: 'reciente_desc', label: 'Más Recientes' },
  { value: 'reciente_asc', label: 'Más Antiguas' },
  { value: 'ficha_asc', label: 'N° de Ficha (Asc)' },
];

const STATUS_STYLES = {
  venta: {
    color: '#4ade80',
    bg: 'rgba(34, 197, 94, 0.2)',
    border: 'rgba(74, 222, 128, 0.45)',
    dot: '#22c55e',
  },
  cotizacion: {
    color: '#fb923c',
    bg: 'rgba(249, 115, 22, 0.2)',
    border: 'rgba(251, 146, 60, 0.45)',
    dot: '#f97316',
  },
  nota_credito: {
    color: '#f87171',
    bg: 'rgba(239, 68, 68, 0.2)',
    border: 'rgba(248, 113, 113, 0.45)',
    dot: '#ef4444',
  },
  anulada: {
    color: '#cbd5e1',
    bg: 'rgba(148, 163, 184, 0.2)',
    border: 'rgba(148, 163, 184, 0.45)',
    dot: '#94a3b8',
  },
};

export default function VentasDashboardView({ onBack, onNavigate }) {
  const [fichas, setFichas] = useState([]);
  const [summary, setSummary] = useState({
    total_fichas: 0,
    ventas: 0,
    cotizaciones: 0,
    notas_credito: 0,
    anuladas: 0,
    total_abonado: 0,
    tasa_conversion: 0,
  });
  const [loading, setLoading] = useState(true);
  const [estado, setEstado] = useState('todos'); // 'todos' | 'venta' | 'cotizacion' | 'nota_credito' | 'anulada'
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('reciente_desc');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ current_page: 1, per_page: 10, total: 0, last_page: 1 });

  const fetchVentasResumen = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get('/v1/dashboard/ventas-resumen', {
        params: {
          estado,
          search: search.trim(),
          sort,
          page,
          per_page: 10,
        },
      });
      if (res.data?.success) {
        setFichas(res.data.data || []);
        setSummary(res.data.summary || {
          total_fichas: 0,
          ventas: 0,
          cotizaciones: 0,
          notas_credito: 0,
          anuladas: 0,
          total_abonado: 0,
          tasa_conversion: 0,
        });
        setMeta(res.data.meta || { current_page: 1, per_page: 10, total: 0, last_page: 1 });
      }
    } catch (err) {
      console.error('Error cargando resumen de ventas:', err);
    } finally {
      setLoading(false);
    }
  }, [estado, search, sort, page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchVentasResumen();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchVentasResumen]);

  const formatUSD = (val) => {
    return Number(val || 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const handleOpenFicha = (item) => {
    const scope = item.scope || 'agencia';
    try {
      sessionStorage.setItem(`editing_venta_${scope}`, String(item.id));
    } catch {}
    const targetRoute = `ventas_${scope}?editar=${item.id}`;
    if (onNavigate) {
      onNavigate(targetRoute);
    } else {
      window.location.hash = targetRoute;
    }
  };

  return (
    <div className="dashboard-root">
      <div className="dashboard-glass-container" style={{ gap: '18px', justifyContent: 'flex-start' }}>
        {/* Header Row */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <button
              type="button"
              onClick={onBack}
              className="dash-date-pill"
              style={{
                padding: '8px 14px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <img src={imgVolver} alt="Volver" style={{ width: '16px', height: '16px', objectFit: 'contain' }} />
              <span>Volver al Dashboard</span>
            </button>

            <div>
              <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#ffffff' }}>
                Registro y Analítica de Fichas
              </h2>
              <span style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.65)' }}>
                Ventas confirmadas, cotizaciones, notas de crédito y fichas eliminadas o anuladas
              </span>
            </div>
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '16px',
          }}
        >
          {/* KPI 1: Total Fichas + Conversión */}
          <div className="dash-card" style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(255,255,255,0.65)', textTransform: 'uppercase' }}>
                Total de Fichas
              </span>
              <img src={imgVentas} alt="" style={{ width: '20px', height: '20px', opacity: 0.85 }} />
            </div>
            <div style={{ fontSize: '1.7rem', fontWeight: 800, color: '#ffffff' }}>
              {summary.total_fichas}
            </div>
            <span style={{ fontSize: '0.78rem', color: '#60a5fa', fontWeight: 700 }}>
              Tasa de conversión a venta: {summary.tasa_conversion}%
            </span>
          </div>

          {/* KPI 2: Ventas vs Cotizaciones */}
          <div className="dash-card" style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(255,255,255,0.65)', textTransform: 'uppercase' }}>
                Ventas / Cotizaciones
              </span>
              <img src={imgCheckAll} alt="" style={{ width: '20px', height: '20px', opacity: 0.85 }} />
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
              <span style={{ fontSize: '1.65rem', fontWeight: 800, color: '#4ade80' }}>
                {summary.ventas}
              </span>
              <span style={{ fontSize: '1rem', color: 'rgba(255,255,255,0.35)' }}>/</span>
              <span style={{ fontSize: '1.35rem', fontWeight: 800, color: '#fb923c' }}>
                {summary.cotizaciones}
              </span>
            </div>
            <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.6)' }}>
              Confirmadas vs. en cotización
            </span>
          </div>

          {/* KPI 3: Notas de Crédito & Anuladas */}
          <div className="dash-card" style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(255,255,255,0.65)', textTransform: 'uppercase' }}>
                Notas de Crédito / Anuladas
              </span>
              <img src={imgReceipt} alt="" style={{ width: '20px', height: '20px', opacity: 0.85 }} />
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
              <span style={{ fontSize: '1.65rem', fontWeight: 800, color: '#f87171' }}>
                {summary.notas_credito}
              </span>
              <span style={{ fontSize: '1rem', color: 'rgba(255,255,255,0.35)' }}>/</span>
              <span style={{ fontSize: '1.35rem', fontWeight: 800, color: '#cbd5e1' }}>
                {summary.anuladas}
              </span>
            </div>
            <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.6)' }}>
              Notas de crédito vs. eliminadas / anuladas
            </span>
          </div>

          {/* KPI 4: Total Abonado */}
          <div className="dash-card" style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(255,255,255,0.65)', textTransform: 'uppercase' }}>
                Total Recibido (Abonos)
              </span>
              <img src={imgCash} alt="" style={{ width: '20px', height: '20px', opacity: 0.85 }} />
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#4ade80' }}>
              USD {formatUSD(summary.total_abonado)}
            </div>
            <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.6)' }}>
              Ingresos acumulados en el alcance actual
            </span>
          </div>
        </div>

        {/* Filter & Search Toolbar */}
        <div
          className="dash-card"
          style={{
            padding: '14px 18px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            overflow: 'visible',
          }}
        >
          {/* Filter Pills */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {[
              { id: 'todos', label: `Todas (${summary.total_fichas})`, color: '#ffffff', bg: 'rgba(255,255,255,0.14)', border: 'rgba(255,255,255,0.35)' },
              { id: 'venta', label: `Ventas (${summary.ventas})`, color: '#4ade80', bg: 'rgba(34, 197, 94, 0.2)', border: 'rgba(74, 222, 128, 0.55)' },
              { id: 'cotizacion', label: `Cotización (${summary.cotizaciones})`, color: '#fb923c', bg: 'rgba(249, 115, 22, 0.2)', border: 'rgba(251, 146, 60, 0.55)' },
              { id: 'nota_credito', label: `Nota de Crédito (${summary.notas_credito})`, color: '#f87171', bg: 'rgba(239, 68, 68, 0.2)', border: 'rgba(248, 113, 113, 0.55)' },
              { id: 'anulada', label: `Eliminadas / Anuladas (${summary.anuladas})`, color: '#cbd5e1', bg: 'rgba(148, 163, 184, 0.2)', border: 'rgba(148, 163, 184, 0.55)' },
            ].map((tab) => {
              const active = estado === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setEstado(tab.id);
                    setPage(1);
                  }}
                  style={{
                    padding: '7px 14px',
                    borderRadius: '999px',
                    border: `1px solid ${active ? tab.border : 'rgba(255,255,255,0.12)'}`,
                    background: active ? tab.bg : 'rgba(255,255,255,0.04)',
                    color: active ? tab.color : 'rgba(255,255,255,0.7)',
                    fontWeight: active ? 700 : 500,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                    outline: 'none',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Search + Sort */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div className="dash-feed-search-bar" style={{ minWidth: '250px' }}>
              <img src={imgSearch} alt="" style={{ width: '15px', height: '15px', opacity: 0.7 }} />
              <input
                type="text"
                placeholder="Buscar por ficha, cliente o asesor..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                style={{ fontSize: '0.84rem' }}
              />
            </div>

            <div style={{ minWidth: '185px' }}>
              <CustomSelect
                value={sort}
                onChange={(val) => {
                  setSort(val);
                  setPage(1);
                }}
                options={SORT_OPTIONS}
                placeholder="Ordenar por"
              />
            </div>
          </div>
        </div>

        {/* Table Card */}
        <div className="dash-card" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.14)', color: 'rgba(255,255,255,0.65)', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '10px 12px', fontWeight: 700 }}>N° Ficha</th>
                  <th style={{ padding: '10px 12px', fontWeight: 700 }}>Cliente</th>
                  <th style={{ padding: '10px 12px', fontWeight: 700 }}>Asesor</th>
                  <th style={{ padding: '10px 12px', fontWeight: 700, textAlign: 'center' }}>Estado</th>
                  <th style={{ padding: '10px 12px', fontWeight: 700 }}>Servicios</th>
                  <th style={{ padding: '10px 12px', fontWeight: 700, textAlign: 'right' }}>Total</th>
                  <th style={{ padding: '10px 12px', fontWeight: 700, textAlign: 'right' }}>Abonado</th>
                  <th style={{ padding: '10px 12px', fontWeight: 700, textAlign: 'right' }}>Pendiente</th>
                  <th style={{ padding: '10px 12px', fontWeight: 700, textAlign: 'center' }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={9} style={{ padding: '40px 12px', textAlign: 'center', color: 'rgba(255,255,255,0.6)' }}>
                      Cargando información de fichas...
                    </td>
                  </tr>
                ) : fichas.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ padding: '40px 12px', textAlign: 'center', color: 'rgba(255,255,255,0.55)' }}>
                      No se encontraron fichas con los filtros actuales.
                    </td>
                  </tr>
                ) : (
                  fichas.map((item) => {
                    const st = STATUS_STYLES[item.estado_categoria] || STATUS_STYLES.anulada;
                    return (
                      <tr
                        key={item.id}
                        onClick={() => handleOpenFicha(item)}
                        style={{
                          borderBottom: '1px solid rgba(255,255,255,0.07)',
                          cursor: 'pointer',
                          transition: 'background 0.15s ease',
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                      >
                        {/* Ficha + Fecha */}
                        <td style={{ padding: '12px', color: '#ffffff', fontWeight: 700 }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span style={{ color: '#93c5fd' }}>{item.numero_ficha}</span>
                            <span style={{ fontSize: '0.73rem', color: 'rgba(255,255,255,0.55)', fontWeight: 500 }}>
                              {item.fecha_creacion || '—'}
                            </span>
                          </div>
                        </td>

                        {/* Cliente */}
                        <td style={{ padding: '12px', color: '#ffffff', fontWeight: 600 }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span>{item.cliente}</span>
                            {item.cliente_telefono && (
                              <span style={{ fontSize: '0.73rem', color: 'rgba(255,255,255,0.55)' }}>
                                {item.cliente_telefono}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Asesor */}
                        <td style={{ padding: '12px', color: 'rgba(255,255,255,0.85)', fontSize: '0.8rem' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span>{item.asesor}</span>
                            <span style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.45)', textTransform: 'capitalize' }}>
                              {item.scope}
                            </span>
                          </div>
                        </td>

                        {/* Estado */}
                        <td style={{ padding: '12px', textAlign: 'center' }}>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '4px 10px',
                              borderRadius: '999px',
                              fontSize: '0.74rem',
                              fontWeight: 700,
                              background: st.bg,
                              color: st.color,
                              border: `1px solid ${st.border}`,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: st.dot }} />
                            {item.estado_label}
                          </span>
                        </td>

                        {/* Servicios */}
                        <td style={{ padding: '12px' }}>
                          {!item.servicios || item.servicios.length === 0 ? (
                            <span style={{ color: 'rgba(255,255,255,0.45)', fontSize: '0.76rem' }}>Sin servicios</span>
                          ) : (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                              {item.servicios.map((srv) => (
                                <span
                                  key={srv}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    padding: '2px 8px',
                                    borderRadius: '7px',
                                    fontSize: '0.72rem',
                                    background: 'rgba(255, 255, 255, 0.06)',
                                    color: 'rgba(255, 255, 255, 0.85)',
                                    border: '1px solid rgba(255,255,255,0.1)',
                                  }}
                                >
                                  <img src={SERVICE_ICONS[srv] || imgServicios} alt="" style={{ width: '12px', height: '12px', objectFit: 'contain' }} />
                                  <span>{srv}</span>
                                </span>
                              ))}
                            </div>
                          )}
                        </td>

                        {/* Total */}
                        <td style={{ padding: '12px', textAlign: 'right', fontWeight: 700, color: '#ffffff' }}>
                          USD {formatUSD(item.total_usd)}
                        </td>

                        {/* Abonado */}
                        <td style={{ padding: '12px', textAlign: 'right', fontWeight: 700, color: item.abonado_usd > 0 ? '#4ade80' : 'rgba(255,255,255,0.5)' }}>
                          USD {formatUSD(item.abonado_usd)}
                        </td>

                        {/* Pendiente */}
                        <td style={{ padding: '12px', textAlign: 'right', fontWeight: 700, color: item.pendiente_usd > 0 ? '#fb923c' : 'rgba(255,255,255,0.45)' }}>
                          USD {formatUSD(item.pendiente_usd)}
                        </td>

                        {/* Acción */}
                        <td style={{ padding: '12px', textAlign: 'center' }}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenFicha(item);
                            }}
                            style={{
                              background: 'rgba(59, 130, 246, 0.16)',
                              border: '1px solid rgba(96, 165, 250, 0.35)',
                              borderRadius: '8px',
                              padding: '5px 8px',
                              cursor: 'pointer',
                              color: '#93c5fd',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                            title="Ver / Editar Ficha"
                          >
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {meta.last_page > 1 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', paddingTop: '8px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
              <span style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.6)' }}>
                Página {meta.current_page} de {meta.last_page} • Total: {meta.total} fichas
              </span>
              <Pagination
                page={meta.current_page}
                lastPage={meta.last_page}
                setPage={setPage}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
