import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import Pagination from '../common/Pagination';
import CustomSelect from '../common/CustomSelect';
import './styles/dashboard.css';
import imgVolver from '../../assets/Volver.svg';
import imgSearch from '../../assets/lupa.svg';
import imgUsuario from '../../assets/Usuario.svg';
import imgCash from '../../assets/cash-stack.svg';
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
  { value: 'gasto_desc', label: 'Mayor Gasto Acumulado' },
  { value: 'fichas_desc', label: 'Más Compras / Cotizaciones' },
  { value: 'reciente_desc', label: 'Más Recientes' },
  { value: 'nombre_asc', label: 'Nombre (A - Z)' },
];

export default function ClientesDashboardView({ onBack }) {
  const [clients, setClients] = useState([]);
  const [summary, setSummary] = useState({
    total_clientes: 0,
    frecuentes: 0,
    nuevos: 0,
    gasto_acumulado_total: 0,
    top_servicios: [],
  });
  const [loading, setLoading] = useState(true);
  const [tipo, setTipo] = useState('todos'); // 'todos' | 'frecuente' | 'nuevo'
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('gasto_desc');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ current_page: 1, per_page: 10, total: 0, last_page: 1 });
  const [selectedClient, setSelectedClient] = useState(null);

  const fetchClientes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get('/v1/dashboard/clientes', {
        params: {
          tipo,
          search: search.trim(),
          sort,
          page,
          per_page: 10,
        },
      });
      if (res.data?.success) {
        setClients(res.data.data || []);
        setSummary(res.data.summary || {
          total_clientes: 0,
          frecuentes: 0,
          nuevos: 0,
          gasto_acumulado_total: 0,
          top_servicios: [],
        });
        setMeta(res.data.meta || { current_page: 1, per_page: 10, total: 0, last_page: 1 });
      }
    } catch (err) {
      console.error('Error cargando clientes del dashboard:', err);
    } finally {
      setLoading(false);
    }
  }, [tipo, search, sort, page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchClientes();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchClientes]);

  const formatUSD = (val) => {
    return Number(val || 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const topServiceGlobal = summary.top_servicios?.[0];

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
                Directorio y Analítica de Clientes
              </h2>
              <span style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.65)' }}>
                Clientes frecuentes y nuevos, gastos acumulados y servicios más cotizados / comprados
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
          {/* KPI 1: Total Clientes */}
          <div className="dash-card" style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(255,255,255,0.65)', textTransform: 'uppercase' }}>
                Total Clientes
              </span>
              <img src={imgUsuario} alt="" style={{ width: '20px', height: '20px', opacity: 0.85 }} />
            </div>
            <div style={{ fontSize: '1.7rem', fontWeight: 800, color: '#ffffff' }}>
              {summary.total_clientes}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', fontSize: '0.78rem' }}>
              <span style={{ color: '#60a5fa', fontWeight: 700 }}>
                Frecuentes: {summary.frecuentes}
              </span>
              <span style={{ color: '#fb923c', fontWeight: 700 }}>
                Nuevos: {summary.nuevos}
              </span>
            </div>
          </div>

          {/* KPI 2: Gasto Acumulado Total */}
          <div className="dash-card" style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(255,255,255,0.65)', textTransform: 'uppercase' }}>
                Gasto Acumulado Total
              </span>
              <img src={imgCash} alt="" style={{ width: '20px', height: '20px', opacity: 0.85 }} />
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#4ade80' }}>
              USD {formatUSD(summary.gasto_acumulado_total)}
            </div>
            <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.6)' }}>
              Total abonado por los clientes filtrados
            </span>
          </div>

          {/* KPI 3: Producto / Servicio Estrella */}
          <div className="dash-card" style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(255,255,255,0.65)', textTransform: 'uppercase' }}>
                Servicio Más Solicitado
              </span>
              <img
                src={SERVICE_ICONS[topServiceGlobal?.nombre] || imgServicios}
                alt=""
                style={{ width: '20px', height: '20px', opacity: 0.85 }}
              />
            </div>
            <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#ffffff' }}>
              {topServiceGlobal ? topServiceGlobal.nombre : 'Sin datos'}
            </div>
            <span style={{ fontSize: '0.78rem', color: '#93c5fd', fontWeight: 600 }}>
              {topServiceGlobal ? `${topServiceGlobal.cantidad} registros (${topServiceGlobal.porcentaje}%)` : '—'}
            </span>
          </div>

          {/* KPI 4: Ranking Servicios Top */}
          <div className="dash-card" style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(255,255,255,0.65)', textTransform: 'uppercase', marginBottom: '2px' }}>
              Distribución de Servicios
            </span>
            {summary.top_servicios && summary.top_servicios.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                {summary.top_servicios.slice(0, 3).map((srv) => (
                  <div key={srv.nombre} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.75rem' }}>
                    <span style={{ width: '74px', color: '#e2e8f0', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {srv.nombre}
                    </span>
                    <div style={{ flex: 1, height: '6px', borderRadius: '999px', background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${Math.min(100, srv.porcentaje)}%`,
                          height: '100%',
                          borderRadius: '999px',
                          background: 'linear-gradient(90deg, #2563eb, #38bdf8)',
                        }}
                      />
                    </div>
                    <span style={{ width: '36px', textAlign: 'right', color: 'rgba(255,255,255,0.75)', fontWeight: 700 }}>
                      {srv.cantidad}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <span style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.5)' }}>Sin servicios registrados</span>
            )}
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
          {/* Filter Pills: Todos / Frecuentes / Nuevos */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {[
              { id: 'todos', label: `Todos (${summary.total_clientes})`, color: '#ffffff', bg: 'rgba(255,255,255,0.14)', border: 'rgba(255,255,255,0.35)' },
              { id: 'frecuente', label: `Frecuentes (${summary.frecuentes})`, color: '#60a5fa', bg: 'rgba(37, 99, 235, 0.22)', border: 'rgba(96, 165, 250, 0.6)' },
              { id: 'nuevo', label: `Nuevos (${summary.nuevos})`, color: '#fb923c', bg: 'rgba(249, 115, 22, 0.22)', border: 'rgba(251, 146, 60, 0.6)' },
            ].map((tab) => {
              const active = tipo === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setTipo(tab.id);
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
                placeholder="Buscar cliente, documento, teléfono o servicio..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                style={{ fontSize: '0.84rem' }}
              />
            </div>

            <div style={{ minWidth: '210px' }}>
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

        {/* Clients Table Card */}
        <div className="dash-card" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.14)', color: 'rgba(255,255,255,0.65)', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '10px 12px', fontWeight: 700 }}>Cliente</th>
                  <th style={{ padding: '10px 12px', fontWeight: 700 }}>Contacto</th>
                  <th style={{ padding: '10px 12px', fontWeight: 700, textAlign: 'center' }}>Tipo</th>
                  <th style={{ padding: '10px 12px', fontWeight: 700, textAlign: 'center' }}>Ventas / Cotiz.</th>
                  <th style={{ padding: '10px 12px', fontWeight: 700, textAlign: 'right' }}>Gasto Acumulado</th>
                  <th style={{ padding: '10px 12px', fontWeight: 700 }}>Productos Más Comprados / Cotizados</th>
                  <th style={{ padding: '10px 12px', fontWeight: 700, textAlign: 'center' }}>Última Actividad</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '40px 12px', textAlign: 'center', color: 'rgba(255,255,255,0.6)' }}>
                      Cargando información de clientes...
                    </td>
                  </tr>
                ) : clients.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '40px 12px', textAlign: 'center', color: 'rgba(255,255,255,0.55)' }}>
                      No se encontraron clientes con los filtros actuales.
                    </td>
                  </tr>
                ) : (
                  clients.map((c, idx) => {
                    const isFrecuente = c.tipo_cliente === 'frecuente';
                    const serviciosEntries = Object.entries(c.servicios || {});

                    return (
                      <tr
                        key={`${c.nombre}-${idx}`}
                        onClick={() => setSelectedClient(c)}
                        style={{
                          borderBottom: '1px solid rgba(255,255,255,0.07)',
                          cursor: 'pointer',
                          transition: 'background 0.15s ease',
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                      >
                        {/* Cliente */}
                        <td style={{ padding: '12px', color: '#ffffff', fontWeight: 700 }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span>{c.nombre}</span>
                            {c.documento && (
                              <span style={{ fontSize: '0.73rem', color: 'rgba(255,255,255,0.55)', fontWeight: 500 }}>
                                Doc: {c.documento}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Contacto */}
                        <td style={{ padding: '12px', color: 'rgba(255,255,255,0.8)', fontSize: '0.78rem' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span>{c.telefono || 'Sin teléfono'}</span>
                            {c.correo && (
                              <span style={{ color: 'rgba(255,255,255,0.55)' }}>{c.correo}</span>
                            )}
                          </div>
                        </td>

                        {/* Tipo */}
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
                              background: isFrecuente ? 'rgba(37, 99, 235, 0.22)' : 'rgba(249, 115, 22, 0.22)',
                              color: isFrecuente ? '#60a5fa' : '#fb923c',
                              border: `1px solid ${isFrecuente ? 'rgba(96, 165, 250, 0.45)' : 'rgba(251, 146, 60, 0.45)'}`,
                            }}
                          >
                            <span
                              style={{
                                width: '6px',
                                height: '6px',
                                borderRadius: '50%',
                                background: isFrecuente ? '#2563eb' : '#ff7b00',
                              }}
                            />
                            {isFrecuente ? `Frecuente (${c.ocurrencias})` : 'Nuevo'}
                          </span>
                        </td>

                        {/* Ventas / Cotizaciones */}
                        <td style={{ padding: '12px', textAlign: 'center' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.78rem' }}>
                            <span style={{ color: '#4ade80', fontWeight: 700 }} title="Ventas confirmadas">
                              {c.ventas_confirmadas} V
                            </span>
                            <span style={{ color: 'rgba(255,255,255,0.3)' }}>|</span>
                            <span style={{ color: '#fb923c', fontWeight: 700 }} title="Cotizaciones">
                              {c.cotizaciones} C
                            </span>
                          </div>
                        </td>

                        {/* Gasto Acumulado */}
                        <td style={{ padding: '12px', textAlign: 'right', fontWeight: 800, color: c.gasto_acumulado > 0 ? '#4ade80' : 'rgba(255,255,255,0.5)' }}>
                          USD {formatUSD(c.gasto_acumulado)}
                        </td>

                        {/* Productos más comprados / cotizados */}
                        <td style={{ padding: '12px' }}>
                          {serviciosEntries.length === 0 ? (
                            <span style={{ color: 'rgba(255,255,255,0.45)', fontSize: '0.76rem' }}>Sin servicios</span>
                          ) : (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                              {serviciosEntries.slice(0, 3).map(([srvName, srvCount], sIdx) => (
                                <span
                                  key={srvName}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    padding: '3px 9px',
                                    borderRadius: '8px',
                                    fontSize: '0.73rem',
                                    fontWeight: sIdx === 0 ? 700 : 500,
                                    background: sIdx === 0 ? 'rgba(56, 189, 248, 0.18)' : 'rgba(255, 255, 255, 0.06)',
                                    color: sIdx === 0 ? '#7dd3fc' : 'rgba(255, 255, 255, 0.8)',
                                    border: `1px solid ${sIdx === 0 ? 'rgba(56, 189, 248, 0.4)' : 'rgba(255,255,255,0.1)'}`,
                                  }}
                                >
                                  <img
                                    src={SERVICE_ICONS[srvName] || imgServicios}
                                    alt=""
                                    style={{ width: '12px', height: '12px', objectFit: 'contain' }}
                                  />
                                  <span>{srvName}: {srvCount}</span>
                                </span>
                              ))}
                            </div>
                          )}
                        </td>

                        {/* Última actividad */}
                        <td style={{ padding: '12px', textAlign: 'center', color: 'rgba(255,255,255,0.75)', fontSize: '0.78rem' }}>
                          {c.ultima_fecha || '—'}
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
                Página {meta.current_page} de {meta.last_page} • Total: {meta.total} clientes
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

      {/* Detail Modal for Clicked Client */}
      {selectedClient && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(2, 6, 23, 0.78)',
            backdropFilter: 'blur(6px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
          onClick={() => setSelectedClient(null)}
        >
          <div
            className="dash-card"
            style={{
              width: '100%',
              maxWidth: '540px',
              padding: '24px',
              background: '#0f172a',
              border: '1px solid rgba(255,255,255,0.2)',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#ffffff' }}>
                  {selectedClient.nombre}
                </h3>
                <span style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.6)' }}>
                  {selectedClient.documento ? `Documento: ${selectedClient.documento} • ` : ''}
                  {selectedClient.telefono || 'Sin teléfono'}
                  {selectedClient.correo ? ` • ${selectedClient.correo}` : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedClient(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'rgba(255,255,255,0.7)',
                  fontSize: '1.4rem',
                  cursor: 'pointer',
                  lineHeight: 1,
                }}
              >
                ×
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
              <div style={{ padding: '10px 12px', borderRadius: '12px', background: 'rgba(255,255,255,0.05)' }}>
                <div style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.6)' }}>Gasto Acumulado</div>
                <div style={{ fontSize: '1rem', fontWeight: 800, color: '#4ade80' }}>
                  USD {formatUSD(selectedClient.gasto_acumulado)}
                </div>
              </div>
              <div style={{ padding: '10px 12px', borderRadius: '12px', background: 'rgba(255,255,255,0.05)' }}>
                <div style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.6)' }}>Ventas Confirmadas</div>
                <div style={{ fontSize: '1rem', fontWeight: 800, color: '#ffffff' }}>
                  {selectedClient.ventas_confirmadas}
                </div>
              </div>
              <div style={{ padding: '10px 12px', borderRadius: '12px', background: 'rgba(255,255,255,0.05)' }}>
                <div style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.6)' }}>Cotizaciones</div>
                <div style={{ fontSize: '1rem', fontWeight: 800, color: '#fb923c' }}>
                  {selectedClient.cotizaciones}
                </div>
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'rgba(255,255,255,0.8)', marginBottom: '8px' }}>
                Desglose de Productos / Servicios Comprados y Cotizados
              </div>
              {Object.keys(selectedClient.servicios || {}).length === 0 ? (
                <span style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.5)' }}>Sin servicios asociados.</span>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  {Object.entries(selectedClient.servicios).map(([sName, sCount]) => (
                    <div
                      key={sName}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 12px',
                        borderRadius: '10px',
                        background: 'rgba(255,255,255,0.04)',
                        border: '1px solid rgba(255,255,255,0.08)',
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: '#e2e8f0' }}>
                        <img src={SERVICE_ICONS[sName] || imgServicios} alt="" style={{ width: '15px', height: '15px' }} />
                        <span>{sName}</span>
                      </span>
                      <span style={{ fontWeight: 800, color: '#7dd3fc', fontSize: '0.85rem' }}>{sCount}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
