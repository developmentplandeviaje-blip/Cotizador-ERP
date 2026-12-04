import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import axios from 'axios';
import Badge from '../common/Badge';
import ConfirmationModal from '../common/ConfirmationModal';
import CustomSelect from '../common/CustomSelect';
import CustomDatePicker from '../common/CustomDatePicker';
import Pagination from '../common/Pagination';
import { DetalleVentaModal, RegistrarPagoModal, VoucherServicioModal, NotaCreditoModal } from './modals';
import EditarCotizacion from './EditarCotizacion';
import InformeCotizacionRapidaModal from '../cotizacion/modals/InformeCotizacionRapidaModal';
import { showToast } from '../../utils/toast';
import { formatMontoMoneda, formatDateDisplay } from '../../utils/quotePricing';
import imgSearch from '../../assets/lupa.svg';
import imgpago from '../../assets/cash-stack.svg';
import imgconfirmar from '../../assets/check-all.svg';
import imgedit from '../../assets/pencil-square.svg';
import imprimirIcon from '../../assets/Imprimir.svg';

const PAGE_SIZE = 10;

export default function VentasList({ tipo = 'agencia', user }) {
  const [ventas, setVentas] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filtros
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [filterEstado, setFilterEstado] = useState('todos'); // 'todos' | 'Venta' | 'Cotizacion'
  const [filterPago, setFilterPago] = useState('todos'); // 'todos' | 'pagado' | 'pendiente'
  const [filterAliadoId, setFilterAliadoId] = useState('');
  const [page, setPage] = useState(1);
  const requestSeqRef = useRef(0);

  // Debounce del buscador para consultar registros históricos en el servidor sin saturar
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

  // Reiniciar filtros al cambiar de pestaña de ventas (Agencia / Freelancer / Aliados)
  useEffect(() => {
    setSearchTerm('');
    setDebouncedSearch('');
    setFechaDesde('');
    setFechaHasta('');
    setFilterEstado('todos');
    setFilterPago('todos');
    setFilterAliadoId('');
    setPage(1);
  }, [tipo]);

  // Modales y Edición con persistencia de URL y sessionStorage
  const getInitialEditingVentaId = () => {
    try {
      const hash = window.location.hash || '';
      if (hash.includes('?')) {
        const queryString = hash.split('?')[1] || '';
        const params = new URLSearchParams(queryString);
        const urlId = params.get('editar') || params.get('id');
        if (urlId) return urlId;
      }
      const saved = sessionStorage.getItem(`editing_venta_${tipo}`);
      if (saved) return saved;
    } catch {}
    return null;
  };

  const [editingVentaId, setEditingVentaId] = useState(getInitialEditingVentaId);

  const handleSelectEditingVenta = useCallback((id) => {
    setEditingVentaId(id);
    try {
      if (id) {
        sessionStorage.setItem(`editing_venta_${tipo}`, String(id));
        window.location.hash = `ventas_${tipo}?editar=${id}`;
      } else {
        sessionStorage.removeItem(`editing_venta_${tipo}`);
        window.location.hash = `ventas_${tipo}`;
      }
    } catch {}
  }, [tipo]);

  const [selectedVentaDetalle, setSelectedVentaDetalle] = useState(null);
  const [selectedVentaPago, setSelectedVentaPago] = useState(null);
  const [confirmingVenta, setConfirmingVenta] = useState(null);
  const [isConfirmingSale, setIsConfirmingSale] = useState(false);
  const [selectedVentaInforme, setSelectedVentaInforme] = useState(null);
  const [loadingInforme, setLoadingInforme] = useState(false);
  const [selectedVentaVoucher, setSelectedVentaVoucher] = useState(null);
  const [loadingVoucher, setLoadingVoucher] = useState(false);
  const [selectedVentaNotaCredito, setSelectedVentaNotaCredito] = useState(null);
  const [loadingNotaCredito, setLoadingNotaCredito] = useState(false);

  // Carga completa de la venta para visor de Nota de Crédito oficial
  const handleOpenNotaCredito = async (v) => {
    if (!v) return;
    setLoadingNotaCredito(true);
    try {
      const res = await axios.get(`/v1/ventas/${v.id}`);
      const data = res.data || {};
      const fullVenta = data.venta || v;
      setSelectedVentaNotaCredito({
        ...fullVenta,
        items: data.totales?.items || fullVenta.items || [],
        totales: data.totales,
      });
    } catch (err) {
      console.warn('Error al cargar detalle completo para Nota de Crédito:', err);
      setSelectedVentaNotaCredito(v);
    } finally {
      setLoadingNotaCredito(false);
    }
  };

  // Carga completa de la venta para visor de vouchers oficiales
  const handleOpenVoucher = async (v) => {
    if (!v) return;
    setLoadingVoucher(true);
    try {
      const res = await axios.get(`/v1/ventas/${v.id}`);
      const data = res.data || {};
      const fullVenta = data.venta || v;
      setSelectedVentaVoucher({
        ...fullVenta,
        items: data.totales?.items || fullVenta.items || [],
        totales: data.totales,
      });
    } catch (err) {
      console.warn('Error al cargar detalle completo para vouchers:', err);
      setSelectedVentaVoucher(v);
    } finally {
      setLoadingVoucher(false);
    }
  };

  // Carga completa de la venta para visor de informe oficial
  const handleOpenInforme = async (v) => {
    if (!v) return;
    setLoadingInforme(true);
    try {
      const res = await axios.get(`/v1/ventas/${v.id}`);
      const data = res.data || {};
      const fullVenta = data.venta || v;
      setSelectedVentaInforme({
        ...fullVenta,
        items: data.totales?.items || fullVenta.items || [],
        totales: data.totales,
      });
    } catch (err) {
      console.warn('Error al cargar detalle completo para informe:', err);
      setSelectedVentaInforme(v);
    } finally {
      setLoadingInforme(false);
    }
  };

  // Código Diario de Administrador para desbloqueo
  const canCopyDailyCode = ['administrador', 'admin', 'administracion', 'administración', 'sub gerente', 'gerente'].includes((user?.level || '').toLowerCase().trim());
  const canViewAllSales = ['administrador', 'admin', 'lider', 'líder', 'operativo', 'administracion', 'contabilidad'].includes((user?.level || '').toLowerCase().trim());
  const showAsesorColumn = canViewAllSales;
  const totalColumns = 7 + (showAsesorColumn ? 1 : 0) + (tipo === 'aliados' ? 1 : 0);
  const [dailyCode, setDailyCode] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (!canCopyDailyCode) return;
    axios.get('/v1/ventas/autorizacion/codigo-diario')
      .then((res) => {
        if (res.data?.codigo) setDailyCode(res.data.codigo);
      })
      .catch((err) => console.warn('Error al cargar código diario en ventas:', err));
  }, [canCopyDailyCode]);

  const handleCopyCode = () => {
    if (!dailyCode) return;
    navigator.clipboard.writeText(dailyCode);
    setCopiedCode(true);
    showToast.success(`Código copiado: ${dailyCode}`);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  // Título e información según el tipo
  const infoConfig = useMemo(() => {
    switch (tipo) {
      case 'freelancer':
        return {
          title: 'Ventas Freelancer',
          subtitle: '',
          icon: '👤',
        };
      case 'aliados':
        return {
          title: 'Ventas Aliados Comerciales',
          subtitle: '',
          icon: '🏢',
        };
      case 'agencia':
      default:
        return {
          title: 'Ventas Agencia',
          subtitle: '',
          icon: '💼',
        };
    }
  }, [tipo]);

  // Carga de ventas desde el backend (últimos 4 meses por defecto, o histórico completo al buscar / filtrar por rango)
  const fetchVentas = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const params = {};
      if (filterEstado !== 'todos') {
        params.estado = filterEstado;
      }
      if (tipo === 'aliados' && filterAliadoId) {
        params.id_aliado = filterAliadoId;
      }
      if (debouncedSearch) {
        params.search = debouncedSearch;
      }
      if (fechaDesde) {
        params.fecha_desde = fechaDesde;
      }
      if (fechaHasta) {
        params.fecha_hasta = fechaHasta;
      }

      const res = await axios.get(`/v1/ventas/${tipo}`, { params });
      if (seq !== requestSeqRef.current) return;
      const data = res.data || {};
      setVentas(Array.isArray(data.ventas) ? data.ventas : []);
      setStats(data.stats || null);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      console.error(`Error al cargar ventas (${tipo}):`, err);
      setError('No se pudieron cargar las ventas. Intente nuevamente.');
      showToast.error('Error al cargar ventas.');
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [tipo, filterEstado, filterAliadoId, debouncedSearch, fechaDesde, fechaHasta]);

  useEffect(() => {
    fetchVentas();
  }, [fetchVentas]);

  // Listener para sincronización de acceso rápido desde menú lateral y recarga/navegación de URL
  useEffect(() => {
    const handleResetView = (e) => {
      if (e.detail === `ventas_${tipo}` || e.detail === tipo) {
        try {
          sessionStorage.removeItem(`editing_venta_${tipo}`);
        } catch {}
        setEditingVentaId(null);
        window.location.hash = `ventas_${tipo}`;
        fetchVentas();
      }
    };

    const handleHashChange = () => {
      const raw = window.location.hash || '';
      const [path, queryString] = raw.replace(/^#/, '').split('?');
      if (path === `ventas_${tipo}`) {
        const params = new URLSearchParams(queryString || '');
        const idFromUrl = params.get('editar') || params.get('id');
        if (!idFromUrl && editingVentaId) {
          try {
            sessionStorage.removeItem(`editing_venta_${tipo}`);
          } catch {}
          setEditingVentaId(null);
          fetchVentas();
        } else if (idFromUrl && idFromUrl !== editingVentaId) {
          try {
            sessionStorage.setItem(`editing_venta_${tipo}`, idFromUrl);
          } catch {}
          setEditingVentaId(idFromUrl);
        }
      }
    };

    window.addEventListener('app:reset_view', handleResetView);
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('app:reset_view', handleResetView);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, [tipo, editingVentaId, fetchVentas]);

  // Confirmar Venta
  const handleConfirmSale = async () => {
    if (!confirmingVenta) return;
    setIsConfirmingSale(true);
    try {
      await axios.patch(`/v1/ventas/${confirmingVenta.id}/confirmar`);
      showToast.success(`Venta ${confirmingVenta.numero_ficha || confirmingVenta.id} confirmada con éxito.`);
      setConfirmingVenta(null);
      fetchVentas();
    } catch (err) {
      console.error('Error al confirmar venta:', err);
      const msg = err.response?.data?.message || err.response?.data?.error || 'No se pudo confirmar la venta.';
      showToast.error(msg);
    } finally {
      setIsConfirmingSale(false);
    }
  };

  // Filtrado reactivo en memoria
  const filteredVentas = useMemo(() => {
    return ventas.filter((v) => {
      const isConfirmed = ['confirmada', 'venta', 'confirmado'].includes((v.estado || '').toLowerCase());

      // Filtro por Estado de Pago: únicamente aplica a fichas en estado de Venta Confirmada
      if (filterPago === 'pagado') {
        if (!isConfirmed) return false;
        if ((v.saldo_pendiente || 0) > 0.01) return false;
      } else if (filterPago === 'pendiente') {
        if (!isConfirmed) return false;
        if ((v.saldo_pendiente || 0) <= 0.01) return false;
      }

      // Filtro de Búsqueda
      if (!searchTerm.trim()) return true;

      const term = searchTerm.toLowerCase();
      const ficha = String(v.numero_ficha || '').toLowerCase();
      const cliente = (v.cliente?.nombre_completo || '').toLowerCase();
      const doc = (v.cliente?.documento || '').toLowerCase();
      const asesor = (v.asesor?.name || '').toLowerCase();
      const aliado = (v.aliado?.razon_social || '').toLowerCase();

      return (
        ficha.includes(term) ||
        cliente.includes(term) ||
        doc.includes(term) ||
        asesor.includes(term) ||
        aliado.includes(term)
      );
    });
  }, [ventas, filterPago, searchTerm]);

  const lastPage = Math.ceil(filteredVentas.length / PAGE_SIZE);
  const currentPage = Math.min(page, Math.max(lastPage, 1));
  const paginatedVentas = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredVentas.slice(start, start + PAGE_SIZE);
  }, [filteredVentas, currentPage]);

  // Lista de aliados únicos para el filtro desplegable
  const aliadosList = useMemo(() => {
    if (tipo !== 'aliados' || !stats?.aliados_resumen) return [];
    return stats.aliados_resumen;
  }, [tipo, stats]);

  // Si se está editando una cotización o venta, renderizar la vista de edición inteligente
  if (editingVentaId) {
    return (
      <EditarCotizacion
        ventaId={editingVentaId}
        user={user}
        tipoScope={tipo}
        onVolver={() => {
          handleSelectEditingVenta(null);
          fetchVentas();
        }}
      />
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '20px',
        maxWidth: '1380px',
        margin: '0 auto',
        width: '100%',
        paddingBottom: '40px',
      }}
    >
      {/* Cabecera Principal */}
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
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: '1.4rem', fontWeight: '800', color: '#FFFFFF' }}>
                {infoConfig.title}
              </h1>
              <span
                title="Por defecto se cargan los últimos 4 meses para mantener la página ágil. Usa el buscador o el filtro por rango para ver registros más antiguos."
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
            {infoConfig.subtitle && (
              <p style={{ margin: '3px 0 0 0', fontSize: '0.85rem', color: '#94A3B8' }}>
                {infoConfig.subtitle}
              </p>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>

          <button
            type="button"
            onClick={fetchVentas}
            disabled={loading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 18px',
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.18)',
              borderRadius: '10px',
              color: '#FFFFFF',
              fontSize: '0.875rem',
              fontWeight: '600',
              cursor: loading ? 'not-allowed' : 'pointer',
              transition: 'all 0.2s',
            }}
            title="Recargar lista de ventas"
          >
            <span>{loading ? 'Cargando...' : 'Actualizar'}</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: tipo === 'aliados' ? 'repeat(auto-fit, minmax(200px, 1fr))' : 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '14px',
        }}
      >
        {/* Total Ventas */}
        <div
          style={{
            background: 'rgb(6, 18, 81)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            borderRadius: '12px',
            padding: '16px 20px',
          }}
        >
          <span style={{ fontSize: '0.78rem', color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Ventas Totales
          </span>
          <div style={{ fontSize: '1.6rem', fontWeight: '800', color: '#E87217', marginTop: '4px' }}>
            ${Number(stats?.total_ventas_usd || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>

        {/* Total Pagado */}
        <div
          style={{
            background: 'rgb(6, 18, 81)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            borderRadius: '12px',
            padding: '16px 20px',
          }}
        >
          <span style={{ fontSize: '0.78rem', color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Total Abonado
          </span>
          <div style={{ fontSize: '1.6rem', fontWeight: '800', color: '#4ADE80', marginTop: '4px' }}>
            ${Number(stats?.total_pagado_usd || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>

        {/* Monto Pendiente */}
        <div
          style={{
            background: 'rgb(6, 18, 81)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            borderRadius: '12px',
            padding: '16px 20px',
          }}
        >
          <span style={{ fontSize: '0.78rem', color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Monto Pendiente
          </span>
          <div
            style={{
              fontSize: '1.6rem',
              fontWeight: '800',
              color: (stats?.total_saldo_pendiente_usd || 0) > 0 ? '#F87171' : '#94A3B8',
              marginTop: '4px',
            }}
          >
            ${Number(stats?.total_saldo_pendiente_usd || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>

        {/* Cantidad Ventas */}
        <div
          style={{
            background: 'rgb(6, 18, 81)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            borderRadius: '12px',
            padding: '16px 20px',
          }}
        >
          <span style={{ fontSize: '0.78rem', color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Operaciones
          </span>
          <div style={{ fontSize: '1.6rem', fontWeight: '800', color: '#FFFFFF', marginTop: '4px' }}>
            {stats?.cantidad_ventas || ventas.length}
          </div>
        </div>

        {/* Métrica adicional para Aliados */}
        {tipo === 'aliados' && (
          <div
            style={{
              background: 'rgb(6, 18, 81)',
              border: '1px solid rgba(56, 189, 248, 0.3)',
              borderRadius: '12px',
              padding: '16px 20px',
            }}
          >
            <span style={{ fontSize: '0.78rem', color: '#38BDF8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Empresas Aliadas
            </span>
            <div style={{ fontSize: '1.6rem', fontWeight: '800', color: '#38BDF8', marginTop: '4px' }}>
              {stats?.empresas_aliadas_count || 0}
            </div>
          </div>
        )}
      </div>

      {/* Resumen Consolidado de Empresas Aliadas (Solo para Aliados) */}
      {tipo === 'aliados' && stats?.aliados_resumen && stats.aliados_resumen.length > 0 && (
        <div
          style={{
            background: 'rgba(255, 255, 255, 0.03)',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            borderRadius: '14px',
            padding: '16px 20px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
            <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: '700', color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '8px' }}>
              Consolidado por Empresa Aliada
            </h3>
            {filterAliadoId && (
              <button
                type="button"
                onClick={() => {
                  setFilterAliadoId('');
                  setPage(1);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#38BDF8',
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  textDecoration: 'underline',
                }}
              >
                Limpiar filtro de aliado
              </button>
            )}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: '12px',
            }}
          >
            {stats.aliados_resumen.map((al) => {
              const isSelected = String(filterAliadoId) === String(al.id);
              return (
                <div
                  key={al.id}
                  onClick={() => {
                    setFilterAliadoId(isSelected ? '' : String(al.id));
                    setPage(1);
                  }}
                  style={{
                    background: isSelected ? 'rgba(56, 189, 248, 0.12)' : 'rgba(255, 255, 255, 0.04)',
                    border: isSelected ? '1px solid #38BDF8' : '1px solid rgba(255, 255, 255, 0.1)',
                    borderRadius: '10px',
                    padding: '12px 14px',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                  title="Haga clic para filtrar ventas de esta empresa"
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div style={{ fontWeight: '700', color: '#FFFFFF', fontSize: '0.9rem' }}>
                      {al.razon_social}
                    </div>
                    <span style={{ fontSize: '0.725rem', color: '#94A3B8' }}>{al.rif}</span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '10px', fontSize: '0.8rem' }}>
                    <div>
                      <span style={{ color: '#94A3B8', fontSize: '0.7rem' }}>Ventas: </span>
                      <strong style={{ color: '#CBD5E1' }}>{al.cantidad_ventas}</strong>
                    </div>
                    <div>
                      <span style={{ color: '#94A3B8', fontSize: '0.7rem' }}>Total: </span>
                      <strong style={{ color: '#E87217' }}>${Number(al.total_ventas_usd).toFixed(2)}</strong>
                    </div>
                    <div>
                      <span style={{ color: '#94A3B8', fontSize: '0.7rem' }}>Monto: </span>
                      <strong style={{ color: al.total_saldo_usd > 0 ? '#F87171' : '#4ADE80' }}>
                        ${Number(al.total_saldo_usd).toFixed(2)}
                      </strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Barra de Filtros y Búsqueda */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          padding: '0 4px',
        }}
      >
        {/* Barra de Búsqueda + Filtro por Rango de Fechas */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', flex: '1 1 auto' }}>
          <div style={{ position: 'relative', width: '320px', maxWidth: '100%' }}>
            <span
              style={{
                position: 'absolute',
                left: '14px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#b9c8ddff',
                pointerEvents: 'none',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <img src={imgSearch} alt="" style={{ width: '18px', height: '18px' }} />
            </span>
            <input
              type="text"
              className="erp-input"
              placeholder="Buscar por ficha, cliente o asesor..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              style={{
                width: '100%',
                paddingLeft: '40px',
                paddingRight: searchTerm ? '34px' : '16px',
                borderRadius: '9999px',
                background: 'linear-gradient(150deg, rgb(255 255 255 / 8%) 1%, rgb(0 17 89 / 65%) 73%, rgb(255 255 255 / 39%) 108%)',
                height: '38px',
                boxShadow: 'rgba(0, 0, 0, 0.4) 3px 3px 6px, rgba(255, 255, 255, 0.05) -3px -3px 6px',
                border: '1px solid rgb(255 255 255 / 56%)',
                color: '#FFFFFF',
                fontSize: '0.875rem',
                outline: 'none',
                boxSizing: 'border-box',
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

        {/* Pestañas de Filtro (Estado y Pago) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {/* Pestañas Estado Venta */}
          {[
            { id: 'todos', label: 'Todos' },
            { id: 'Venta', label: 'Ventas' },
            { id: 'Cotizacion', label: 'Cotizaciones' },
          ].map((tab) => {
            const active = filterEstado === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilterEstado(tab.id);
                  setPage(1);
                }}
                style={{
                  height: '38px',
                  padding: '0 18px',
                  borderRadius: '9999px',
                  border: active ? '1px solid rgb(201, 201, 201)' : '1px solid rgb(255 255 255 / 56%)',
                  background: active
                    ? 'linear-gradient(150deg, rgb(255 255 255 / 15%) 1%, rgb(182 183 185 / 20%) 73%, rgb(255 255 255 / 45%) 108%)'
                    : 'linear-gradient(150deg, rgb(255 255 255 / 8%) 1%, rgb(0 17 89 / 65%) 73%, rgb(255 255 255 / 39%) 108%)',
                  color: active ? '#FFFFFF' : '#b9c8ddff',
                  fontSize: '0.8125rem',
                  fontWeight: active ? '700' : '500',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
              >
                {tab.label}
              </button>
            );
          })}

          <div style={{ width: '1px', height: '24px', background: 'rgba(255, 255, 255, 0.2)', margin: '0 4px' }} />

          {/* Filtro Estado de Pago */}
          <CustomSelect
            value={filterPago}
            onChange={(e) => {
              setFilterPago(e.target.value);
              setPage(1);
            }}
            options={[
              { value: 'todos', label: 'Todos' },
              { value: 'pagado', label: 'Totalmente Pagado' },
              { value: 'pendiente', label: 'Con Monto Pendiente' },
            ]}
            style={{ width: '190px' }}
          />

          {/* Dropdown de Aliado si aplica */}
          {tipo === 'aliados' && aliadosList.length > 0 && (
            <CustomSelect
              value={filterAliadoId}
              onChange={(e) => {
                setFilterAliadoId(e.target.value);
                setPage(1);
              }}
              options={[
                { value: '', label: 'Todas las Empresas' },
                ...aliadosList.map((al) => ({
                  value: String(al.id),
                  label: al.razon_social,
                })),
              ]}
              style={{ width: '210px' }}
            />
          )}
        </div>
      </div>

      {/* Tabla de Ventas */}
      <div
        className="custom-scrollbar"
        style={{
          background: 'rgba(188, 192, 215, 0.09)',
          border: '1px solid rgba(255, 255, 255, 0.18)',
          borderRadius: '14px',
          overflow: 'hidden',
          boxShadow: '0 10px 30px rgba(0, 0, 0, 0.3)',
        }}
      >
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.875rem', padding: '0px 20px',}}>
            <thead>
              <tr
                style={{
                  background: 'rgba(232, 114, 23, 0.15)',
                  color: '#fff',
                  borderBottom: '1px solid rgba(255, 255, 255, 0.18)',
                  fontSize: '0.735rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                }}
              >
                <th style={{ padding: '14px 18px 14px 30px' }}>N° Ficha</th>
                <th style={{ padding: '14px 18px' }}>Fecha</th>
                <th style={{ padding: '14px 18px' }}>Cliente Principal</th>
                {showAsesorColumn && <th style={{ padding: '14px 18px' }}>Asesor</th>}
                {tipo === 'aliados' && <th style={{ padding: '14px 18px' }}>Empresa Aliada</th>}
                {/*<th style={{ padding: '14px 18px', textAlign: 'center' }}>Pax</th>*/}
                <th style={{ padding: '14px 18px', textAlign: 'right' }}>Monto Total</th>
                <th style={{ padding: '14px 18px', textAlign: 'right' }}>Abono / Pendiente</th>
                <th style={{ padding: '14px 18px', textAlign: 'center' }}>Estado</th>
                <th style={{ padding: '14px 30px 14px 18px', textAlign: 'center' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={totalColumns} style={{ padding: '60px', textAlign: 'center', color: '#FFFFFF' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
                      <span className="spinner" />
                      <span>Cargando listado de ventas...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredVentas.length === 0 ? (
                <tr>
                  <td colSpan={totalColumns} style={{ padding: '60px', textAlign: 'center', color: '#FFFFFF' }}>
                    No se encontraron ventas para los criterios seleccionados.
                  </td>
                </tr>
              ) : (
                paginatedVentas.map((v) => {
                  const isConfirmed = ['confirmada', 'venta', 'confirmado'].includes((v.estado || '').toLowerCase());
                  const saldo = v.saldo_pendiente || 0;
                  const isPaid = saldo <= 0.01 && (v.total_pagado || 0) > 0;

                  return (
                    <tr
                      key={v.id}
                      style={{
                        borderBottom: '1px solid rgba(255, 255, 255, 0.22)',
                        transition: 'background 0.15s',
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255, 255, 255, 0.08)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      {/* Número de ficha */}
                      <td style={{ padding: '14px 18px 14px 30px' }}>
                        <div style={{ fontWeight: '700', color: '#FFFFFF', fontFamily: 'monospace', fontSize: '0.9rem' }}>
                          {v.numero_ficha || v.id}
                        </div>
                      </td>

                      {/* Fecha */}
                      <td style={{ padding: '14px 18px', color: '#F8FAFC', fontSize: '0.825rem' }}>
                        {v.fecha_creacion ? new Date(v.fecha_creacion).toLocaleDateString('es-VE') : 'N/A'}
                      </td>

                      {/* Cliente Principal */}
                      <td style={{ padding: '14px 18px' }}>
                        <div style={{ fontWeight: '600', color: '#FFFFFF' }}>
                          {v.cliente?.nombre_completo || 'Cliente General'}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#CBD5E1' }}>
                          {v.cliente?.documento ? `${v.cliente.tipo_documento || 'V'}-${v.cliente.documento}` : 'Sin documento'}
                        </div>
                      </td>

                      {/* Asesor */}
                      {showAsesorColumn && (
                        <td style={{ padding: '14px 18px' }}>
                          <div style={{ color: '#F8FAFC', fontWeight: '500' }}>
                            {v.asesor?.name || 'Asesor'}
                          </div>
                          {v.freelancer && (
                            <div style={{ fontSize: '0.7rem', color: '#CBD5E1' }}>
                              {v.freelancer.nombre}
                            </div>
                          )}
                        </td>
                      )}

                      {/* Empresa Aliada (si tipo === 'aliados') */}
                      {tipo === 'aliados' && (
                        <td style={{ padding: '14px 18px' }}>
                          {v.aliado ? (
                            <div>
                              <div style={{ fontWeight: '600', color: '#38BDF8', fontSize: '0.825rem' }}>
                                {v.aliado.razon_social}
                              </div>
                              <div style={{ fontSize: '0.7rem', color: '#F8FAFC' }}>{v.aliado.rif}</div>
                            </div>
                          ) : (
                            <span style={{ color: '#64748B', fontSize: '0.75rem' }}>N/A</span>
                          )}
                        </td>
                      )}

                      {/* Pasajeros (Pax) */}
                      {/*<td style={{ padding: '14px 18px', textAlign: 'center', color: '#CBD5E1' }}>
                        {v.pax_total || 1}
                      </td>*/}

                      {/* Total Venta */}
                      <td style={{ padding: '14px 18px', textAlign: 'right', fontWeight: '700', color: '#E87217', fontSize: '0.925rem' }}>
                        {formatMontoMoneda(v.total_usd, v.moneda || 'USD')}
                      </td>

                      {/* Abono / Pendiente */}
                      <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                        <div style={{ fontSize: '0.8rem', color: '#4ADE80', fontWeight: '600' }}>
                          Abono: {formatMontoMoneda(v.total_pagado, v.moneda || 'USD')}
                        </div>
                        <div
                          style={{
                            fontSize: '0.75rem',
                            fontWeight: '600',
                            color: saldo > 0.01 ? '#F87171' : '#94A3B8',
                            marginTop: '2px',
                          }}
                        >
                          Pendiente: {formatMontoMoneda(saldo, v.moneda || 'USD')}
                        </div>
                      </td>

                      {/* Estado */}
                      <td style={{ padding: '14px 18px', textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', flexDirection: 'column', gap: '4px', alignItems: 'center' }}>
                          <span
                            style={{
                              padding: '3px 8px',
                              borderRadius: '9999px',
                              fontSize: '0.725rem',
                              fontWeight: '700',
                              background: isConfirmed ? 'rgba(34, 197, 94, 0.2)' : 'rgba(232, 114, 23, 0.2)',
                              color: isConfirmed ? '#4ADE80' : '#FB923C',
                              border: `1px solid ${isConfirmed ? 'rgba(34, 197, 94, 0.4)' : 'rgba(232, 114, 23, 0.4)'}`,
                            }}
                          >
                            {isConfirmed ? 'Venta' : v.estado}
                          </span>
                          {isConfirmed && (
                            <span
                              style={{
                                padding: '2px 6px',
                                borderRadius: '6px',
                                fontSize: '0.675rem',
                                fontWeight: '600',
                                background: isPaid ? 'rgba(59, 130, 246, 0.2)' : (v.total_pagado > 0 ? 'rgba(245, 158, 11, 0.2)' : 'rgba(148, 163, 184, 0.15)'),
                                color: isPaid ? '#60A5FA' : (v.total_pagado > 0 ? '#FBBF24' : '#94A3B8'),
                              }}
                            >
                              {v.estado_pago || 'Pendiente'}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Acciones */}
                      <td style={{ padding: '14px 30px 14px 18px', textAlign: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                          {/* Editar Cotización / Venta */}
                          <button
                            type="button"
                            onClick={() => handleSelectEditingVenta(v.id)}
                            style={{
                              display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                              background: 'rgba(255, 255, 255, 0.08)',
                              border: '1px solid rgba(255, 255, 255, 0.15)',
                              borderRadius: '8px',
                              padding: '6px 10px',
                              color: '#FFFFFF',
                              cursor: 'pointer',
                              fontSize: '0.8rem',
                              transition: 'all 0.2s',
                            }}
                            title="Editar cotización / venta"
                          >
                            <img src={imgedit} alt="Editar" />
                          </button>

                          {/* Acciones de Documentos Oficiales: Cotización/Venta vs Nota de Crédito */}
                          {!(v.estado || '').toLowerCase().includes('nota de cr') ? (
                            <>
                              {/* Ver / Imprimir Informe de Venta o Cotización */}
                              <button
                                type="button"
                                onClick={() => handleOpenInforme(v)}
                                disabled={loadingInforme}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                  background: 'rgba(0, 32, 109, 0.45)',
                                  border: '1px solid rgba(242, 101, 34, 0.45)',
                                  borderRadius: '8px',
                                  padding: '6px 10px',
                                  color: '#60A5FA',
                                  cursor: 'pointer',
                                  fontSize: '0.8rem',
                                  transition: 'all 0.2s',
                                }}
                                title="Ver / Imprimir informe oficial"
                              >
                                <img src={imprimirIcon} alt="Informe" style={{ width: '16px', height: '16px', filter: 'brightness(0) invert(1)' }} />
                              </button>

                              {/* Ver / Imprimir Vouchers de Servicio */}
                              <button
                                type="button"
                                onClick={() => handleOpenVoucher(v)}
                                disabled={loadingVoucher}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                  background: 'rgba(242, 101, 34, 0.2)',
                                  border: '1px solid rgba(242, 101, 34, 0.5)',
                                  borderRadius: '8px',
                                  padding: '6px 10px',
                                  color: '#FDBA74',
                                  cursor: 'pointer',
                                  fontSize: '0.8rem',
                                  transition: 'all 0.2s',
                                }}
                                title="Ver / Imprimir Vouchers de Servicio"
                              >
                                <img src={imprimirIcon} alt="Vouchers" style={{ width: '16px', height: '16px', filter: 'brightness(0) saturate(100%) invert(67%) sepia(85%) saturate(3025%) hue-rotate(345deg) brightness(101%) contrast(98%)' }} />
                              </button>
                            </>
                          ) : (
                            /* Ver / Imprimir Nota de Crédito Oficial */
                            <button
                              type="button"
                              onClick={() => handleOpenNotaCredito(v)}
                              disabled={loadingNotaCredito}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                background: '#00206D',
                                border: '1.5px solid #F26522',
                                borderRadius: '8px',
                                padding: '6px 10px',
                                color: '#FFFFFF',
                                cursor: 'pointer',
                                fontSize: '0.8rem',
                                boxShadow: '0 2px 8px rgba(242, 101, 34, 0.35)',
                                transition: 'all 0.2s',
                              }}
                              title="Ver / Imprimir Nota de Crédito Oficial"
                            >
                              <img src={imprimirIcon} alt="Nota de Crédito" style={{ width: '16px', height: '16px', filter: 'brightness(0) invert(1)' }} />
                            </button>
                          )}

                          {/* Registrar Pago (Solo si la ficha está en estado Venta/Confirmada) */}
                          {isConfirmed && (
                            <button
                              type="button"
                              onClick={() => setSelectedVentaPago(v)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                background: 'rgba(34, 197, 94, 0.15)',
                                border: '1px solid rgba(34, 197, 94, 0.35)',
                                borderRadius: '8px',
                                padding: '6px 10px',
                                color: '#4ADE80',
                                cursor: 'pointer',
                                fontSize: '0.8rem',
                                transition: 'all 0.2s',
                              }}
                              title="Registrar abono o liquidación"
                            >
                              <img src={imgpago} alt="Registrar Pago" style={{ color: 'white' }}/>
                            </button>
                          )}

                          {/* Confirmar Venta (si no está confirmada) */}
                          {!isConfirmed && (
                            <button
                              type="button"
                              onClick={() => setConfirmingVenta(v)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                background: 'rgba(232, 114, 23, 0.15)',
                                border: '1px solid rgba(232, 114, 23, 0.35)',
                                borderRadius: '8px',
                                padding: '4px 8px',
                                color: '#FB923C',
                                cursor: 'pointer',
                                fontSize: '1rem',
                                transition: 'all 0.2s',
                              }}
                              title="Confirmar venta formalmente"
                            >
                              <img src={imgconfirmar} alt="Confirmar" style={{ width:'20px', height: '20px' }}/>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {!loading && filteredVentas.length > 0 && (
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
              {Math.min(currentPage * PAGE_SIZE, filteredVentas.length)} de {filteredVentas.length}
            </span>
            <Pagination page={currentPage} lastPage={lastPage} setPage={setPage} />
          </div>
        )}
      </div>

      {/* Modal de Detalle de Venta */}
      {selectedVentaDetalle && (
        <DetalleVentaModal
          isOpen={true}
          venta={selectedVentaDetalle}
          onClose={() => setSelectedVentaDetalle(null)}
          onRegistrarPago={(v) => {
            setSelectedVentaDetalle(null);
            setSelectedVentaPago(v);
          }}
        />
      )}

      {/* Modal de Registro de Pago */}
      {selectedVentaPago && (
        <RegistrarPagoModal
          isOpen={true}
          venta={selectedVentaPago}
          onClose={() => setSelectedVentaPago(null)}
          onSuccess={fetchVentas}
        />
      )}

      {/* Modal de Confirmación de Venta */}
      {confirmingVenta && (
        <ConfirmationModal
          isOpen={true}
          type="success"
          title="Confirmar Venta"
          subtitle={`¿Desea confirmar la ficha ${confirmingVenta.numero_ficha || confirmingVenta.id}?`}
          content="Al confirmar esta cotización como venta, quedará habilitada para seguimiento operativo y facturación definitiva."
          confirmText="Sí, Confirmar Venta"
          isConfirming={isConfirmingSale}
          onConfirm={handleConfirmSale}
          onClose={() => setConfirmingVenta(null)}
        />
      )}

      {/* Modal de Informe Oficial de Venta o Cotización */}
      {selectedVentaInforme && (
        <InformeCotizacionRapidaModal
          isOpen={Boolean(selectedVentaInforme)}
          onClose={() => setSelectedVentaInforme(null)}
          cotizacion={selectedVentaInforme}
          tipoInforme={
            ['confirmada', 'venta', 'confirmado'].includes((selectedVentaInforme.estado || '').toLowerCase())
              ? 'venta'
              : 'cotizacion'
          }
          tasaReferencialVES={62.50}
        />
      )}

      {/* Modal de Vouchers de Servicio Oficiales */}
      {selectedVentaVoucher && (
        <VoucherServicioModal
          isOpen={Boolean(selectedVentaVoucher)}
          onClose={() => setSelectedVentaVoucher(null)}
          cotizacion={selectedVentaVoucher}
        />
      )}

      {/* Modal de Nota de Crédito Oficial (Plantilla-voucher-NC) */}
      {selectedVentaNotaCredito && (
        <NotaCreditoModal
          isOpen={Boolean(selectedVentaNotaCredito)}
          onClose={() => setSelectedVentaNotaCredito(null)}
          cotizacion={selectedVentaNotaCredito}
        />
      )}
    </div>
  );
}
