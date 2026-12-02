import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import axios from 'axios';
import { InformeCotizacionRapidaModal, VoucherServicioModal } from './modals';
import imgSearch from '../../assets/lupa.svg';
import imgreport from '../../assets/reportes.svg';
import imprimirIcon from '../../assets/Imprimir.svg';
import Badge from '../common/Badge';
import CustomDatePicker from '../common/CustomDatePicker';
import Pagination from '../common/Pagination';
import { formatDateDisplay } from '../../utils/quotePricing';

const PAGE_SIZE = 10;

export default function RegistroCotizaciones({ user, onNuevaCotizacion }) {
  const [cotizaciones, setCotizaciones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [filterTipo, setFilterTipo] = useState('todos'); // 'todos' | 'formal' | 'rapida'
  const [page, setPage] = useState(1);
  const [selectedCotizacion, setSelectedCotizacion] = useState(null);
  const [selectedCotizacionVoucher, setSelectedCotizacionVoucher] = useState(null);
  const requestSeqRef = useRef(0);

  const canViewAll = ['administrador', 'admin', 'lider', 'líder', 'operativo', 'administracion', 'contabilidad'].includes((user?.level || '').toLowerCase().trim());
  const showAsesorColumn = canViewAll;

  // Debounce del buscador para consultar registros antiguos en el servidor sin saturar
  useEffect(() => {
    const trimmed = searchTerm.trim();
    if (trimmed === '') {
      setDebouncedSearch('');
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedSearch(trimmed);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Cargar registro de cotizaciones desde el backend (últimos 4 meses por defecto, o histórico completo al buscar / filtrar por rango)
  const fetchCotizaciones = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const params = {};
      if (debouncedSearch) {
        params.search = debouncedSearch;
      }
      if (fechaDesde) {
        params.fecha_desde = fechaDesde;
      }
      if (fechaHasta) {
        params.fecha_hasta = fechaHasta;
      }
      const res = await axios.get('/v1/cotizaciones', { params });
      if (seq !== requestSeqRef.current) return;
      setCotizaciones(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      console.error('Error cargando registro de cotizaciones:', err);
      setError('No se pudo cargar el registro de cotizaciones. Intente nuevamente.');
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [debouncedSearch, fechaDesde, fechaHasta]);

  useEffect(() => {
    fetchCotizaciones();
  }, [fetchCotizaciones]);

  // Filtrado reactivo en memoria
  const filteredCotizaciones = useMemo(() => {
    return cotizaciones.filter(item => {
      // Filtro por tipo
      if (filterTipo !== 'todos' && item.tipo_registro !== filterTipo) {
        return false;
      }

      // Filtro por búsqueda
      if (!searchTerm.trim()) return true;

      const term = searchTerm.toLowerCase();
      const ficha = String(item.numero_ficha || '').toLowerCase();
      const cliente = (item.cliente?.nombre_completo || item.cliente?.nombres || '').toLowerCase();
      const doc = (item.cliente?.documento || '').toLowerCase();
      const asesor = (item.asesor || '').toLowerCase();

      return (
        ficha.includes(term) ||
        cliente.includes(term) ||
        doc.includes(term) ||
        asesor.includes(term)
      );
    });
  }, [cotizaciones, filterTipo, searchTerm]);

  const lastPage = Math.ceil(filteredCotizaciones.length / PAGE_SIZE);
  const currentPage = Math.min(page, Math.max(lastPage, 1));
  const paginatedCotizaciones = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredCotizaciones.slice(start, start + PAGE_SIZE);
  }, [filteredCotizaciones, currentPage]);

  // Métricas rápidas
  const totalCotizaciones = cotizaciones.length;
  const totalFormales = cotizaciones.filter(c => c.tipo_registro === 'formal').length;
  const totalRapidas = cotizaciones.filter(c => c.tipo_registro === 'rapida').length;
  const montoTotalCotizado = cotizaciones.reduce((acc, c) => acc + (Number(c.total_usd) || 0), 0);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '20px',
        maxWidth: '1280px',
        margin: '0 auto',
        width: '100%',
        paddingBottom: '30px',
      }}
    >
      {/* Header Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px',
          padding: '20px 24px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h1
              style={{
                margin: 0,
                fontSize: '1.45rem',
                fontWeight: '700',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <span>Registro de Cotizaciones Guardadas</span>
            </h1>
            <span
              title="Por defecto se cargan los últimos 4 meses para evitar sobrecargar la vista. Usa el buscador o el filtro por rango para consultar cotizaciones más antiguas."
              style={{
                fontSize: '0.75rem',
                fontWeight: '600',
                padding: '4px 10px',
                borderRadius: '999px',
                background: (fechaDesde || fechaHasta)
                  ? 'rgba(232, 114, 23, 0.18)'
                  : debouncedSearch
                  ? 'rgba(16, 185, 129, 0.16)'
                  : 'rgba(59, 130, 246, 0.18)',
                border: (fechaDesde || fechaHasta)
                  ? '1px solid rgba(232, 114, 23, 0.45)'
                  : debouncedSearch
                  ? '1px solid rgba(16, 185, 129, 0.4)'
                  : '1px solid rgba(96, 165, 250, 0.35)',
                color: (fechaDesde || fechaHasta)
                  ? '#FDBA74'
                  : debouncedSearch
                  ? '#6EE7B7'
                  : '#93C5FD',
              }}
            >
              {(fechaDesde || fechaHasta)
                ? `Rango: ${fechaDesde ? formatDateDisplay(fechaDesde) : '...'} - ${fechaHasta ? formatDateDisplay(fechaHasta) : '...'}`
                : debouncedSearch
                ? 'Búsqueda en todo el historial'
                : 'Últimos 4 meses'}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            onClick={fetchCotizaciones}
            disabled={loading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 16px',
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.18)',
              borderRadius: '10px',
              color: '#FFFFFF',
              fontSize: '0.875rem',
              fontWeight: '600',
              cursor: loading ? 'not-allowed' : 'pointer',
              transition: 'all 0.2s',
            }}
            title="Recargar cotizaciones guardadas"
          >
            <span>{loading ? 'Actualizando...' : 'Actualizar'}</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '14px',
        }}
      >
        <div
          style={{
            background: 'rgb(6, 18, 81)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            borderRadius: '12px',
            padding: '14px 18px',
          }}
        >
          <span style={{ fontSize: '0.8rem', color: '#94A3B8' }}>Cotizaciones Fichadas</span>
          <div style={{ fontSize: '1.5rem', fontWeight: '800', color: 'rgb(0 211 77)', marginTop: '4px' }}>
            {totalFormales}
          </div>
        </div>

        <div
          style={{
            background: 'rgb(6, 18, 81)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            borderRadius: '12px',
            padding: '14px 18px',
          }}
        >
          <span style={{ fontSize: '0.8rem', color: '#94A3B8' }}>Cotizaciones Rápidas</span>
          <div style={{ fontSize: '1.5rem', fontWeight: '800', color: 'rgb(232, 114, 23)', marginTop: '4px' }}>
            {totalRapidas}
          </div>
        </div>

        <div
          style={{
            background: 'rgb(6, 18, 81)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            borderRadius: '12px',
            padding: '14px 18px',
          }}
        >
          <span style={{ fontSize: '0.8rem', color: '#94A3B8' }}>Total Cotizaciones</span>
          <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#FFFFFF', marginTop: '4px' }}>
            {totalCotizaciones}
          </div>
        </div>

        {/*<div
          style={{
            background: 'rgb(6, 18, 81)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            borderRadius: '12px',
            padding: '14px 18px',
          }}
        >
          <span style={{ fontSize: '0.8rem', color: '#94A3B8' }}>Monto Total Cotizado</span>
          <div style={{ fontSize: '1.5rem', fontWeight: '800', color: 'rgb(0 211 77)', marginTop: '4px' }}>
            ${montoTotalCotizado.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
          </div>
        </div>*/}
      </div>

      {/* Filter and Search Bar (Image 1 Style) */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '10px',
          padding: '0px 4px',
        }}
      >
        {/* Search bar + Date Range Filter */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', flex: '1 1 auto' }}>
          <div style={{ position: 'relative', width: '320px', maxWidth: '100%' }}>
            <span
              style={{
                position: 'absolute',
                left: '14px',
                top: '50%',
                transform: 'translateY(-40%)',
                color: '#b9c8ddff',
                fontSize: '1rem',
                pointerEvents: 'none',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <img src={imgSearch} alt="" style={{ width: '20px', height: '20px' }} />
            </span>
            <input
              type="search"
              className="erp-input"
              placeholder="Buscar por ficha, cliente, cédula o asesor..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              style={{
                paddingLeft: '38px',
                paddingRight: searchTerm ? '34px' : '16px',
                borderRadius: '9999px',
                background: 'linear-gradient(150deg, rgb(255 255 255 / 8%) 1%, rgb(0 17 89 / 65%) 73%, rgb(255 255 255 / 39%) 108%)',
                height: '38px',
                boxShadow: 'rgba(0, 0, 0, 0.4) 3px 3px 6px, rgba(255, 255, 255, 0.05) -3px -3px 6px',
                border: '1px solid rgb(255 255 255 / 56%)',
                color: '#FFFFFF',
              }}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setDebouncedSearch('');
                  setPage(1);
                }}
                style={{
                  position: 'absolute',
                  right: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'transparent',
                  border: 'none',
                  color: '#94A3B8',
                  cursor: 'pointer',
                  fontSize: '14px',
                  padding: '2px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                title="Limpiar búsqueda"
              >
                ✕
              </button>
            )}
          </div>

          {/* Filtro por Rango de Fechas */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <div style={{ width: '142px' }}>
              <CustomDatePicker
                value={fechaDesde}
                onChange={(e) => {
                  setFechaDesde(e.target.value);
                  setPage(1);
                }}
                placeholder="Desde"
              />
            </div>
            <span style={{ color: '#94A3B8', fontSize: '0.8rem', fontWeight: '600' }}>–</span>
            <div style={{ width: '142px' }}>
              <CustomDatePicker
                value={fechaHasta}
                min={fechaDesde || undefined}
                onChange={(e) => {
                  setFechaHasta(e.target.value);
                  setPage(1);
                }}
                placeholder="Hasta"
              />
            </div>
            {(fechaDesde || fechaHasta) && (
              <button
                type="button"
                onClick={() => {
                  setFechaDesde('');
                  setFechaHasta('');
                  setPage(1);
                }}
                style={{
                  height: '38px',
                  padding: '0 12px',
                  borderRadius: '8px',
                  border: '1px solid rgba(248, 113, 113, 0.4)',
                  background: 'rgba(239, 68, 68, 0.14)',
                  color: '#FCA5A5',
                  fontSize: '0.78rem',
                  fontWeight: '600',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
                title="Restablecer a los últimos 4 meses"
              >
                Limpiar rango
              </button>
            )}
          </div>
        </div>

        {/* Filter Tabs (Image 1 Pill Style) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {[
            { id: 'todos', label: 'Todos' },
            { id: 'formal', label: 'Formales' },
            { id: 'rapida', label: 'Rápidas' },
          ].map(tab => {
            const active = filterTipo === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilterTipo(tab.id);
                  setPage(1);
                }}
                style={{
                  height: '38px',
                  padding: '0 20px',
                  borderRadius: '9999px',
                  border: active ? '1px solid rgb(201, 201, 201)' : '1px solid rgb(255 255 255 / 56%)',
                  background: active
                    ? 'linear-gradient(150deg, rgb(255 255 255 / 15%) 1%, rgb(182 183 185 / 20%) 73%, rgb(255 255 255 / 45%) 108%)'
                    : 'linear-gradient(150deg, rgb(255 255 255 / 8%) 1%, rgb(0 17 89 / 65%) 73%, rgb(255 255 255 / 39%) 108%)',
                  color: active ? '#FFFFFF' : '#b9c8ddff',
                  fontSize: '0.8125rem',
                  fontWeight: active ? '700' : '500',
                  boxShadow: active
                    ? '0 0 12px rgba(103 136 255 / 45%), rgba(0, 0, 0, 0.4) 3px 3px 6px'
                    : 'rgba(0, 0, 0, 0.4) 3px 3px 6px, rgba(255, 255, 255, 0.05) -3px -3px 6px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'all 0.2s ease',
                  fontFamily: 'inherit',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div
          style={{
            padding: '14px 18px',
            borderRadius: '10px',
            background: 'rgba(239, 68, 68, 0.15)',
            border: '1px solid rgba(239, 68, 68, 0.4)',
            color: '#EF4444',
            fontSize: '0.9rem',
          }}
        >
          {error}
        </div>
      )}

      {/* Table Container */}
      <div
        className="custom-scrollbar"
        style={{
          background: 'rgba(188, 192, 215, 0.09)',
          borderRadius: '14px',
          border: '1px solid rgba(255, 255, 255, 0.18)',
          overflow: 'hidden',
          boxShadow: '0 10px 30px rgba(0, 0, 0, 0.3)',
        }}
      >
        {loading ? (
          <div style={{ padding: '60px', textAlign: 'center', color: '#94A3B8' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                border: '3px solid rgba(232, 114, 23, 0.2)',
                borderTop: '3px solid #E87217',
                borderRadius: '50%',
                animation: 'spin 1s linear infinite',
                margin: '0 auto 14px auto',
              }}
            />
            <span>Cargando registro de cotizaciones guardadas...</span>
            <style>{`
              @keyframes spin {
                0% { transform: rotate(0deg); }
                100% { transform: rotate(360deg); }
              }
            `}</style>
          </div>
        ) : filteredCotizaciones.length === 0 ? (
          <div style={{ padding: '60px 20px', textAlign: 'center', color: '#94A3B8' }}>
            <h3 style={{ margin: '0 0 6px 0', color: '#FFFFFF', fontSize: '1.1rem' }}>
              No se encontraron cotizaciones registradas
            </h3>
            <p style={{ margin: 0, fontSize: '0.85rem' }}>
              {searchTerm
                ? 'No hay registros que coincidan con la búsqueda actual.'
                : 'Aún no has guardado cotizaciones. Todas las cotizaciones creadas aparecerán automáticamente aquí.'}
            </p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr
                  style={{
                    background: 'rgba(232, 114, 23, 0.15)',
                    color: '#fff',
                    borderBottom: '1px solid rgba(255, 255, 255, 0.18)',
                    textTransform: 'uppercase',
                    fontSize: '0.735rem',
                    letterSpacing: '0.05em',
                  }}
                >
                  <th style={{ padding: '14px 18px' }}>Número de ficha</th>
                  <th style={{ padding: '14px 18px' }}>Fecha y Hora</th>
                  <th style={{ padding: '14px 18px' }}>Cliente Principal</th>
                  {showAsesorColumn && <th style={{ padding: '14px 18px' }}>Asesor</th>}
                  <th style={{ padding: '14px 18px', textAlign: 'center' }}>Pax</th>
                  <th style={{ padding: '14px 18px' }}>Total Cotizado</th>
                  <th style={{ padding: '14px 18px', textAlign: 'center' }}>Tipo</th>
                  <th style={{ padding: '14px 18px', textAlign: 'center' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {paginatedCotizaciones.map((cotiz, idx) => {
                  const clienteNombre = cotiz.cliente?.nombre_completo || cotiz.cliente?.nombres || 'Cliente General';
                  const clienteDoc = cotiz.cliente?.documento ? `${cotiz.cliente?.tipo_documento || 'V'}-${cotiz.cliente.documento}` : '';
                  const totalPax = cotiz.pax?.total || (cotiz.pax?.adultos || 1);
                  const isFormal = cotiz.tipo_registro === 'formal';

                  return (
                    <tr
                      key={cotiz.uid || cotiz.id || idx}
                      style={{
                        borderBottom: '1px solid rgba(255, 255, 255, 0.22)',
                        background: idx % 2 === 0 ? 'rgba(255, 255, 255, 0.01)' : 'rgba(255, 255, 255, 0.03)',
                        transition: 'background 0.15s ease',
                      }}
                      onMouseEnter={e => e.currentTarget.style.background = 'rgba(255, 255, 255, 0.08)'}
                      onMouseLeave={e => e.currentTarget.style.background = idx % 2 === 0 ? 'rgba(255, 255, 255, 0.01)' : 'rgba(255, 255, 255, 0.03)'}
                    >
                      {/* Número de ficha */}
                      <td style={{ padding: '14px 18px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span
                            style={{
                              fontWeight: '700',
                              color: '#FFFFFF',
                              fontFamily: 'monospace',
                              fontSize: '0.9rem',
                            }}
                          >
                            {cotiz.numero_ficha || cotiz.id}
                          </span>
                        </div>
                      </td>

                      {/* Fecha */}
                      <td style={{ padding: '14px 18px', color: '#CBD5E1', whiteSpace: 'nowrap' }}>
                        <div>{new Date(cotiz.fecha).toLocaleDateString('es-VE')}</div>
                        <div style={{ fontSize: '0.75rem', color: '#b9c8dd' }}>
                          {new Date(cotiz.fecha).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </td>

                      {/* Cliente */}
                      <td style={{ padding: '14px 18px' }}>
                        <div style={{ fontWeight: '600', color: '#FFFFFF' }}>
                          {clienteNombre}
                        </div>
                        {clienteDoc && (
                          <div style={{ fontSize: '0.75rem', color: '#b9c8dd' }}>
                            {clienteDoc}
                          </div>
                        )}
                      </td>

                      {/* Asesor */}
                      {showAsesorColumn && (
                        <td style={{ padding: '14px 18px', color: '#CBD5E1' }}>
                          {cotiz.asesor || 'Asesor'}
                        </td>
                      )}

                      {/* Pax */}
                      <td style={{ padding: '14px 18px', textAlign: 'center' }}>
                        <Badge status="badge-neutral">{totalPax} Pax</Badge>
                      </td>

                      {/* Total */}
                      <td style={{ padding: '14px 18px' }}>
                        <div style={{ fontWeight: '800', color: '#E87217', fontSize: '0.95rem' }}>
                          ${Number(cotiz.total_usd || 0).toFixed(2)} 
                        </div>
                        {/*<div style={{ fontSize: '0.75rem', color: '#b9c8dd' }}>
                          Ref. Bs. {(Number(cotiz.total_usd || 0) * 62.5).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>*/}
                      </td>

                      {/* Tipo */}
                      <td style={{ padding: '14px 18px', textAlign: 'center' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 10px',
                            borderRadius: '9999px',
                            fontSize: '0.75rem',
                            fontWeight: '600',
                            background: isFormal ? 'rgba(37, 99, 235, 0.2)' : 'rgba(232, 114, 23, 0.2)',
                            color: isFormal ? '#60A5FA' : '#FB923C',
                            border: `1px solid ${isFormal ? 'rgba(37, 99, 235, 0.4)' : 'rgba(232, 114, 23, 0.4)'}`,
                          }}
                        >
                          {isFormal ? 'Formal' : 'Rápida'}
                        </span>
                      </td>

                      {/* Acciones */}
                      <td style={{ padding: '14px 18px', textAlign: 'center' }}>
                        <button
                          type="button"
                          onClick={() => setSelectedCotizacion(cotiz)}
                          title="Generar y visualizar el documento de Cotización"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '4px 4px',
                            background: 'transparent',
                            border: 'transparent',
                            borderRadius: '8px',
                            color: '#FFFFFF',
                            fontSize: '0.8rem',
                            fontWeight: '600',
                            cursor: 'pointer',
                            transition: 'all 0.2s ease',
                            whiteSpace: 'nowrap',
                          }}
                          onMouseEnter={e => {
                            e.currentTarget.style.background = 'rgba(255, 255, 255, 0.22)';
                            e.currentTarget.style.transform = 'translateY(-1px)';
                          }}
                          onMouseLeave={e => {
                            e.currentTarget.style.background = 'transparent';
                            e.currentTarget.style.transform = 'translateY(0)';
                          }}
                        >
                          <img src={imgreport} alt="" style={{ width: '18px', height: '18px' }} />
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedCotizacionVoucher(cotiz)}
                          title="Ver / Imprimir Vouchers de Servicio"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '4px 4px',
                            background: 'transparent',
                            border: 'transparent',
                            borderRadius: '8px',
                            color: '#FFFFFF',
                            fontSize: '0.8rem',
                            fontWeight: '600',
                            cursor: 'pointer',
                            transition: 'all 0.2s ease',
                            whiteSpace: 'nowrap',
                            marginLeft: '6px',
                          }}
                          onMouseEnter={e => {
                            e.currentTarget.style.background = 'rgba(242, 101, 34, 0.25)';
                            e.currentTarget.style.transform = 'translateY(-1px)';
                          }}
                          onMouseLeave={e => {
                            e.currentTarget.style.background = 'transparent';
                            e.currentTarget.style.transform = 'translateY(0)';
                          }}
                        >
                          <img src={imprimirIcon} alt="Voucher" style={{ width: '18px', height: '18px', filter: 'brightness(0) saturate(100%) invert(67%) sepia(85%) saturate(3025%) hue-rotate(345deg) brightness(101%) contrast(98%)' }} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!loading && filteredCotizaciones.length > 0 && (
          <div
            style={{
              padding: '12px 20px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderTop: '1px solid rgba(255, 255, 255, 0.08)',
              fontSize: '0.8125rem',
              color: '#94A3B8',
            }}
          >
            <span>
              Mostrando {(currentPage - 1) * PAGE_SIZE + 1}-
              {Math.min(currentPage * PAGE_SIZE, filteredCotizaciones.length)} de {filteredCotizaciones.length}
            </span>
            <Pagination page={currentPage} lastPage={lastPage} setPage={setPage} />
          </div>
        )}
      </div>

      {/* Modal Documento Cotización Rápida */}
      <InformeCotizacionRapidaModal
        isOpen={!!selectedCotizacion}
        onClose={() => setSelectedCotizacion(null)}
        cotizacion={selectedCotizacion}
        tasaReferencialVES={62.50}
      />

      {/* Modal Voucher de Servicio Oficial */}
      {selectedCotizacionVoucher && (
        <VoucherServicioModal
          isOpen={!!selectedCotizacionVoucher}
          onClose={() => setSelectedCotizacionVoucher(null)}
          cotizacion={selectedCotizacionVoucher}
        />
      )}
    </div>
  );
}
