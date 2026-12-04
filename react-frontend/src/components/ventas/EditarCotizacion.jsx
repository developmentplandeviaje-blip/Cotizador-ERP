import React, { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import Badge from '../common/Badge';
import Modal from '../common/Modal';
import ConfirmationModal from '../common/ConfirmationModal';
import CustomSelect from '../common/CustomSelect';
import CustomDatePicker from '../common/CustomDatePicker';
import CustomNumberInput from '../common/CustomNumberInput';
import { EditarProductoModal, EliminarProductoModal, InformeCotizacionRapidaModal, VoucherServicioModal, NotaCreditoModal } from '../cotizacion/modals';
import { RegistrarPagoModal } from './modals';
import { showToast } from '../../utils/toast';
import { formatEmail, validateEmail, formatTelefono, formatCedula } from '../../utils/validation';
import { PRODUCT_COLOR_MAP, PRODUCT_TABS } from '../cotizacion/cotizacionConstants';
import { normalizeHotelAdolescentPassengers, formatMontoMoneda, getCurrencySymbol, findTarifaForDates, validateHotelTarifaAvailability, calculateHotelTotals, formatHotelPromoSummary } from '../../utils/quotePricing';
import imgSearch from '../../assets/lupa.svg';
import imgUsuario from '../../assets/Usuario.svg';
import imgCalendario from '../../assets/calendario-01.svg';
import imgAbono from '../../assets/Alcontado.svg';
import imgProductos from '../../assets/resumen-productos.svg';
import imgUsuarios from '../../assets/Usuarios-01.svg';
import imprimirIcon from '../../assets/Imprimir.svg';

const TIPO_DOC_OPTIONS = [
  { value: 'V', label: 'V-' },
  { value: 'E', label: 'E-' },
  { value: 'J', label: 'J-' },
  { value: 'P', label: 'P-' },
  { value: 'G', label: 'G-' },
  { value: 'NAC', label: 'NAC' },
];

const CATEGORIA_CONFIG = {
  adulto: {
    id: 'adulto',
    label: 'Adulto',
    sub: '18+ años',
    icon: '',
    color: '#60A5FA',
    bg: 'rgba(59, 130, 246, 0.15)',
    border: 'rgba(59, 130, 246, 0.4)',
    bgSolid: '#2563EB',
    defaultEdad: 25,
  },
  adolescente: {
    id: 'adolescente',
    label: 'Adolescente',
    sub: '12 - 17 años',
    icon: '',
    color: '#A78BFA',
    bg: 'rgba(139, 92, 246, 0.15)',
    border: 'rgba(139, 92, 246, 0.4)',
    bgSolid: '#7C3AED',
    defaultEdad: 15,
  },
  nino: {
    id: 'nino',
    label: 'Niño',
    sub: '2 - 11 años',
    icon: '',
    color: '#34D399',
    bg: 'rgba(16, 185, 129, 0.15)',
    border: 'rgba(16, 185, 129, 0.4)',
    bgSolid: '#059669',
    defaultEdad: 8,
  },
  infante: {
    id: 'infante',
    label: 'Infante',
    sub: '0 - 1 año',
    icon: '',
    color: '#FBBF24',
    bg: 'rgba(245, 158, 11, 0.15)',
    border: 'rgba(245, 158, 11, 0.4)',
    bgSolid: '#D97706',
    defaultEdad: 1,
  },
};

const getTipoPaxFromEdad = (edad) => {
  const e = Number(edad || 0);
  if (e < 2) return 'infante';
  if (e < 12) return 'nino';
  if (e < 18) return 'adolescente';
  return 'adulto';
};

const isPasajeroVacio = (p) =>
  !p?.nombres?.trim() && !p?.apellidos?.trim() && !String(p?.documento || '').trim();

const computePaxCounts = (pasajerosList) => {
  let adultos = 1; // Titular siempre cuenta como 1 adulto
  let adolescentes = 0;
  let ninos = 0;
  let infantes = 0;

  (pasajerosList || []).forEach((p) => {
    const cat = p.tipo_pax || getTipoPaxFromEdad(p.edad);
    if (cat === 'infante') infantes++;
    else if (cat === 'nino') ninos++;
    else if (cat === 'adolescente') adolescentes++;
    else adultos++;
  });

  return {
    total: adultos + adolescentes + ninos + infantes,
    adultos,
    adolescentes,
    ninos,
    infantes,
  };
};

const syncPasajerosWithPaxCounts = (prevPasajeros, { adultos = 1, adolescentes = 0, ninos = 0, infantes = 0 }) => {
  const neededAdultos = Math.max(0, (adultos || 1) - 1);
  const neededAdolescentes = Math.max(0, adolescentes || 0);
  const neededNinos = Math.max(0, ninos || 0);
  const neededInfantes = Math.max(0, infantes || 0);

  const pool = {
    adulto: (prevPasajeros || []).filter((p) => (p.tipo_pax || 'adulto') === 'adulto'),
    adolescente: (prevPasajeros || []).filter((p) => p.tipo_pax === 'adolescente'),
    nino: (prevPasajeros || []).filter((p) => p.tipo_pax === 'nino'),
    infante: (prevPasajeros || []).filter((p) => p.tipo_pax === 'infante'),
  };

  // Ordenar cada grupo para que los pasajeros con datos estén de primero (los vacíos se eliminan primero)
  Object.keys(pool).forEach((key) => {
    pool[key].sort((a, b) => {
      const aHasData = !isPasajeroVacio(a);
      const bHasData = !isPasajeroVacio(b);
      if (aHasData && !bHasData) return -1;
      if (!aHasData && bHasData) return 1;
      return 0;
    });
  });

  const next = [];

  const fillCategory = (category, count) => {
    const cfg = CATEGORIA_CONFIG[category] || CATEGORIA_CONFIG.adulto;
    for (let i = 0; i < count; i++) {
      if (pool[category] && pool[category].length > 0) {
        next.push(pool[category].shift());
      } else {
        next.push({
          uid: `new_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
          nombres: '',
          apellidos: '',
          tipo_documento: category === 'infante' ? 'NAC' : 'V',
          documento: '',
          edad: cfg.defaultEdad,
          tipo_pax: category,
          telefono: '',
          correo: '',
        });
      }
    }
  };

  fillCategory('adulto', neededAdultos);
  fillCategory('adolescente', neededAdolescentes);
  fillCategory('nino', neededNinos);
  fillCategory('infante', neededInfantes);

  // Si quedaron pasajeros con datos en los pools, intentar rescatar su información en slots vacíos
  const leftoverWithData = Object.values(pool).flat().filter((p) => !isPasajeroVacio(p));
  if (leftoverWithData.length > 0) {
    for (let i = 0; i < next.length && leftoverWithData.length > 0; i++) {
      if (isPasajeroVacio(next[i])) {
        const displaced = leftoverWithData.shift();
        next[i] = {
          ...next[i],
          nombres: displaced.nombres || '',
          apellidos: displaced.apellidos || '',
          documento: displaced.documento || '',
          tipo_documento:
            next[i].tipo_pax === 'infante'
              ? (displaced.tipo_documento === 'P' ? 'P' : 'NAC')
              : (displaced.tipo_documento === 'NAC' ? 'V' : displaced.tipo_documento),
        };
      }
    }
  }

  return next;
};

const createBlankItem = (tipo, context = {}) => {
  const uid = `item_${tipo}_${Date.now()}`;
  const today = new Date().toISOString().split('T')[0];
  const checkin = context.checkin || today;
  const checkout = context.checkout || new Date(Date.now() + 4 * 86400000).toISOString().split('T')[0];
  const checkinMs = Date.parse(`${checkin}T00:00:00Z`);
  const checkoutMs = Date.parse(`${checkout}T00:00:00Z`);
  const calcNoches = Number.isFinite(checkinMs) && Number.isFinite(checkoutMs)
    ? Math.max(1, Math.round((checkoutMs - checkinMs) / 86400000))
    : 1;
  const calcDias = calcNoches + 1;
  const adultos = Math.max(1, context.adultos || 1);
  const ninos = context.ninos || 0;
  const infantes = context.infantes || 0;
  const adolescente = context.adolescentes || 0;

  switch (tipo) {
    case 'hotel':
      return {
        uid,
        tipo: 'hotel',
        titulo: 'Nuevo Hotel',
        detalle: `${calcNoches} noches • ${calcDias} días • Hab: Estándar`,
        precio: 0,
        data: {
          id_hotel: '',
          id_habitacion: '',
          id_ubicacion: '',
          tipo: 'Habitacion',
          tipo_habitacion: 'Estándar',
          noches: calcNoches,
          adultos,
          adolescente,
          ninos,
          infantes,
          precio_noche_adulto: 0,
          precio_noche_adolescente: 0,
          precio_noche_nino: 0,
          costo_noche_adulto: 0,
          costo_noche_adolescente: 0,
          costo_noche_nino: 0,
          ninos_gratis: 0,
          noches_gratis: 0,
          promocion: 0,
          fecha_checkin: checkin,
          fecha_checkout: checkout,
        },
      };
    case 'vuelo':
      return {
        uid,
        tipo: 'vuelo',
        titulo: 'Nuevo Vuelo',
        detalle: 'Ruta aérea',
        precio: 0,
        data: {
          id_aerolinea: '',
          itinerario: '',
          fecha_vuelo: checkin,
          fecha_retorno: '',
          adultos: adultos + adolescente,
          ninos,
          infantes,
          precio_adulto: 0,
          precio_nino: 0,
          precio_infante: 0,
          costo_adulto: 0,
          costo_nino: 0,
          costo_infante: 0,
        },
      };
    case 'traslado':
      return {
        uid,
        tipo: 'traslado',
        titulo: 'Nuevo Traslado',
        detalle: `Fecha: ${checkin}`,
        precio: 0,
        data: {
          id_traslado: '',
          fecha_traslado: checkin,
          fecha_retorno: '',
          precio: 0,
          costo: 0,
          tipo_asignacion: 'todos',
          observacion: '',
        },
      };
    case 'excursion':
      return {
        uid,
        tipo: 'excursion',
        titulo: 'Nueva Excursión',
        detalle: `Fecha: ${checkin}`,
        precio: 0,
        data: {
          id_excursion: '',
          fecha: checkin,
          adultos: adultos + adolescente,
          ninos,
          infantes,
          precio_adulto: 0,
          precio_nino: 0,
          costo_adulto: 0,
          costo_nino: 0,
        },
      };
    case 'paquete':
      return {
        uid,
        tipo: 'paquete',
        titulo: 'Nuevo Paquete',
        detalle: `Fecha: ${checkin}`,
        precio: 0,
        data: {
          id_paquete: '',
          fecha: checkin,
          adultos: adultos + adolescente,
          ninos,
          infantes,
          precio_adulto: 0,
          precio_nino: 0,
          costo_adulto: 0,
          costo_nino: 0,
        },
      };
    case 'vehiculo':
      return {
        uid,
        tipo: 'vehiculo',
        titulo: 'Nuevo Vehículo',
        detalle: '1 día de alquiler',
        precio: 0,
        data: {
          id_vehiculo: '',
          desde: checkin,
          hasta: checkout,
          dias: 1,
          precio_unitario: 0,
          costo: 0,
          deposito_garantia: 0,
        },
      };
    case 'ferry':
      return {
        uid,
        tipo: 'ferry',
        titulo: 'Nuevo Ferry',
        detalle: `Salida: ${checkin} • Retorno: Por definir`,
        precio: 0,
        data: {
          ruta: '',
          clase: 'Turista',
          itinerario: '',
          fecha_salida: checkin,
          fecha_retorno: '',
          adultos: adultos + adolescente,
          ninos,
          infantes,
          vehiculos: 0,
          precio_adulto: 0,
          precio_nino: 0,
          precio_infante: 0,
          precio_vehiculo: 0,
        },
      };
    case 'otro':
    default:
      return {
        uid,
        tipo: 'otro',
        titulo: 'Nuevo Servicio',
        detalle: `Fecha: ${checkin}`,
        precio: 0,
        data: {
          descripcion: '',
          fecha: checkin,
          adultos: adultos + adolescente,
          ninos,
          infantes,
          precio: 0,
          costo: 0,
        },
      };
  }
};

export default function EditarCotizacion({
  ventaId,
  user,
  onVolver,
  tipoScope = 'agencia',
  sectionLabel = 'Ventas',
  backLabel = '← Volver',
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [venta, setVenta] = useState(null);
  const [totales, setTotales] = useState(null);

  // Catálogos para modales de edición/adición
  const [catalogos, setCatalogos] = useState({
    ubicaciones: [],
    hoteles: [],
    aerolineas: [],
    excursiones: [],
    paquetes: [],
    traslados: [],
    vehiculos: [],
    is_freelancer: false,
  });

  // Form states
  const [observacion, setObservacion] = useState('');
  const [checkin, setCheckin] = useState('');
  const [checkout, setCheckout] = useState('');
  const [datesModified, setDatesModified] = useState(false);
  const todayStr = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }, []);
  const isCheckoutBeforeCheckin = Boolean(checkin && checkout && checkout < checkin);
  const nochesEstadia = useMemo(() => {
    if (!checkin || !checkout) return 0;
    const cIn = Date.parse(`${checkin}T00:00:00Z`);
    const cOut = Date.parse(`${checkout}T00:00:00Z`);
    if (!Number.isFinite(cIn) || !Number.isFinite(cOut)) return 0;
    return Math.max(0, Math.round((cOut - cIn) / 86400000));
  }, [checkin, checkout]);
  const diasEstadia = checkin && checkout && !isCheckoutBeforeCheckin ? nochesEstadia + 1 : 0;
  const [descuentoAdicional, setDescuentoAdicional] = useState('0');
  const [tipoDescuento, setTipoDescuento] = useState('Porcentaje');

  // Cliente Principal
  const [cliente, setCliente] = useState({
    nombres: '',
    apellidos: '',
    tipo_documento: 'V',
    documento: '',
    edad: 30,
    telefono: '',
    correo: '',
  });

  // Pasajeros Acompañantes
  const [pasajeros, setPasajeros] = useState([]);

  // Items / Productos
  const [items, setItems] = useState([]);

  // Búsqueda y limpieza de cliente y acompañantes
  const [searchingClient, setSearchingClient] = useState(false);
  const [clientStatusMsg, setClientStatusMsg] = useState(null);

  // Modales de confirmación para pasajeros (Limpiar y Quitar)
  const [showConfirmLimpiarTitular, setShowConfirmLimpiarTitular] = useState(false);
  const [showConfirmLimpiarAcompanantes, setShowConfirmLimpiarAcompanantes] = useState(false);
  const [paxToRemove, setPaxToRemove] = useState(null);
  const [rememberRemovePaxChoice, setRememberRemovePaxChoice] = useState(false);
  const [dontAskRemovePaxChecked, setDontAskRemovePaxChecked] = useState(false);

  // Modales
  const [isRegistrarPagoOpen, setIsRegistrarPagoOpen] = useState(false);
  const [pagoToEdit, setPagoToEdit] = useState(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showAddProductTypeModal, setShowAddProductTypeModal] = useState(false);
  const [itemToEdit, setItemToEdit] = useState(null);
  const [isAddingProduct, setIsAddingProduct] = useState(false);
  const [itemToDelete, setItemToDelete] = useState(null);
  const [pagoToDelete, setPagoToDelete] = useState(null);
  const [isDeletingPago, setIsDeletingPago] = useState(false);
  const [showInformeModal, setShowInformeModal] = useState(false);
  const [showVoucherModal, setShowVoucherModal] = useState(false);
  const [selectedVoucherService, setSelectedVoucherService] = useState(null);
  const [showNotaCreditoModal, setShowNotaCreditoModal] = useState(false);
  const [showDocNotaCreditoModal, setShowDocNotaCreditoModal] = useState(false);
  const [isConvertingNotaCredito, setIsConvertingNotaCredito] = useState(false);

  // Desbloqueo temporal de edición de productos por administrador (24 horas)
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [isLockHovered, setIsLockHovered] = useState(false);
  const [adminCode, setAdminCode] = useState('');
  const [showAdminCode, setShowAdminCode] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState('');
  const [desbloqueoInfo, setDesbloqueoInfo] = useState({
    is_desbloqueado: false,
    desbloqueado_hasta: null,
    tiempo_restante_segundos: 0,
  });
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  // Código Diario de Administrador
  const canUseDailyAdminCode = ['administrador', 'admin', 'administracion', 'administración', 'sub gerente', 'gerente'].includes((user?.level || '').trim().toLowerCase());
  const [dailyAdminCode, setDailyAdminCode] = useState(null);

  useEffect(() => {
    if (!canUseDailyAdminCode) return;
    axios.get('/v1/ventas/autorizacion/codigo-diario')
      .then((res) => {
        if (res.data?.codigo) setDailyAdminCode(res.data.codigo);
      })
      .catch((err) => console.warn('Error al cargar código diario en edición:', err));
  }, [canUseDailyAdminCode]);

  // Carga inicial de catálogos
  useEffect(() => {
    axios.get('/v1/cotizaciones/catalogos')
      .then((res) => {
        if (res.data) setCatalogos(res.data);
      })
      .catch((err) => console.error('Error al cargar catálogos en edición:', err));
  }, []);

  // Carga inicial de datos de la venta
  const fetchVentaDetalle = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get(`/v1/ventas/${ventaId}`);
      const data = res.data || {};
      const v = data.venta || {};
      setVenta(v);
      setTotales(data.totales || null);

      setObservacion(v.observacion || '');
      const rawCheckin = v.checkin || v.hoteles?.[0]?.fecha_checkin || '';
      const rawCheckout = v.checkout || v.hoteles?.[0]?.fecha_checkout || '';
      setCheckin(rawCheckin ? String(rawCheckin).split('T')[0].split(' ')[0] : '');
      setCheckout(rawCheckout ? String(rawCheckout).split('T')[0].split(' ')[0] : '');
      setDatesModified(false);

      if (v.descuento_porcentaje && Number(v.descuento_porcentaje) > 0) {
        setTipoDescuento('Porcentaje');
        setDescuentoAdicional(String(v.descuento_porcentaje));
      } else if (v.descuento_monto && Number(v.descuento_monto) > 0) {
        setTipoDescuento('Monto');
        setDescuentoAdicional(String(v.descuento_monto));
      } else {
        setTipoDescuento('Porcentaje');
        setDescuentoAdicional('0');
      }

      // Cliente principal
      const cp =
        v.cliente_principal ||
        v.clientePrincipal ||
        (Array.isArray(v.personas) ? v.personas.find((p) => p.principal === 1 || p.principal === true) : null);
      if (cp) {
        setCliente({
          id: cp.id,
          nombres: cp.nombres || '',
          apellidos: cp.apellidos || '',
          tipo_documento: cp.tipo_documento || 'V',
          documento: cp.documento || '',
          edad: cp.edad || 30,
          telefono: cp.telefono || '',
          correo: cp.correo || '',
        });
      }

      // Pasajeros acompañantes
      const acomps = Array.isArray(v.personas)
        ? v.personas.filter((p) => p.principal !== 1 && p.principal !== true)
        : [];
      setPasajeros(
        acomps.map((p, idx) => ({
          uid: p.id ? `pax_db_${p.id}` : `pax_${idx}_${Date.now()}`,
          id: p.id,
          nombres: p.nombres || '',
          apellidos: p.apellidos || '',
          tipo_documento: p.tipo_documento || 'V',
          documento: p.documento || '',
          edad: p.edad || 0,
          tipo_pax: p.tipo_pax || getTipoPaxFromEdad(p.edad),
          telefono: p.telefono || '',
          correo: p.correo || '',
        }))
      );

      // Ítems de productos
      const itemsList = data.totales?.items || [];
      setItems(itemsList);

      // Datos de desbloqueo temporal
      const dHasta = v.desbloqueado_hasta || data.desbloqueo?.desbloqueado_hasta;
      const isDesbloq = Boolean(dHasta && new Date(dHasta).getTime() > Date.now());
      const secs = isDesbloq ? Math.max(0, Math.floor((new Date(dHasta).getTime() - Date.now()) / 1000)) : 0;
      setDesbloqueoInfo({
        is_desbloqueado: isDesbloq,
        desbloqueado_hasta: dHasta,
        tiempo_restante_segundos: secs,
      });
    } catch (err) {
      console.error('Error al cargar detalle de venta para edición:', err);
      showToast('Error al cargar la información del registro.', 'error');
    } finally {
      setLoading(false);
    }
  }, [ventaId]);

  useEffect(() => {
    fetchVentaDetalle();
    // Al abrir o cambiar de cotización/ficha, el estado de recordar elección siempre inicia en false
    setRememberRemovePaxChoice(false);
  }, [fetchVentaDetalle]);

  // Temporizador de cuenta regresiva en vivo para el desbloqueo temporal de 24 horas
  useEffect(() => {
    if (!desbloqueoInfo.is_desbloqueado || !desbloqueoInfo.desbloqueado_hasta) {
      setRemainingSeconds(0);
      return;
    }

    const targetTime = new Date(desbloqueoInfo.desbloqueado_hasta).getTime();
    const updateRemaining = () => {
      const now = Date.now();
      const diff = Math.max(0, Math.floor((targetTime - now) / 1000));
      setRemainingSeconds(diff);
      if (diff <= 0) {
        setDesbloqueoInfo((prev) => ({ ...prev, is_desbloqueado: false }));
        showToast('El periodo de desbloqueo temporal de 24 horas ha expirado.', 'warning');
      }
    };

    updateRemaining();
    const interval = setInterval(updateRemaining, 1000);
    return () => clearInterval(interval);
  }, [desbloqueoInfo.is_desbloqueado, desbloqueoInfo.desbloqueado_hasta]);

  const formatTimeRemaining = (totalSecs) => {
    if (totalSecs <= 0) return '00:00:00';
    const hours = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    return `${hours}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  };

  const isNotaCredito = useMemo(() => {
    if (!venta) return false;
    const est = (venta.estado || '').toLowerCase();
    return est.includes('nota de cr');
  }, [venta]);

  const isConfirmed = useMemo(() => {
    if (!venta) return false;
    const est = (venta.estado || '').toLowerCase();
    return est === 'confirmada' || est === 'venta' || est === 'confirmado' || isNotaCredito;
  }, [venta, isNotaCredito]);

  const isServicesLocked = useMemo(() => {
    return isConfirmed && !desbloqueoInfo.is_desbloqueado;
  }, [isConfirmed, desbloqueoInfo.is_desbloqueado]);

  // Usuario creador de la ficha y su nivel
  const creadorInfo = useMemo(() => {
    const u = venta?.user || venta?.vendedor || (typeof venta?.asesor === 'object' ? venta.asesor : null);
    const nombre = u
      ? (`${u.first_name || ''} ${u.last_name || ''}`.trim() || u.name || u.email || '')
      : (typeof venta?.asesor === 'string' ? venta.asesor.trim() : '');
    const nivel = u?.level || (u?.id_freelancer ? 'Freelancer' : u?.id_aliado ? 'Aliado' : '');
    const nivelLower = String(nivel).trim().toLowerCase();
    let badgeStyle = {
      background: 'rgba(37, 99, 235, 0.22)',
      color: '#93C5FD',
      border: '1px solid rgba(37, 99, 235, 0.45)',
    };
    if (nivelLower === 'administrador' || nivelLower === 'admin') {
      badgeStyle = {
        background: 'rgba(232, 114, 23, 0.22)',
        color: '#FDBA74',
        border: '1px solid rgba(232, 114, 23, 0.45)',
      };
    } else if (nivelLower === 'freelancer') {
      badgeStyle = {
        background: 'rgba(6, 182, 212, 0.2)',
        color: '#67E8F9',
        border: '1px solid rgba(6, 182, 212, 0.4)',
      };
    } else if (nivelLower === 'aliado' || Boolean(u?.id_aliado)) {
      badgeStyle = {
        background: 'rgba(139, 92, 246, 0.22)',
        color: '#C4B5FD',
        border: '1px solid rgba(139, 92, 246, 0.45)',
      };
    }
    return { nombre, nivel, badgeStyle };
  }, [venta]);

  // Conteos de pasajeros por categoría
  const paxCounts = useMemo(() => computePaxCounts(pasajeros), [pasajeros]);

  // Lista de pasajeros para selectores de traslados/servicios
  const allPassengers = useMemo(() => {
    const list = [];
    if (cliente.nombres || cliente.documento) {
      list.push({
        id: 0,
        nombres: cliente.nombres,
        apellidos: cliente.apellidos,
        tipo_pax: 'adulto',
        nombre_completo: `${cliente.nombres} ${cliente.apellidos}`.trim() || 'Titular',
      });
    }
    pasajeros.forEach((p, idx) => {
      list.push({
        id: p.id || idx + 1,
        nombres: p.nombres,
        apellidos: p.apellidos,
        tipo_pax: p.tipo_pax || getTipoPaxFromEdad(p.edad),
        nombre_completo: `${p.nombres} ${p.apellidos}`.trim() || `Acompañante #${idx + 2}`,
      });
    });
    return list;
  }, [cliente, pasajeros]);

  // Grupos de acompañantes (15 por grupo) con filtro de búsqueda
  const PAX_PER_GROUP = 15;
  const [activePaxGroup, setActivePaxGroup] = useState(0);
  const [paxSearchTerm, setPaxSearchTerm] = useState('');
  const [paxCollapsed, setPaxCollapsed] = useState(false);

  useEffect(() => {
    const maxGroupIdx = Math.max(0, Math.ceil(pasajeros.length / PAX_PER_GROUP) - 1);
    if (activePaxGroup > maxGroupIdx) setActivePaxGroup(maxGroupIdx);
  }, [pasajeros.length, activePaxGroup]);

  const paxGroupsData = useMemo(() => {
    const total = Math.max(1, Math.ceil(pasajeros.length / PAX_PER_GROUP));
    const q = paxSearchTerm.trim().toLowerCase();
    const cleanQ = q.replace(/[^a-z0-9]/g, '');
    const groups = [];

    for (let g = 0; g < total; g++) {
      const start = g * PAX_PER_GROUP;
      const end = Math.min(start + PAX_PER_GROUP, pasajeros.length);
      const slice = pasajeros.slice(start, end).map((p, offset) => ({ ...p, originalIndex: start + offset }));

      const isGroupExplicitMatch = Boolean(
        q && (`grupo ${g + 1}`.includes(q) || `g${g + 1}` === cleanQ || `grupo${g + 1}` === cleanQ || q === String(g + 1))
      );

      const matchingPassengers = slice.filter((p) => {
        if (!q || isGroupExplicitMatch) return true;
        const cat = p.tipo_pax || getTipoPaxFromEdad(p.edad);
        const catLabel = (CATEGORIA_CONFIG[cat]?.label || '').toLowerCase();
        const fullName = `${p.nombres || ''} ${p.apellidos || ''}`.toLowerCase();
        const doc = String(p.documento || '').toLowerCase();
        const docClean = doc.replace(/[^a-z0-9]/g, '');
        const num = String(p.originalIndex + 2);
        return (
          fullName.includes(q) ||
          doc.includes(q) ||
          (cleanQ && docClean.includes(cleanQ)) ||
          catLabel.includes(q) ||
          q === num ||
          q === `#${num}`
        );
      });

      groups.push({
        groupIndex: g,
        groupNumber: g + 1,
        startPax: start + 2,
        endPax: end + 1,
        allPassengers: slice,
        matchingPassengers,
      });
    }
    return groups;
  }, [pasajeros, paxSearchTerm]);

  const registeredHotels = useMemo(() => {
    return items.filter((it) => it.tipo === 'hotel');
  }, [items]);

  // Determinar si el hotel registrado en la venta/cotización incluye tarifa para adolescente (YNG)
  const isAdolescentAllowed = useMemo(() => {
    const hotelItems = items.filter((it) => it.tipo === 'hotel');
    if (hotelItems.length === 0) return true; // Si no hay hoteles en la cotización/venta, permitir por defecto

    // Si hay hoteles, verificar si alguno incluye tarifa de adolescente activa
    return hotelItems.some((it) => {
      const hotelObj = (catalogos.hoteles || []).find((h) => String(h.id) === String(it.data?.id_hotel));
      const ageRange = String(hotelObj?.edad_adolescentes || '').trim();
      const hasAgeRange = /\d/.test(ageRange) && !ageRange.includes('0 - 0');
      const hasPrice = Number(it.data?.precio_noche_adolescente || 0) > 0;
      const hasCost = Number(it.data?.costo_noche_adolescente || 0) > 0;
      return hasAgeRange && (hasPrice || hasCost);
    });
  }, [items, catalogos.hoteles]);

  // Si no se permite adolescente, reasignar automáticamente los acompañantes tipo adolescente a adulto
  useEffect(() => {
    if (!isAdolescentAllowed && pasajeros.some((p) => p.tipo_pax === 'adolescente')) {
      setPasajeros((prev) =>
        prev.map((p) => {
          if (p.tipo_pax === 'adolescente') {
            return {
              ...p,
              tipo_pax: 'adulto',
              tipo_documento: p.tipo_documento === 'NAC' ? 'V' : p.tipo_documento,
            };
          }
          return p;
        })
      );
    }
  }, [isAdolescentAllowed, pasajeros]);

  const executeLimpiarTitular = () => {
    setCliente((prev) => ({
      ...prev,
      documento: '',
      nombres: '',
      apellidos: '',
      telefono: '',
      correo: '',
    }));
    setClientStatusMsg(null);
    showToast('Información del pasajero titular limpiada.', 'info');
  };

  const handleLimpiarTitular = () => {
    if (!hasClienteInfo) return;
    setShowConfirmLimpiarTitular(true);
  };

  const hasClienteInfo = Boolean(
    cliente.documento?.trim() ||
    cliente.nombres?.trim() ||
    cliente.apellidos?.trim() ||
    cliente.telefono?.trim() ||
    cliente.correo?.trim()
  );

  const handleBuscarCliente = async () => {
    const doc = cliente.documento?.trim();
    if (!doc) {
      setClientStatusMsg({ type: 'warning', text: 'Ingrese un número de documento para buscar.' });
      return;
    }
    setSearchingClient(true);
    setClientStatusMsg(null);
    try {
      const res = await axios.get(`/v1/cotizaciones/cliente/${encodeURIComponent(doc)}`);
      if (res.data?.encontrado && res.data?.cliente) {
        const c = res.data.cliente;
        setCliente((prev) => ({
          ...prev,
          tipo_documento: c.tipo_documento || prev.tipo_documento || 'V',
          documento: c.documento || doc,
          nombres: c.nombres || '',
          apellidos: c.apellidos || '',
          edad: c.edad || prev.edad || 30,
          telefono: c.telefono || '',
          correo: c.correo || '',
        }));
        setClientStatusMsg({ type: 'success', text: `¡Cliente encontrado: ${c.nombres} ${c.apellidos}!` });
      } else {
        setClientStatusMsg({ type: 'info', text: 'Cliente no registrado. Puede ingresar los datos para registrarlo.' });
      }
    } catch (err) {
      setClientStatusMsg({ type: 'info', text: 'Cliente no registrado. Puede ingresar los datos para registrarlo.' });
    } finally {
      setSearchingClient(false);
    }
  };

  const hasAcompananteData = useMemo(() => {
    return pasajeros.some(
      (p) =>
        p.nombres?.trim() ||
        p.apellidos?.trim() ||
        p.documento?.trim() ||
        p.telefono?.trim()
    );
  }, [pasajeros]);

  const executeLimpiarAcompanantes = () => {
    setPasajeros((prev) =>
      prev.map((p) => ({
        ...p,
        documento: '',
        nombres: '',
        apellidos: '',
        telefono: '',
        correo: '',
      }))
    );
    showToast('Campos de acompañantes limpiados.', 'info');
  };

  const handleLimpiarAcompanantes = () => {
    if (!hasAcompananteData) return;
    setShowConfirmLimpiarAcompanantes(true);
  };

  // Recalcular producto cuando cambian los pasajeros o la cantidad de pax
  const recalculateItemWithPax = useCallback(
    (item, newPax, forceUnlock = false) => {
      if (!item || !item.data) return item;

      // Si los servicios están asegurados/bloqueados en Venta Confirmada y no se fuerza el desbloqueo, no se alteran
      if (isServicesLocked && !forceUnlock) {
        return item;
      }

      const tipo = item.tipo;
      const ad = Number(newPax.adultos || 1);
      const adol = Number(newPax.adolescentes || 0);
      const ni = Number(newPax.ninos || 0);
      const inf = Number(newPax.infantes || 0);

      if (tipo === 'hotel') {
        const noches = Number(item.data.noches || 1);
        const dias = noches > 0 ? noches + 1 : 1;
        const itemData = {
          ...item.data,
          adultos: ad,
          adolescente: adol,
          ninos: ni,
          infantes: inf,
        };
        const hotel = (catalogos.hoteles || []).find((h) => String(h.id) === String(itemData.id_hotel));
        const normalizedData = normalizeHotelAdolescentPassengers(itemData, hotel, catalogos.is_freelancer);

        const effAdultos = Number(normalizedData.adultos || 0);
        const effAdolescentes = Number(normalizedData.adolescente || 0);
        const effNinos = Number(normalizedData.ninos || 0);

        // Buscar tarifas en el catálogo de hoteles por si faltan en el ítem (ej. cuando se agregan niños o adol que no existían)
        const hab = (hotel?.habitaciones || []).find(h => String(h.id) === String(itemData.id_habitacion));
        const itemCheckin = itemData.fecha_checkin || checkin;
        const itemCheckout = itemData.fecha_checkout || checkout;
        const tarifa = findTarifaForDates(hab?.tarifas, itemCheckin, itemCheckout);

        let precioUnitAdulto = Number(normalizedData.precio_noche_adulto || 0);
        let precioUnitAdol = Number(normalizedData.precio_noche_adolescente || 0);
        let precioUnitNino = Number(normalizedData.precio_noche_nino || 0);

        let costoUnitAdulto = Number(normalizedData.costo_noche_adulto || 0);
        let costoUnitAdol = Number(normalizedData.costo_noche_adolescente || 0);
        let costoUnitNino = Number(normalizedData.costo_noche_nino || 0);

        if (tarifa) {
          if (!precioUnitAdulto || precioUnitAdulto <= 0) precioUnitAdulto = Number(tarifa.precio_noche_adulto || 0);
          if (!precioUnitAdol || precioUnitAdol <= 0) precioUnitAdol = Number(tarifa.precio_noche_adolescente || 0);
          if (!precioUnitNino || precioUnitNino <= 0) precioUnitNino = Number(tarifa.precio_noche_nino || 0);

          if (!costoUnitAdulto || costoUnitAdulto <= 0) costoUnitAdulto = Number(tarifa.costo_noche_adulto || 0);
          if (!costoUnitAdol || costoUnitAdol <= 0) costoUnitAdol = Number(tarifa.costo_noche_adolescente || 0);
          if (!costoUnitNino || costoUnitNino <= 0) costoUnitNino = Number(tarifa.costo_noche_nino || 0);
        }

        // Si aún así precioUnitAdulto es 0 pero item tenía un precio base y noches
        if (precioUnitAdulto <= 0 && Number(item.precio || 0) > 0 && noches > 0) {
          const prevAdults = Math.max(1, Number(item.data.adultos || 1));
          precioUnitAdulto = Number(item.precio) / (noches * prevAdults);
        }
        if (costoUnitAdulto <= 0 && Number(item.costo || 0) > 0 && noches > 0) {
          const prevAdults = Math.max(1, Number(item.data.adultos || 1));
          costoUnitAdulto = Number(item.costo) / (noches * prevAdults);
        }

        const ninosGratis = Number(normalizedData.ninos_gratis || 0) > 0
          ? Number(normalizedData.ninos_gratis)
          : Number(tarifa?.ninos_gratis || 0);
        const nochesGratis = Number(normalizedData.noches_gratis || 0) > 0
          ? Number(normalizedData.noches_gratis)
          : Number(tarifa?.noches_gratis || 0);
        const promocionFlag = (normalizedData.promocion || tarifa?.promocion) ? 1 : 0;

        const hotelTotals = calculateHotelTotals({
          adultos: effAdultos,
          adolescente: effAdolescentes,
          ninos: effNinos,
          noches,
          precio_noche_adulto: precioUnitAdulto,
          precio_noche_adolescente: precioUnitAdol,
          precio_noche_nino: precioUnitNino,
          costo_noche_adulto: costoUnitAdulto,
          costo_noche_adolescente: costoUnitAdol,
          costo_noche_nino: costoUnitNino,
          ninos_gratis: ninosGratis,
          noches_gratis: nochesGratis,
        }, noches);
        const promoTxt = formatHotelPromoSummary(hotelTotals);

        return {
          ...item,
          precio: hotelTotals.precio,
          costo: hotelTotals.costo,
          detalle: `${noches} noches • ${dias} días • ${effAdultos} adultos${effAdolescentes ? `, ${effAdolescentes} adol` : ''}, ${effNinos} niños${promoTxt ? ` • Promo: ${promoTxt}` : ''}`,
          data: {
            ...normalizedData,
            adultos: effAdultos,
            adolescente: effAdolescentes,
            ninos: effNinos,
            infantes: inf,
            precio_noche_adulto: precioUnitAdulto,
            precio_noche_adolescente: precioUnitAdol,
            precio_noche_nino: precioUnitNino,
            costo_noche_adulto: costoUnitAdulto,
            costo_noche_adolescente: costoUnitAdol,
            costo_noche_nino: costoUnitNino,
            ninos_gratis: ninosGratis,
            noches_gratis: nochesGratis,
            promocion: promocionFlag,
          },
        };
      }

      if (tipo === 'vuelo') {
        const totalAdults = ad + adol;
        let precioAd = Number(item.data.precio_adulto || 0);
        let precioNi = Number(item.data.precio_nino || 0);
        let precioInf = Number(item.data.precio_infante || 0);

        let costoAd = Number(item.data.costo_adulto || 0);
        let costoNi = Number(item.data.costo_nino || 0);
        let costoInf = Number(item.data.costo_infante || 0);

        if (precioAd <= 0 && Number(item.precio || 0) > 0) {
          const prevAdults = Math.max(1, Number(item.data.adultos || 1));
          precioAd = Number(item.precio) / prevAdults;
        }
        if (costoAd <= 0 && Number(item.costo || 0) > 0) {
          const prevAdults = Math.max(1, Number(item.data.adultos || 1));
          costoAd = Number(item.costo) / prevAdults;
        }

        const precio =
          totalAdults * precioAd +
          ni * precioNi +
          inf * precioInf;

        const costo =
          totalAdults * costoAd +
          ni * costoNi +
          inf * costoInf;

        return {
          ...item,
          precio: Math.max(0, precio),
          costo: Math.max(0, costo),
          detalle: `Salida: ${item.data.fecha_vuelo || 'Por definir'} • Retorno: ${item.data.fecha_retorno || 'Por definir'} • ${totalAdults} ad${ni > 0 ? `, ${ni} niños` : ''}${inf > 0 ? `, ${inf} inf` : ''}`,
          data: {
            ...item.data,
            adultos: totalAdults,
            ninos: ni,
            infantes: inf,
            precio_adulto: precioAd,
            precio_nino: precioNi,
            precio_infante: precioInf,
            costo_adulto: costoAd,
            costo_nino: costoNi,
            costo_infante: costoInf,
          },
        };
      }

      if (tipo === 'ferry') {
        const veh = Number(item.data.vehiculos || 0);
        let precioAd = Number(item.data.precio_adulto || 0);
        let precioNi = Number(item.data.precio_nino || 0);
        let precioInf = Number(item.data.precio_infante || 0);
        let precioVeh = Number(item.data.precio_vehiculo || 0);

        let costoAd = Number(item.data.costo_adulto || 0);
        let costoNi = Number(item.data.costo_nino || 0);
        let costoInf = Number(item.data.costo_infante || 0);
        let costoVeh = Number(item.data.costo_vehiculo || 0);

        if (precioAd <= 0 && Number(item.precio || 0) > 0) {
          const prevAdults = Math.max(1, Number(item.data.adultos || 1));
          precioAd = Number(item.precio) / prevAdults;
        }
        if (costoAd <= 0 && Number(item.costo || 0) > 0) {
          const prevAdults = Math.max(1, Number(item.data.adultos || 1));
          costoAd = Number(item.costo) / prevAdults;
        }

        const precio =
          ad * precioAd +
          ni * precioNi +
          inf * precioInf +
          veh * precioVeh;

        const costo =
          ad * costoAd +
          ni * costoNi +
          inf * costoInf +
          veh * costoVeh;

        return {
          ...item,
          precio: Math.max(0, precio),
          costo: Math.max(0, costo),
          detalle: `Salida: ${item.data.fecha_salida || 'Por definir'} • Retorno: ${item.data.fecha_retorno || 'Por definir'} • ${ad} ad${ni > 0 ? `, ${ni} niños` : ''}${inf > 0 ? `, ${inf} inf` : ''}, ${veh} veh`,
          data: {
            ...item.data,
            adultos: ad,
            ninos: ni,
            infantes: inf,
            precio_adulto: precioAd,
            precio_nino: precioNi,
            precio_infante: precioInf,
            precio_vehiculo: precioVeh,
            costo_adulto: costoAd,
            costo_nino: costoNi,
            costo_infante: costoInf,
            costo_vehiculo: costoVeh,
          },
        };
      }

      if (tipo === 'excursion' || tipo === 'paquete') {
        const totalAdults = ad + adol;
        let precioAd = Number(item.data.precio_adulto || 0);
        let precioNi = Number(item.data.precio_nino || 0);
        let costoAd = Number(item.data.costo_adulto || 0);
        let costoNi = Number(item.data.costo_nino || 0);

        if (tipo === 'excursion') {
          const exc = (catalogos.excursiones || []).find((e) => String(e.id) === String(item.data.id_excursion));
          if (exc) {
            if (!precioAd || precioAd <= 0) precioAd = Number(exc.precio_adulto || 0);
            if (!precioNi || precioNi <= 0) precioNi = Number(exc.precio_nino || 0);
            if (!costoAd || costoAd <= 0) costoAd = Number(exc.costo_adulto || 0);
            if (!costoNi || costoNi <= 0) costoNi = Number(exc.costo_nino || 0);
          }
        } else if (tipo === 'paquete') {
          const paq = (catalogos.paquetes || []).find((p) => String(p.id) === String(item.data.id_paquete));
          if (paq) {
            if (!precioAd || precioAd <= 0) precioAd = Number(paq.precio_adulto || 0);
            if (!precioNi || precioNi <= 0) precioNi = Number(paq.precio_nino || 0);
            if (!costoAd || costoAd <= 0) costoAd = Number(paq.costo_adulto || 0);
            if (!costoNi || costoNi <= 0) costoNi = Number(paq.costo_nino || 0);
          }
        }

        if (precioAd <= 0 && Number(item.precio || 0) > 0) {
          const prevAdults = Math.max(1, Number(item.data.adultos || 1));
          precioAd = Number(item.precio) / prevAdults;
        }
        if (costoAd <= 0 && Number(item.costo || 0) > 0) {
          const prevAdults = Math.max(1, Number(item.data.adultos || 1));
          costoAd = Number(item.costo) / prevAdults;
        }

        const precio = totalAdults * precioAd + ni * precioNi;
        const costo = totalAdults * costoAd + ni * costoNi;

        return {
          ...item,
          precio: Math.max(0, precio),
          costo: Math.max(0, costo),
          detalle: `Fecha: ${item.data.fecha || 'Por definir'} • ${totalAdults} ad${ni > 0 ? `, ${ni} niños` : ''}`,
          data: {
            ...item.data,
            adultos: totalAdults,
            ninos: ni,
            precio_adulto: precioAd,
            precio_nino: precioNi,
            costo_adulto: costoAd,
            costo_nino: costoNi,
          },
        };
      }

      if (tipo === 'traslado') {
        const totalPax = ad + adol + ni + inf;
        // Regla: Para traslados, el costo y precio NO se incrementa al aumentar la cantidad de pasajeros (tarifa fija por servicio / vehículo)
        const basePrecio = Number(
          item.precio ??
          item.data?.precio_historico ??
          item.data?.precio ??
          0
        );
        const baseCosto = Number(
          item.costo ??
          item.data?.costo_historico ??
          item.data?.costo ??
          0
        );

        let newDetalle = item.detalle || '';
        if (/Todos los pasajeros \(\d+ pax\)/.test(newDetalle)) {
          newDetalle = newDetalle.replace(/Todos los pasajeros \(\d+ pax\)/, `Todos los pasajeros (${totalPax} pax)`);
        }

        return {
          ...item,
          precio: basePrecio,
          costo: baseCosto,
          detalle: newDetalle,
          data: {
            ...item.data,
            adultos: item.data?.tipo_asignacion === 'todos' || !item.data?.tipo_asignacion ? totalPax : (item.data?.adultos || 1),
            precio: basePrecio,
            precio_historico: basePrecio,
            costo: baseCosto,
            costo_historico: baseCosto,
          },
        };
      }

      if (tipo === 'vehiculo') {
        // Regla: Para vehículos alquilados, el costo y precio NO se incrementa por la cantidad de pasajeros (depende exclusivamente de días de alquiler)
        const dias = Number(item.data?.dias || 1);
        const precioUnit = Number(item.data?.precio_unitario || item.data?.precio_diario || 0);
        const basePrecio = dias > 0 && precioUnit > 0 ? dias * precioUnit : Number(item.precio ?? item.data?.precio ?? 0);
        const baseCosto = Number(item.costo ?? item.data?.costo ?? item.data?.costo_diario ?? 0);

        return {
          ...item,
          precio: basePrecio,
          costo: baseCosto,
          data: {
            ...item.data,
            dias,
            precio: basePrecio,
            costo: baseCosto,
            precio_unitario: precioUnit,
            precio_diario: precioUnit,
            costo_diario: baseCosto,
          },
        };
      }

      return item;
    },
    [catalogos, isServicesLocked]
  );

  // Desbloqueo temporal de servicios mediante autorización de administrador
  const handleUnlockServices = async (e) => {
    e?.preventDefault();
    if (!adminCode.trim()) {
      setUnlockError('Por favor ingrese el código de autorización o contraseña.');
      return;
    }
    setUnlocking(true);
    setUnlockError('');
    try {
      const res = await axios.post(`/v1/ventas/${ventaId}/desbloquear`, {
        codigo: adminCode.trim(),
      });
      const dHasta = res.data?.desbloqueado_hasta;
      const secs = res.data?.tiempo_restante_segundos || 86400;

      // 1. Activar estado de desbloqueo
      setDesbloqueoInfo({
        is_desbloqueado: true,
        desbloqueado_hasta: dHasta,
        tiempo_restante_segundos: secs,
      });
      setVenta((prev) => (prev ? { ...prev, desbloqueado_hasta: dHasta } : prev));
      setShowUnlockModal(false);
      setAdminCode('');

      // 2. Al desbloquear para edición, actualizar solo los productos cuyo total de pasajeros
      // difiera del conteo actual (evitando sobreescribir clasificaciones por edad específicas de cada proveedor)
      const currentCounts = computePaxCounts(pasajeros);
      const currentTotalPax =
        Number(currentCounts.adultos || 0) +
        Number(currentCounts.adolescentes || 0) +
        Number(currentCounts.ninos || 0) +
        Number(currentCounts.infantes || 0);
      setItems((prevItems) =>
        prevItems.map((it) => {
          if (['hotel', 'vuelo', 'ferry', 'excursion', 'paquete', 'traslado', 'vehiculo'].includes(it.tipo)) {
            const itemTotalPax =
              Number(it.data?.adultos || 0) +
              Number(it.data?.adolescente || it.data?.adolescentes || 0) +
              Number(it.data?.ninos || 0) +
              Number(it.data?.infantes || 0);
            if (itemTotalPax !== currentTotalPax) {
              return recalculateItemWithPax(it, currentCounts, true);
            }
          }
          return it;
        })
      );

      showToast('¡Edición de servicios desbloqueada con éxito!', 'success');
    } catch (err) {
      console.error('Error al desbloquear edición:', err);
      const msg = err.response?.data?.message || err.response?.data?.error || 'Código de autorización o credencial inválida.';
      setUnlockError(msg);
    } finally {
      setUnlocking(false);
    }
  };

  // Cambio de fechas del viaje (sincroniza noches y precios de hoteles)
  const handleTravelDateChange = (field, value) => {
    const rawValue = value && typeof value === 'object' && 'target' in value ? value.target.value : value;
    const cleanValue = typeof rawValue === 'string' ? rawValue.split('T')[0].split(' ')[0].trim() : '';

    if (cleanValue && cleanValue < todayStr) {
      showToast('La fecha no puede ser anterior a la fecha actual.', 'warning');
      return;
    }

    setDatesModified(true);

    let newCheckin = checkin;
    let newCheckout = checkout;
    if (field === 'checkin') {
      newCheckin = cleanValue;
      setCheckin(cleanValue);
    } else {
      newCheckout = cleanValue;
      setCheckout(cleanValue);
    }

    const checkinTime = Date.parse(`${newCheckin}T00:00:00Z`);
    const checkoutTime = Date.parse(`${newCheckout}T00:00:00Z`);
    const noches =
      Number.isFinite(checkinTime) && Number.isFinite(checkoutTime)
        ? Math.max(0, Math.round((checkoutTime - checkinTime) / 86400000))
        : 0;
    const dias = noches > 0 ? noches + 1 : 0;

    if (isServicesLocked) return;

    if (noches > 0) {
      const firstWarning = items.reduce((warn, item) => {
        if (warn || item.tipo !== 'hotel') return warn;
        const hotel = (catalogos.hoteles || []).find((h) => String(h.id) === String(item.data?.id_hotel));
        const hab = (hotel?.habitaciones || []).find(h => String(h.id) === String(item.data?.id_habitacion));
        if (!hab) return null;
        const availability = validateHotelTarifaAvailability(hab.tarifas, newCheckin, newCheckout);
        return !availability.available ? availability.message : null;
      }, null);
      if (firstWarning) {
        showToast(firstWarning, 'warning');
      }

      setItems((prev) =>
        prev.map((item) => {
          if (item.tipo !== 'hotel') return item;
          const hotel = (catalogos.hoteles || []).find((h) => String(h.id) === String(item.data?.id_hotel));
          const hab = (hotel?.habitaciones || []).find(h => String(h.id) === String(item.data?.id_habitacion));
          const availability = hab
            ? validateHotelTarifaAvailability(hab.tarifas, newCheckin, newCheckout)
            : { available: true, tarifa: null, message: null };
          const tarifa = availability.tarifa;

          const itemData = {
            ...item.data,
            fecha_checkin: newCheckin,
            fecha_checkout: newCheckout,
            noches,
            precio_noche_adulto: tarifa && Number(tarifa.precio_noche_adulto) > 0 ? tarifa.precio_noche_adulto : item.data?.precio_noche_adulto,
            precio_noche_adolescente: tarifa && Number(tarifa.precio_noche_adolescente) > 0 ? tarifa.precio_noche_adolescente : item.data?.precio_noche_adolescente,
            precio_noche_nino: tarifa && Number(tarifa.precio_noche_nino) > 0 ? tarifa.precio_noche_nino : item.data?.precio_noche_nino,
            costo_noche_adulto: tarifa && Number(tarifa.costo_noche_adulto) > 0 ? tarifa.costo_noche_adulto : item.data?.costo_noche_adulto,
            costo_noche_adolescente: tarifa && Number(tarifa.costo_noche_adolescente) > 0 ? tarifa.costo_noche_adolescente : item.data?.costo_noche_adolescente,
            costo_noche_nino: tarifa && Number(tarifa.costo_noche_nino) > 0 ? tarifa.costo_noche_nino : item.data?.costo_noche_nino,
            ninos_gratis: tarifa ? Number(tarifa.ninos_gratis || 0) : Number(item.data?.ninos_gratis || 0),
            noches_gratis: tarifa ? Number(tarifa.noches_gratis || 0) : Number(item.data?.noches_gratis || 0),
            promocion: tarifa ? (tarifa.promocion ? 1 : 0) : (item.data?.promocion ? 1 : 0),
            moneda: tarifa?.moneda || item.data?.moneda || 'USD',
          };
          const normalizedData = normalizeHotelAdolescentPassengers(itemData, hotel, catalogos.is_freelancer);
          const adultos = Number(normalizedData.adultos || 0);
          const adolescentes = Number(normalizedData.adolescente || 0);
          const ninos = Number(normalizedData.ninos || 0);
          const hotelTotals = calculateHotelTotals(normalizedData, noches);
          const promoTxt = formatHotelPromoSummary(hotelTotals);

          return {
            ...item,
            data: normalizedData,
            precio: hotelTotals.precio,
            costo: hotelTotals.costo,
            moneda: normalizedData.moneda || item.moneda || 'USD',
            detalle: `${noches} noches • ${dias} días • ${adultos} adultos${adolescentes ? `, ${adolescentes} adol` : ''}, ${ninos} niños${promoTxt ? ` • Promo: ${promoTxt}` : ''}`,
          };
        })
      );
    }
  };

  // Preservar clasificaciones de edad personalizadas por servicio al agregar/quitar pasajeros
  const buildAdjustedItemPax = (item, prevCounts, nextCounts, deltaCat, deltaSign) => {
    const itemAd = Number(item.data?.adultos || 1);
    const itemAdol = Number(item.data?.adolescente || item.data?.adolescentes || 0);
    const itemNi = Number(item.data?.ninos || 0);
    const itemInf = Number(item.data?.infantes || 0);

    const prevAdForItem = item.tipo === 'hotel' ? prevCounts.adultos : prevCounts.adultos + prevCounts.adolescentes;
    const prevAdolForItem = item.tipo === 'hotel' ? prevCounts.adolescentes : 0;

    const matchesGlobal =
      itemAd === prevAdForItem &&
      itemAdol === prevAdolForItem &&
      itemNi === prevCounts.ninos &&
      itemInf === prevCounts.infantes;

    if (matchesGlobal) return nextCounts;

    const adjusted = {
      adultos: itemAd,
      adolescentes: itemAdol,
      ninos: itemNi,
      infantes: itemInf,
    };
    if (deltaCat === 'nino') adjusted.ninos = Math.max(0, adjusted.ninos + deltaSign);
    else if (deltaCat === 'infante') adjusted.infantes = Math.max(0, adjusted.infantes + deltaSign);
    else if (deltaCat === 'adolescente' && item.tipo === 'hotel') adjusted.adolescentes = Math.max(0, adjusted.adolescentes + deltaSign);
    else adjusted.adultos = Math.max(1, adjusted.adultos + deltaSign);

    return adjusted;
  };

  // Manejo de Pasajeros
  const handleAddPasajero = (categoria = 'adulto') => {
    const cfg = CATEGORIA_CONFIG[categoria] || CATEGORIA_CONFIG.adulto;
    setPasajeros((prevPasajeros) => {
      const prevCounts = computePaxCounts(prevPasajeros);
      const newPax = {
        uid: `new_${Date.now()}_${prevPasajeros.length + 1}_${Math.random().toString(36).substr(2, 4)}`,
        nombres: '',
        apellidos: '',
        tipo_documento: categoria === 'infante' ? 'NAC' : 'V',
        documento: '',
        edad: cfg.defaultEdad,
        tipo_pax: categoria,
        telefono: '',
        correo: '',
      };
      const nextPasajeros = [...prevPasajeros, newPax];
      const nextCounts = computePaxCounts(nextPasajeros);

      // Sincronizar automáticamente la cantidad de pax en los productos agregados
      setItems((prevItems) =>
        prevItems.map((it) => {
          if (['hotel', 'vuelo', 'ferry', 'excursion', 'paquete', 'traslado', 'vehiculo'].includes(it.tipo)) {
            const targetPax = buildAdjustedItemPax(it, prevCounts, nextCounts, categoria, 1);
            return recalculateItemWithPax(it, targetPax);
          }
          return it;
        })
      );
      return nextPasajeros;
    });
  };

  const executeRemovePasajero = (uid) => {
    setPasajeros((prevPasajeros) => {
      const prevCounts = computePaxCounts(prevPasajeros);
      const removedPax = prevPasajeros.find((p) => p.uid === uid);
      const removedCat = removedPax?.tipo_pax || getTipoPaxFromEdad(removedPax?.edad);
      const nextPasajeros = prevPasajeros.filter((p) => p.uid !== uid);
      const nextCounts = computePaxCounts(nextPasajeros);

      // Ajustar el precio y pax de los productos al remover pasajero
      setItems((prevItems) =>
        prevItems.map((it) => {
          if (['hotel', 'vuelo', 'ferry', 'excursion', 'paquete', 'traslado', 'vehiculo'].includes(it.tipo)) {
            const targetPax = buildAdjustedItemPax(it, prevCounts, nextCounts, removedCat, -1);
            return recalculateItemWithPax(it, targetPax);
          }
          return it;
        })
      );
      return nextPasajeros;
    });
    showToast('Acompañante removido de la cotización.', 'info');
  };

  const handleRemovePasajero = (uid) => {
    const targetPax = pasajeros.find((p) => p.uid === uid);
    if (!targetPax) return;

    // Si ya recordó la elección para esta cotización, quitar directamente sin preguntar
    if (rememberRemovePaxChoice) {
      executeRemovePasajero(uid);
      return;
    }

    // Solicitar confirmación obligatoria con opción de recordar mi elección
    setDontAskRemovePaxChecked(false);
    setPaxToRemove(targetPax);
  };

  const handlePasajeroChange = (uid, field, value) => {
    setPasajeros((prev) =>
      prev.map((p) => (p.uid === uid ? { ...p, [field]: value } : p))
    );
  };

  const handleCategoriaChange = (uid, newCat) => {
    setPasajeros((prevPasajeros) => {
      const nextPasajeros = prevPasajeros.map((p) => {
        if (p.uid !== uid) return p;
        const cfg = CATEGORIA_CONFIG[newCat] || CATEGORIA_CONFIG.adulto;
        let newEdad = p.edad;
        let newTipoDoc = p.tipo_documento;

        if (newCat === 'infante') {
          if (newEdad >= 2 || !newEdad) newEdad = 1;
          if (newTipoDoc !== 'NAC' && newTipoDoc !== 'P') newTipoDoc = 'NAC';
        } else if (newCat === 'nino') {
          if (newEdad < 2 || newEdad >= 12 || !newEdad) newEdad = 8;
          if (newTipoDoc === 'NAC') newTipoDoc = 'V';
        } else if (newCat === 'adolescente') {
          if (newEdad < 12 || newEdad >= 18 || !newEdad) newEdad = 15;
          if (newTipoDoc === 'NAC') newTipoDoc = 'V';
        } else {
          if (newEdad < 18 || !newEdad) newEdad = 25;
          if (newTipoDoc === 'NAC') newTipoDoc = 'V';
        }

        return {
          ...p,
          tipo_pax: newCat,
          edad: newEdad,
          tipo_documento: newTipoDoc,
        };
      });

      const nextCounts = computePaxCounts(nextPasajeros);
      setItems((prevItems) =>
        prevItems.map((it) => {
          if (['hotel', 'vuelo', 'ferry', 'excursion', 'paquete', 'traslado', 'vehiculo'].includes(it.tipo)) {
            return recalculateItemWithPax(it, nextCounts);
          }
          return it;
        })
      );
      return nextPasajeros;
    });
  };

  const handleEdadChange = (uid, val) => {
    const edad = parseInt(val || 0, 10);
    const newCat = getTipoPaxFromEdad(edad);
    setPasajeros((prevPasajeros) => {
      const nextPasajeros = prevPasajeros.map((p) => {
        if (p.uid !== uid) return p;
        return {
          ...p,
          edad,
          tipo_pax: newCat,
          tipo_documento: newCat === 'infante' && p.tipo_documento !== 'P' ? 'NAC' : p.tipo_documento,
        };
      });

      const nextCounts = computePaxCounts(nextPasajeros);
      setItems((prevItems) =>
        prevItems.map((it) => {
          if (['hotel', 'vuelo', 'ferry', 'excursion', 'paquete', 'traslado', 'vehiculo'].includes(it.tipo)) {
            return recalculateItemWithPax(it, nextCounts);
          }
          return it;
        })
      );
      return nextPasajeros;
    });
  };

  // Manejo de Productos / Servicios
  const handleOpenAddProductTypeModal = () => {
    setShowAddProductTypeModal(true);
  };

  const handleSelectProductTypeToAdd = (tipo) => {
    setShowAddProductTypeModal(false);
    const blank = createBlankItem(tipo, {
      checkin,
      checkout,
      adultos: paxCounts.adultos,
      ninos: paxCounts.ninos,
      infantes: paxCounts.infantes,
      adolescentes: paxCounts.adolescentes,
    });
    setItemToEdit(blank);
    setIsAddingProduct(true);
  };

  const handleSaveProductItem = (savedItem) => {
    // Cada servicio (hotel, vuelo, ferry, excursión, paquete) mantiene su propia
    // distribución de edades/categorías de pasajeros según las políticas de su proveedor,
    // sin sobreescribir los demás servicios ni alterar la lista de acompañantes.
    const nextItems = isAddingProduct
      ? [...items, savedItem]
      : items.map((it) => (it.uid === savedItem.uid ? savedItem : it));

    setItems(nextItems);

    if (isAddingProduct) {
      showToast(`Servicio "${savedItem.titulo}" agregado al presupuesto.`, 'success');
    } else {
      showToast(`Servicio "${savedItem.titulo}" actualizado.`, 'success');
    }
    setItemToEdit(null);
    setIsAddingProduct(false);
  };

  const handleConfirmDeleteItem = (uid) => {
    setItems((prev) => prev.filter((it) => it.uid !== uid));
    setItemToDelete(null);
    showToast('Producto eliminado de la cotización.', 'info');
  };

  const handleConfirmDeletePago = async () => {
    if (!pagoToDelete) return;
    setIsDeletingPago(true);
    try {
      await axios.delete(`/v1/ventas/${ventaId}/pagos/${pagoToDelete.id}`);
      showToast('Pago eliminado correctamente.', 'success');
      setPagoToDelete(null);
      await fetchVentaDetalle();
    } catch (err) {
      console.error('Error al eliminar pago:', err);
      const msg = err.response?.data?.message || err.response?.data?.error || 'No se pudo eliminar el pago.';
      showToast(msg, 'error');
    } finally {
      setIsDeletingPago(false);
    }
  };

  // Totales financieros calculados en vivo según los ítems
  const itemsTotalUSD = useMemo(() => {
    return items.reduce((acc, it) => acc + Number(it.precio || 0), 0);
  }, [items]);

  const descuentoCalculadoMonto = useMemo(() => {
    const val = parseFloat(descuentoAdicional) || 0;
    if (tipoDescuento === 'Porcentaje') {
      const pct = Math.max(0, val);
      return (itemsTotalUSD * pct) / 100;
    }
    return Math.max(0, val);
  }, [itemsTotalUSD, descuentoAdicional, tipoDescuento]);

  const totalsByCurrency = useMemo(() => {
    const map = {};
    items.forEach(it => {
      const curr = (it.moneda || it.data?.moneda || 'USD').toUpperCase().trim();
      map[curr] = (map[curr] || 0) + Number(it.precio || 0);
    });
    const keys = Object.keys(map);
    if (descuentoCalculadoMonto > 0) {
      if (map['USD'] !== undefined) {
        map['USD'] = Math.max(0, map['USD'] - descuentoCalculadoMonto);
      } else if (keys.length === 1) {
        map[keys[0]] = Math.max(0, map[keys[0]] - descuentoCalculadoMonto);
      }
    }
    return map;
  }, [items, descuentoCalculadoMonto]);

  const currencyKeys = useMemo(() => Object.keys(totalsByCurrency), [totalsByCurrency]);
  const primaryCurrency = useMemo(() => {
    if (currencyKeys.length === 1) return currencyKeys[0];
    if (currencyKeys.includes('EUR') && !currencyKeys.includes('USD')) return 'EUR';
    return totales?.moneda_principal || 'USD';
  }, [currencyKeys, totales]);

  const displayedTotal = useMemo(() => {
    if (isServicesLocked && totales) return totales.total_usd;
    return Math.max(0, itemsTotalUSD - descuentoCalculadoMonto);
  }, [isServicesLocked, totales, itemsTotalUSD, descuentoCalculadoMonto]);

  const totalPagado = useMemo(() => {
    return Number(totales?.total_pagado || venta?.total_pagado || 0);
  }, [totales, venta]);

  const displayedSaldo = useMemo(() => {
    return Math.max(0, displayedTotal - totalPagado);
  }, [displayedTotal, totalPagado]);

  const hasDiscount = useMemo(() => {
    return (parseFloat(descuentoAdicional) || 0) > 0;
  }, [descuentoAdicional]);

  // Manejo de cambios en el Descuento Adicional
  const handleDescuentoChange = (e) => {
    let rawVal = e.target.value.replace(',', '.');
    if (rawVal === '') {
      setDescuentoAdicional('');
      return;
    }
    if (!/^\d*\.?\d*$/.test(rawVal)) {
      return;
    }
    const parts = rawVal.split('.');
    let intPart = parts[0];
    let decPart = parts.length > 1 ? parts[1] : null;

    if (tipoDescuento === 'Porcentaje') {
      if (intPart.length > 3) intPart = intPart.slice(0, 3);
    } else {
      if (intPart.length > 6) intPart = intPart.slice(0, 6);
    }
    if (decPart !== null && decPart.length > 2) {
      decPart = decPart.slice(0, 2);
    }
    const finalVal = decPart !== null ? `${intPart}.${decPart}` : intPart;
    setDescuentoAdicional(finalVal);
  };

  const handleTipoDescuentoChange = (valOrE) => {
    const nuevoTipo = typeof valOrE === 'string' ? valOrE : valOrE?.target?.value || 'Porcentaje';
    setTipoDescuento(nuevoTipo);
    if (!descuentoAdicional) return;
    const parts = String(descuentoAdicional).split('.');
    let intPart = parts[0];
    let decPart = parts.length > 1 ? parts[1] : null;
    if (nuevoTipo === 'Porcentaje') {
      intPart = intPart.slice(0, 3);
    } else {
      intPart = intPart.slice(0, 6);
    }
    setDescuentoAdicional(decPart !== null ? `${intPart}.${decPart}` : intPart);
  };

  // Convertir a Nota de Crédito
  const handleConvertirNotaCredito = async () => {
    setIsConvertingNotaCredito(true);
    try {
      const res = await axios.patch(`/v1/ventas/${ventaId}/nota-credito`);
      showToast('Venta convertida en Nota de Crédito exitosamente.', 'success');
      setShowNotaCreditoModal(false);
      if (res.data?.data) {
        setVenta(res.data.data.venta);
        setTotales(res.data.data.totales);
      } else {
        await fetchVentaDetalle();
      }
    } catch (err) {
      console.error('Error al convertir en nota de crédito:', err);
      const msg = err.response?.data?.message || err.message || 'No se pudo convertir en nota de crédito.';
      showToast(msg, 'error');
    } finally {
      setIsConvertingNotaCredito(false);
    }
  };

  // Objeto memoizado para el modal de registro/edición de pagos (evita recrear la referencia en cada tick)
  const ventaParaPago = useMemo(() => {
    if (!venta) return null;
    return {
      ...venta,
      total_usd: displayedTotal,
      total_pagado: totalPagado,
      saldo_pendiente: displayedSaldo,
      cliente: {
        ...(venta.cliente || {}),
        nombre_completo: `${cliente.nombres} ${cliente.apellidos}`.trim() || 'Cliente General',
      },
    };
  }, [venta, displayedTotal, totalPagado, displayedSaldo, cliente.nombres, cliente.apellidos]);

  // Objeto formateado para el visor de Informe oficial
  const cotizacionParaInforme = useMemo(() => {
    if (!venta) return null;
    return {
      ...venta,
      numero_ficha: venta.numero_ficha,
      fecha: venta.fecha_creacion || venta.created_at || new Date().toISOString(),
      asesor: venta.vendedor?.name || venta.asesor || user?.name || user?.username || 'Asesor Comercial',
      cliente: {
        nombres: cliente.nombres,
        apellidos: cliente.apellidos,
        tipo_documento: cliente.tipo_documento,
        documento: cliente.documento,
        telefono: cliente.telefono,
        correo: cliente.correo,
      },
      fechas: {
        checkin,
        checkout,
      },
      pax: computePaxCounts(pasajeros),
      pasajeros: pasajeros,
      personas: pasajeros,
      items: items,
      pagos: Array.isArray(venta.pagos) ? venta.pagos : [],
      subtotal: itemsTotalUSD || displayedTotal,
      descuento_porcentaje: tipoDescuento === 'Porcentaje' ? descuentoAdicional : '0',
      descuento_monto: descuentoCalculadoMonto,
      total_usd: displayedTotal,
      total_abonado: totalPagado,
      saldo_pendiente: displayedSaldo,
      observacion,
      estado: venta.estado,
      tipoInforme: isConfirmed ? 'venta' : 'cotizacion',
    };
  }, [
    venta,
    cliente,
    checkin,
    checkout,
    pasajeros,
    items,
    tipoDescuento,
    descuentoAdicional,
    descuentoCalculadoMonto,
    displayedTotal,
    totalPagado,
    displayedSaldo,
    observacion,
    isConfirmed,
    user,
  ]);

  // Guardar Cambios (Validando reglas condicionales)
  const handleSaveChanges = async (cambiarAConfirmada = false) => {
    if (saving) return;

    if (!cliente.nombres.trim()) {
      showToast('Debe ingresar el nombre del cliente titular.', 'warning');
      return;
    }
    if (cliente.correo && !validateEmail(cliente.correo).isValid) {
      showToast('El formato del correo del cliente titular es inválido.', 'warning');
      return;
    }

    const invalidItem = items.find((it) => {
      if (it.tipo === 'hotel') return !it.data?.id_hotel || Number(it.data?.id_hotel) <= 0;
      if (it.tipo === 'vuelo') return !it.data?.id_aerolinea || Number(it.data?.id_aerolinea) <= 0;
      if (it.tipo === 'excursion') return !it.data?.id_excursion || Number(it.data?.id_excursion) <= 0;
      if (it.tipo === 'paquete') return !it.data?.id_paquete || Number(it.data?.id_paquete) <= 0;
      if (it.tipo === 'traslado') return !it.data?.id_traslado || Number(it.data?.id_traslado) <= 0;
      if (it.tipo === 'vehiculo') return !it.data?.id_vehiculo || Number(it.data?.id_vehiculo) <= 0;
      return false;
    });

    if (invalidItem) {
      showToast(
        `El ítem "${invalidItem.titulo || invalidItem.tipo}" no tiene seleccionado un servicio o producto válido del catálogo. Por favor edítelo para seleccionarlo o elimínelo antes de guardar.`,
        'warning'
      );
      return;
    }

    if (!isServicesLocked && checkin && checkout && checkout < checkin) {
      showToast('La fecha de Check-out no puede ser anterior a la fecha de Check-in.', 'warning');
      return;
    }
    if (!isServicesLocked && datesModified && ((checkin && checkin < todayStr) || (checkout && checkout < todayStr))) {
      showToast('Las fechas del viaje no pueden ser anteriores a la fecha actual.', 'warning');
      return;
    }

    setSaving(true);
    try {
      const valDesc = parseFloat(descuentoAdicional) || 0;
      const descPorcentaje = tipoDescuento === 'Porcentaje' ? String(valDesc) : '0';
      const descMonto = tipoDescuento === 'Porcentaje'
        ? ((itemsTotalUSD * Math.max(0, valDesc)) / 100)
        : valDesc;

      const payload = {
        observacion,
        checkin,
        checkout,
        cliente,
        descuento_porcentaje: descPorcentaje,
        descuento_monto: descMonto,
        pasajeros: pasajeros.map((p) => ({
          ...p,
          edad: Number(p.edad || 0),
          tipo_pax: p.tipo_pax || getTipoPaxFromEdad(p.edad),
        })),
        cambiar_a_confirmada: Boolean(cambiarAConfirmada),
        items_replace: !isServicesLocked,
        hoteles: items.filter((i) => i.tipo === 'hotel' && Number(i.data?.id_hotel) > 0).map((i) => i.data || {}),
        vuelos: items.filter((i) => i.tipo === 'vuelo' && Number(i.data?.id_aerolinea) > 0).map((i) => i.data || {}),
        excursiones: items.filter((i) => i.tipo === 'excursion' && Number(i.data?.id_excursion) > 0).map((i) => i.data || {}),
        paquetes: items.filter((i) => i.tipo === 'paquete' && Number(i.data?.id_paquete) > 0).map((i) => i.data || {}),
        traslados: items.filter((i) => i.tipo === 'traslado' && Number(i.data?.id_traslado) > 0).map((i) => i.data || {}),
        vehiculos: items.filter((i) => i.tipo === 'vehiculo' && Number(i.data?.id_vehiculo) > 0).map((i) => i.data || {}),
        ferries: items.filter((i) => i.tipo === 'ferry').map((i) => i.data || {}),
        otros: items.filter((i) => i.tipo === 'otro').map((i) => i.data || {}),
      };

      const res = await axios.put(`/v1/ventas/${ventaId}`, payload);
      showToast(
        cambiarAConfirmada
          ? '¡Venta confirmada exitosamente! Se han fijado los servicios y habilitado el módulo de pagos.'
          : 'Cambios guardados exitosamente.',
        'success'
      );
      if (res.data?.data) {
        const updatedVenta = res.data.data.venta || {};
        setVenta(updatedVenta);
        setTotales(res.data.data.totales || null);
        const savedCheckin = updatedVenta.checkin || updatedVenta.hoteles?.[0]?.fecha_checkin || '';
        const savedCheckout = updatedVenta.checkout || updatedVenta.hoteles?.[0]?.fecha_checkout || '';
        if (savedCheckin) {
          setCheckin(String(savedCheckin).split('T')[0].split(' ')[0]);
        }
        if (savedCheckout) {
          setCheckout(String(savedCheckout).split('T')[0].split(' ')[0]);
        }
        if (Array.isArray(res.data.data.totales?.items)) {
          setItems(res.data.data.totales.items);
        }
        setDatesModified(false);
      } else {
        fetchVentaDetalle();
      }
      if (cambiarAConfirmada) {
        setShowConfirmModal(false);
      }
    } catch (err) {
      console.error('Error al guardar cambios de la cotización:', err);
      const msg = err.response?.data?.message || err.message || 'No se pudieron guardar los cambios.';
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '400px',
          gap: '16px',
        }}
      >
        <div
          style={{
            width: '42px',
            height: '42px',
            border: '3px solid rgba(232, 114, 23, 0.2)',
            borderTopColor: '#E87217',
            borderRadius: '50%',
            animation: 'spin 0.8s linear infinite',
          }}
        />
        <span style={{ color: '#94A3B8', fontSize: '0.9rem' }}>Cargando datos de la cotización...</span>
      </div>
    );
  }

  if (!venta) {
    return (
      <div style={{ textAlign: 'center', padding: '50px 20px' }}>
        <h3 style={{ color: '#FFFFFF' }}>Registro no encontrado</h3>
        <p style={{ color: '#94A3B8' }}>No se pudo recuperar la cotización solicitada.</p>
        <button type="button" className="btn-primary" onClick={onVolver}>
          {backLabel}
        </button>
      </div>
    );
  }

  const pagos = Array.isArray(venta.pagos) ? venta.pagos : [];

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '20px',
        maxWidth: '1380px',
        margin: '0 auto',
        width: '100%',
        paddingBottom: '50px',
      }}
    >
      {/* Barra de Encabezado Superior */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <button
            type="button"
            onClick={onVolver}
            style={{
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.18)',
              color: '#FFFFFF',
              borderRadius: '8px',
              padding: '8px 16px',
              fontSize: '0.85rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.2s',
            }}
          >
            {backLabel}
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '2px' }}>
              <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: '#FFFFFF' }}>
                {isNotaCredito ? `Nota de Crédito: ${venta.numero_ficha}` : isConfirmed ? `Ficha de Venta: ${venta.numero_ficha}` : `Editar Cotización: ${venta.numero_ficha}`}
              </h1>
              {isNotaCredito && (
                <span
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: '700',
                    padding: '3px 10px',
                    borderRadius: '6px',
                    background: 'rgba(239, 68, 68, 0.2)',
                    color: '#FCA5A5',
                    border: '1px solid rgba(239, 68, 68, 0.45)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                  }}
                >
                  Nota de Crédito
                </span>
              )}
            </div>
            {creadorInfo.nombre && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  marginTop: '4px',
                  flexWrap: 'wrap',
                  fontSize: '0.82rem',
                  color: '#CBD5E1',
                }}
              >
                <span style={{ color: '#94A3B8' }}>Creado por:</span>
                <strong style={{ color: '#FFFFFF', fontWeight: 700 }}>{creadorInfo.nombre}</strong>
                {creadorInfo.nivel && (
                  <span
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      padding: '2px 9px',
                      borderRadius: '999px',
                      letterSpacing: '0.2px',
                      ...creadorInfo.badgeStyle,
                    }}
                  >
                    {creadorInfo.nivel}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Acciones principales del encabezado */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {/* Botón Descargar/Ver Informe de Cotización o Informe de Venta (No disponible en Nota de Crédito) */}
          {!isNotaCredito && (
            <button
              type="button"
              onClick={() => setShowInformeModal(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 16px',
                borderRadius: '8px',
                background: isConfirmed ? 'rgba(16, 185, 129, 0.15)' : 'rgba(232, 114, 23, 0.15)',
                border: `1px solid ${isConfirmed ? 'rgba(16, 185, 129, 0.45)' : 'rgba(232, 114, 23, 0.45)'}`,
                color: isConfirmed ? '#6EE7B7' : '#FDBA74',
                fontWeight: 700,
                fontSize: '0.875rem',
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
              title={isConfirmed ? 'Ver o descargar informe oficial de venta' : 'Ver o descargar informe oficial de cotización'}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
                <polyline points="10 9 9 9 8 9" />
              </svg>
              <span>{isConfirmed ? 'Informe de Venta' : 'Informe de Cotización'}</span>
            </button>
          )}

          {/* Botón Ver / Imprimir Vouchers de Servicio */}
          {!isNotaCredito && (
            <button
              type="button"
              onClick={() => {
                setSelectedVoucherService(null);
                setShowVoucherModal(true);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 16px',
                borderRadius: '8px',
                background: 'rgba(242, 101, 34, 0.15)',
                border: '1px solid rgba(242, 101, 34, 0.45)',
                color: '#FDBA74',
                fontWeight: 700,
                fontSize: '0.875rem',
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
              title="Ver o imprimir vouchers de los servicios"
            >
              <img src={imprimirIcon} alt="" style={{ width: '16px', height: '16px', filter: 'brightness(0) invert(1)' }} />
              <span>Vouchers de Servicio</span>
            </button>
          )}

          {/* Botón Ver / Imprimir Nota de Crédito Oficial (Exclusivo cuando es Nota de Crédito) */}
          {isNotaCredito && (
            <button
              type="button"
              onClick={() => setShowDocNotaCreditoModal(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '9px 18px',
                borderRadius: '8px',
                background: '#00206D',
                border: '1.5px solid #F26522',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '0.875rem',
                cursor: 'pointer',
                boxShadow: '0 2px 10px rgba(242, 101, 34, 0.4)',
                transition: 'all 0.2s',
              }}
              title="Ver o imprimir documento oficial de Nota de Crédito"
            >
              <img src={imprimirIcon} alt="" style={{ width: '16px', height: '16px', filter: 'brightness(0) invert(1)' }} />
              <span>Nota de Crédito</span>
            </button>
          )}

          {/* Botón Convertir en Nota de Crédito (Sólo cuando es Venta confirmada y aún no es Nota de Crédito) */}
          {isConfirmed && !isNotaCredito && (
            <button
              type="button"
              onClick={() => setShowNotaCreditoModal(true)}
              disabled={saving || isConvertingNotaCredito}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 16px',
                borderRadius: '8px',
                background: 'rgba(239, 68, 68, 0.15)',
                border: '1px solid rgba(239, 68, 68, 0.45)',
                color: '#FCA5A5',
                fontWeight: 700,
                fontSize: '0.875rem',
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
              title="Convertir esta venta en una Nota de Crédito"
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 15h2" />
                <path d="M9 9h6" />
                <path d="M3 7v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7" />
                <path d="M3 7l9-4 9 4" />
              </svg>
              <span>Nota de Crédito</span>
            </button>
          )}

          {!isConfirmed && (
            <button
              type="button"
              onClick={() => setShowConfirmModal(true)}
              disabled={saving}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '9px 18px',
                borderRadius: '8px',
                background: 'linear-gradient(135deg, #10B981, #059669)',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '0.875rem',
                border: 'none',
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)',
                transition: 'all 0.2s',
              }}
            >
              <span>Confirmar Venta </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleSaveChanges(false)}
            disabled={saving}
            className="btn-primary"
            style={{
              padding: '9px 20px',
              fontSize: '0.875rem',
              fontWeight: 700,
              minWidth: '94px',
            }}
          >
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </div>

      {/* Franja de Métricas / Resumen Financiero */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '14px',
        }}
      >
        <div
          style={{
            background: 'rgb(6, 18, 81)',
            border: hasDiscount ? '1px solid rgba(16, 185, 129, 0.45)' : '1px solid rgba(255, 255, 255, 0.18)',
            borderRadius: '12px',
            padding: '16px 20px',
            transition: 'all 0.2s ease',
          }}
        >
          <span
            style={{
              fontSize: '0.78rem',
              color: hasDiscount ? '#34D399' : '#F8FAFC',
              textTransform: 'uppercase',
              fontWeight: hasDiscount ? 700 : 500,
            }}
          >
            {hasDiscount ? 'Descuento Adicional' : 'Número de ficha'}
          </span>
          <div style={{ marginTop: '4px' }}>
            {hasDiscount ? (
              tipoDescuento === 'Porcentaje' ? (
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#34D399' }}>
                    {descuentoAdicional}%
                  </div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#10B981' }}>
                    (-${descuentoCalculadoMonto.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#34D399' }}>
                  -${(parseFloat(descuentoAdicional) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                </div>
              )
            ) : (
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#FFFFFF' }}>
                {venta.numero_ficha || 'N/A'}
              </div>
            )}
          </div>
        </div>

        <div style={{ background: 'rgb(6, 18, 81)', border: '1px solid rgba(255, 255, 255, 0.18)', borderRadius: '12px', padding: '16px 20px' }}>
          <span style={{ fontSize: '0.78rem', color: '#F8FAFC', textTransform: 'uppercase' }}>Monto Total</span>
          <div style={{ marginTop: '4px' }}>
            {currencyKeys.length > 1 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                {currencyKeys.map(c => (
                  <div key={c} style={{ fontSize: '1.35rem', fontWeight: 800, color: '#E87217', lineHeight: 1.2 }}>
                    {formatMontoMoneda(totalsByCurrency[c], c)}
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#E87217' }}>
                {formatMontoMoneda(displayedTotal, primaryCurrency)}
              </div>
            )}
          </div>
        </div>

        <div style={{ background: 'rgb(6, 18, 81)', border: '1px solid rgba(255, 255, 255, 0.18)', borderRadius: '12px', padding: '16px 20px' }}>
          <span style={{ fontSize: '0.78rem', color: '#F8FAFC', textTransform: 'uppercase' }}>Total Abonado</span>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#4ADE80', marginTop: '4px' }}>
            ${Number(totalPagado).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>

        <div style={{ background: 'rgb(6, 18, 81)', border: '1px solid rgba(255, 255, 255, 0.18)', borderRadius: '12px', padding: '16px 20px' }}>
          <span style={{ fontSize: '0.78rem', color: '#F8FAFC', textTransform: 'uppercase' }}>Monto Pendiente</span>
          <div style={{ marginTop: '4px' }}>
            {currencyKeys.length > 1 ? (
              totalPagado === 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  {currencyKeys.map(c => (
                    <div key={c} style={{ fontSize: '1.35rem', fontWeight: 800, color: '#F87171', lineHeight: 1.2 }}>
                      {formatMontoMoneda(totalsByCurrency[c], c)}
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: '1.45rem', fontWeight: 800, color: displayedSaldo > 0.01 ? '#F87171' : '#94A3B8' }}>
                  {formatMontoMoneda(displayedSaldo, 'USD')}
                </div>
              )
            ) : (
              <div style={{ fontSize: '1.45rem', fontWeight: 800, color: displayedSaldo > 0.01 ? '#F87171' : '#94A3B8' }}>
                {formatMontoMoneda(displayedSaldo, primaryCurrency)}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* CUADRÍCULA SUPERIOR: 1. Pasajero Titular (Izquierda) & 2. Fechas del Viaje y Observaciones (Derecha) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '20px' }}>
        {/* Card: Pasajero Titular */}
        <div
          style={{
            background: 'rgb(6, 18, 81)',
            borderRadius: '16px',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            padding: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ fontSize: '1.125rem', color: '#FFF', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <img src={imgUsuario} style={{ width: '20px', height: '20px' }} alt="" />
              <span>Pasajero Titular</span>
            </h2>
            {/*<button
              type="button"
              disabled={!hasClienteInfo}
              onClick={handleLimpiarTitular}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: '6px',
                background: 'rgba(239, 68, 68, 0.15)',
                border: '1px solid rgba(239, 68, 68, 0.5)',
                color: '#FCA5A5',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: hasClienteInfo ? 'pointer' : 'not-allowed',
                opacity: hasClienteInfo ? 1 : 0.4,
                transition: 'all 0.15s ease',
              }}
              title="Limpiar información de los campos del titular"
            >
              <span></span>
              <span>Limpiar</span>
            </button>*/}
          </div>

          {/* Autocomplete Lookup Bar & Document Input */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'nowrap' }}>
            <div style={{ width: '80px', minWidth: '80px', flexShrink: 0 }}>
              <CustomSelect
                options={TIPO_DOC_OPTIONS}
                value={cliente.tipo_documento}
                onChange={(val) => setCliente({ ...cliente, tipo_documento: val })}
              />
            </div>
            <input
              type="text"
              placeholder="Número de Documento"
              value={cliente.documento}
              onChange={(e) => setCliente({ ...cliente, documento: formatCedula(e.target.value) })}
              onKeyDown={(e) => e.key === 'Enter' && handleBuscarCliente()}
              maxLength={12}
              inputMode="numeric"
              className="erp-input"
              style={{ width: '100%' }}
            />
            <button
              type="button"
              onClick={handleBuscarCliente}
              disabled={searchingClient}
              className="btn-secondary-form"
              style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', flexShrink: 0 }}
              title="Buscar..."
            >
              <img src={imgSearch} alt="Buscar" style={{ width: '16px', height: '16px' }} />
              {searchingClient ? '...' : 'Buscar'}
            </button>
          </div>

          {clientStatusMsg && (
            <div
              style={{
                fontSize: '0.8125rem',
                padding: '7px 12px',
                borderRadius: '6px',
                color: clientStatusMsg.type === 'success' ? '#10B981' : clientStatusMsg.type === 'warning' ? '#F59E0B' : '#60A5FA',
                background: clientStatusMsg.type === 'success' ? 'rgba(16, 185, 129, 0.12)' : clientStatusMsg.type === 'warning' ? 'rgba(245, 158, 11, 0.12)' : 'rgba(96, 165, 250, 0.12)',
                border: `1px solid ${clientStatusMsg.type === 'success' ? 'rgba(16, 185, 129, 0.35)' : clientStatusMsg.type === 'warning' ? 'rgba(245, 158, 11, 0.35)' : 'rgba(96, 165, 250, 0.35)'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
              }}
            >
              <span>{clientStatusMsg.text}</span>
              <button
                type="button"
                onClick={() => setClientStatusMsg(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'inherit',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                  fontSize: '1rem',
                  lineHeight: 1,
                  padding: '0 4px',
                  opacity: 0.7,
                }}
                title="Cerrar mensaje"
              >
                ×
              </button>
            </div>
          )}

          {/* Form Fields: 2x2 grid */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label className="erp-label">Nombres <span style={{ color: '#EF4444' }}>*</span></label>
              <input
                type="text"
                className="erp-input"
                placeholder="Nombre(s)"
                maxLength={35}
                value={cliente.nombres}
                onChange={(e) => setCliente({ ...cliente, nombres: e.target.value.slice(0, 35) })}
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label className="erp-label">Apellidos <span style={{ color: '#EF4444' }}>*</span></label>
              <input
                type="text"
                className="erp-input"
                placeholder="Apellido(s)"
                maxLength={40}
                value={cliente.apellidos}
                onChange={(e) => setCliente({ ...cliente, apellidos: e.target.value.slice(0, 40) })}
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label className="erp-label">Teléfono</label>
              <input
                type="tel"
                className="erp-input"
                placeholder="+584120000000"
                maxLength={15}
                inputMode="tel"
                value={cliente.telefono}
                onChange={(e) => setCliente({ ...cliente, telefono: formatTelefono(e.target.value) })}
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="erp-label" style={{ margin: 0 }}>Correo Electrónico</label>
                {cliente.correo && (
                  <span style={{
                    fontSize: '0.7rem',
                    color: validateEmail(cliente.correo).isValid ? '#10B981' : '#F59E0B'
                  }}>
                    {validateEmail(cliente.correo).isValid ? '✓ Válido' : validateEmail(cliente.correo).message}
                  </span>
                )}
              </div>
              <input
                type="email"
                className="erp-input"
                placeholder="cliente@correo.com"
                maxLength={50}
                value={cliente.correo}
                onChange={(e) => setCliente({ ...cliente, correo: formatEmail(e.target.value) })}
                style={{
                  marginTop: '4px',
                  width: '100%',
                  borderColor: cliente.correo && !validateEmail(cliente.correo).isValid ? '#F59E0B' : undefined
                }}
              />
            </div>
          </div>
        </div>

        {/* Card: Fechas del Viaje y Observaciones */}
        <div
          style={{
            background: 'rgb(6, 18, 81)',
            borderRadius: '16px',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            padding: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
            <h2 style={{ fontSize: '1.125rem', color: '#FFF', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <img src={imgCalendario} style={{ width: '24px', height: '24px' }} alt="" />
              <span>Fechas del Viaje</span>
            </h2>
            {checkin && checkout && (
              <span
                style={{
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: '999px',
                  background: !isCheckoutBeforeCheckin ? 'rgba(59, 130, 246, 0.18)' : 'rgba(245, 158, 11, 0.18)',
                  border: !isCheckoutBeforeCheckin ? '1px solid rgba(59, 130, 246, 0.4)' : '1px solid rgba(245, 158, 11, 0.45)',
                  color: !isCheckoutBeforeCheckin ? '#93C5FD' : '#FCD34D',
                }}
              >
                {isCheckoutBeforeCheckin
                  ? 'Check-out no puede ser anterior al Check-in'
                  : nochesEstadia === 0
                  ? '1 día (mismo día)'
                  : `${nochesEstadia} ${nochesEstadia === 1 ? 'noche' : 'noches'} • ${diasEstadia} días`}
              </span>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label className="erp-label">Fecha Check-in</label>
              <CustomDatePicker
                value={checkin}
                min={todayStr}
                onChange={(e) => handleTravelDateChange('checkin', e.target.value)}
                disabled={isServicesLocked}
                placeholder="DD/MM/AAAA"
              />
            </div>
            <div>
              <label className="erp-label">Fecha Check-out</label>
              <CustomDatePicker
                value={checkout}
                onChange={(e) => handleTravelDateChange('checkout', e.target.value)}
                min={checkin && checkin > todayStr ? checkin : todayStr}
                disabled={isServicesLocked}
                placeholder="DD/MM/AAAA"
              />
            </div>
          </div>

          <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
            <label className="erp-label">Observaciones</label>
            <textarea
              className="erp-input"
              rows={3}
              placeholder="Ingrese observaciones adicionales sobre este itinerario o cliente..."
              value={observacion}
              onChange={(e) => setObservacion(e.target.value)}
              style={{ width: '100%', resize: 'vertical', flex: 1 }}
            />
          </div>

          {/* Descuento Adicional */}
          <div
            style={{
              marginTop: '4px',
              paddingTop: '10px',
              borderTop: '1px solid rgba(255, 255, 255, 0.1)',
              display: 'flex',
              gap: '12px',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
            }}
          >
            <div style={{
              width: '100%',
              padding: '8px 12px',
              gap: '12px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: '#1e387599',
              border: '1px solid rgba(62, 114, 229, 0.48)',
              borderRadius: '6px',
              color: '#F8FAFC',
              fontSize: '0.875rem',
              outline: 'none',
              textoverflow: 'ellipsis',
            }}>
              <div>
                <span style={{ color: '#F8FAFC', fontSize: '0.875rem', fontWeight: 600 }}>
                  Descuento Adicional:
                </span>
                {tipoDescuento === 'Porcentaje' && (parseFloat(descuentoAdicional) || 0) > 0 && (
                  <span style={{ display: 'block', fontSize: '0.75rem', color: '#10B981', fontWeight: 600 }}>
                    (-${descuentoCalculadoMonto.toFixed(2)})
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '8px' }}>
                <input
                  type="text"
                  inputMode="decimal"
                  value={descuentoAdicional}
                  onChange={handleDescuentoChange}
                  disabled={isServicesLocked}
                  className="erp-input"
                  style={{
                    width: '100px',
                    textAlign: 'right',
                    opacity: isServicesLocked ? 0.6 : 1,
                    cursor: isServicesLocked ? 'not-allowed' : 'text',
                  }}
                  placeholder="0"
                  title={isServicesLocked ? 'Desbloquee la edición con código para modificar el descuento' : (tipoDescuento === 'Porcentaje' ? 'Porcentaje de descuento' : 'Monto de descuento')}
                />
                <div style={{ width: '115px' }}>
                  <CustomSelect
                    value={tipoDescuento}
                    onChange={handleTipoDescuentoChange}
                    disabled={isServicesLocked}
                    options={[
                      { value: 'Porcentaje', label: '%' },
                      { value: 'Monto', label: 'Monto ($)' },
                    ]}
                    style={{
                      opacity: isServicesLocked ? 0.6 : 1,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* SECCIÓN: Pasajeros Acompañantes (Debajo de la cuadrícula superior) */}
      <div
        style={{
          background: 'rgb(6, 18, 81)',
          borderRadius: '16px',
          border: '1px solid rgba(255, 255, 255, 0.18)',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <h2 style={{ margin: 0, fontSize: '1.15rem', color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <img src={imgUsuarios} style={{ width: '24px', height: '24px' }} alt="" />
                <span>Pasajeros Acompañantes ({pasajeros.length})</span>
                <button
                  type="button"
                  onClick={() => setPaxCollapsed((c) => !c)}
                  aria-expanded={!paxCollapsed}
                  title={paxCollapsed ? 'Desplegar acompañantes' : 'Plegar acompañantes'}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 10px',
                    borderRadius: '8px',
                    background: 'transparent',
                    border: '0px solid rgba(255, 255, 255, 0.2)',
                    color: '#CBD5E1',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <svg
                    width="32"
                    height="32"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ transform: paxCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)', transition: 'transform 0.2s ease' }}
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                  {paxCollapsed ? '' : ''}
                </button>
              </h2>
              {/* Badge resumen de categorías de pasajeros */}
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: 'rgba(255, 255, 255, 0.08)',
                  padding: '3px 10px',
                  borderRadius: '20px',
                  fontSize: '0.75rem',
                  color: '#CBD5E1',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                }}
              >
                <strong style={{ color: '#FFFFFF' }}>{paxCounts.total} Pax</strong>
                <span>•</span>
                <span>{paxCounts.adultos} ADL</span>
                {isAdolescentAllowed && paxCounts.adolescentes > 0 && <span>• {paxCounts.adolescentes} YNG</span>}
                {paxCounts.ninos > 0 && <span>• {paxCounts.ninos} CHD</span>}
                {paxCounts.infantes > 0 && <span>• {paxCounts.infantes} INF</span>}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {pasajeros.length > 0 && (
              <button
                type="button"
                disabled={!hasAcompananteData}
                onClick={handleLimpiarAcompanantes}
                title={hasAcompananteData ? 'Borrar los datos de todas las casillas de acompañantes' : 'No hay casillas con información'}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  background: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid rgba(239, 68, 68, 0.5)',
                  color: '#FCA5A5',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: hasAcompananteData ? 'pointer' : 'not-allowed',
                  opacity: hasAcompananteData ? 1 : 0.4,
                  transition: 'all 0.15s ease',
                }}
              >
                <span>Limpiar Todo</span>
              </button>
            )}

            {/* Botones de Adición Rápida con Categoría */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => handleAddPasajero('adulto')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 11px',
                  borderRadius: '8px',
                  background: 'rgba(59, 130, 246, 0.16)',
                  border: '1px solid rgba(59, 130, 246, 0.4)',
                  color: '#93C5FD',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.15s',
                }}
                title="Agregar Pasajero Adulto (18+ años)"
              >
                <span>+ Adulto</span>
              </button>

              {isAdolescentAllowed && (
                <button
                  type="button"
                  onClick={() => handleAddPasajero('adolescente')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '6px 11px',
                    borderRadius: '8px',
                    background: 'rgba(139, 92, 246, 0.16)',
                    border: '1px solid rgba(139, 92, 246, 0.4)',
                    color: '#C4B5FD',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                  }}
                  title="Agregar Pasajero Adolescente (12 a 17 años)"
                >
                  <span>+ Adolescente</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => handleAddPasajero('nino')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 11px',
                  borderRadius: '8px',
                  background: 'rgba(16, 185, 129, 0.16)',
                  border: '1px solid rgba(16, 185, 129, 0.4)',
                  color: '#6EE7B7',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.15s',
                }}
                title="Agregar Pasajero Niño (2 a 11 años)"
              >
                <span>+ Niño</span>
              </button>

              <button
                type="button"
                onClick={() => handleAddPasajero('infante')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 11px',
                  borderRadius: '8px',
                  background: 'rgba(245, 158, 11, 0.16)',
                  border: '1px solid rgba(245, 158, 11, 0.4)',
                  color: '#FCD34D',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.15s',
                }}
                title="Agregar Pasajero Infante (0 a 1 año)"
              >
                <span>+ Infante</span>
              </button>
            </div>
          </div>
        </div>

        {/* Grupos de acompañantes (15 por grupo) + filtro */}
        {paxCollapsed ? null : pasajeros.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '28px 16px',
              color: '#94A3B8',
              fontSize: '0.875rem',
              background: 'rgba(255, 255, 255, 0.02)',
              borderRadius: '12px',
              border: '1px dashed rgba(255, 255, 255, 0.12)',
            }}
          >
            No hay pasajeros acompañantes registrados en esta cotización. Utilice los botones superiores (+ Adulto, + Adolescente, etc.) para agregar acompañantes.
          </div>
        ) : (
          <>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                paddingBottom: '10px',
                width: '100%',
                boxSizing: 'border-box',
              }}
            >
              <div
                className="custom-scrollbar"
                style={{
                  flex: 1,
                  minWidth: 0,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  overflowX: 'auto',
                  paddingRight: '6px',
                }}
              >
                {paxGroupsData.map((g) => {
                  const isActive = activePaxGroup === g.groupIndex;
                  const hasSearch = Boolean(paxSearchTerm.trim());
                  const matchCount = g.matchingPassengers.length;
                  const highlighted = hasSearch && matchCount > 0;
                  return (
                    <button
                      key={g.groupIndex}
                      type="button"
                      onClick={() => setActivePaxGroup(g.groupIndex)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '7px 14px',
                        borderRadius: '8px',
                        border: isActive
                          ? '1px solid #2563EB'
                          : highlighted
                          ? '1px solid rgba(37, 99, 235, 0.5)'
                          : '1px solid rgba(255, 255, 255, 0.18)',
                        background: isActive
                          ? 'rgba(37, 99, 235, 0.22)'
                          : highlighted
                          ? 'rgba(37, 99, 235, 0.12)'
                          : 'rgba(255, 255, 255, 0.05)',
                        boxShadow: isActive ? '0 0 12px rgba(37, 99, 235, 0.45)' : 'none',
                        color: isActive ? '#93C5FD' : highlighted ? '#FFFFFF' : '#b9c8dd',
                        fontWeight: isActive ? 600 : 500,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        transition: 'all 0.2s ease-in-out',
                        fontSize: '0.8125rem',
                        flexShrink: 0,
                      }}
                    >
                      <span>Grupo {g.groupNumber}</span>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          padding: '1px 6px',
                          borderRadius: '5px',
                          background: isActive ? 'rgba(37, 99, 235, 0.4)' : 'rgba(255, 255, 255, 0.08)',
                          color: isActive ? '#FFFFFF' : '#94A3B8',
                        }}
                      >
                        {g.startPax} - {g.endPax}
                      </span>
                      {hasSearch && (
                        <span
                          style={{
                            fontSize: '0.7rem',
                            padding: '1px 6px',
                            borderRadius: '10px',
                            fontWeight: 700,
                            background: matchCount > 0 ? '#10B981' : 'rgba(255, 255, 255, 0.1)',
                            color: matchCount > 0 ? '#FFFFFF' : '#64748B',
                          }}
                        >
                          {matchCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div style={{ position: 'relative', display: 'flex', alignItems: 'center', width: '200px', flexShrink: 0 }}>
                <img
                  src={imgSearch}
                  alt=""
                  style={{ position: 'absolute', left: '9px', width: '13px', height: '13px', opacity: 0.7, pointerEvents: 'none' }}
                />
                <input
                  type="text"
                  className="erp-input"
                  placeholder={`Filtrar (${pasajeros.length})...`}
                  value={paxSearchTerm}
                  onChange={(e) => setPaxSearchTerm(e.target.value)}
                  style={{ width: '100%', paddingLeft: '28px', height: '32px', fontSize: '0.78rem' }}
                />
              </div>
            </div>

            {(paxGroupsData[activePaxGroup]?.matchingPassengers?.length || 0) === 0 ? (
              <div style={{ textAlign: 'center', padding: '20px', color: '#94A3B8', fontSize: '0.85rem' }}>
                Ningún acompañante coincide con "{paxSearchTerm}" en este grupo.
              </div>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))',
                  gap: '14px',
                  width: '100%',
                }}
              >
                {paxGroupsData[activePaxGroup].matchingPassengers.map((paxItem) => {
                  const currentCat = paxItem.tipo_pax || getTipoPaxFromEdad(paxItem.edad);
                  const catConfig = CATEGORIA_CONFIG[currentCat] || CATEGORIA_CONFIG.adulto;

                  return (
                    <div
                      key={paxItem.uid}
                      style={{
                        background: 'rgba(255, 255, 255, 0.03)',
                        border: `1px solid ${catConfig.border}`,
                        borderRadius: '10px',
                        padding: '12px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                        boxSizing: 'border-box',
                        minWidth: 0,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              color: '#93C5FD',
                              background: 'rgba(37, 99, 235, 0.18)',
                              border: '1px solid rgba(37, 99, 235, 0.4)',
                              padding: '2px 7px',
                              borderRadius: '6px',
                            }}
                          >
                            #{paxItem.originalIndex + 2}
                          </span>
                          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: catConfig.color }}>
                            {catConfig.icon} {catConfig.label}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemovePasajero(paxItem.uid)}
                          style={{
                            background: 'rgba(239, 68, 68, 0.15)',
                            border: '1px solid rgba(239, 68, 68, 0.3)',
                            color: '#F87171',
                            borderRadius: '6px',
                            padding: '3px 9px',
                            fontSize: '0.72rem',
                            cursor: 'pointer',
                            fontWeight: 600,
                          }}
                          title="Eliminar acompañante"
                        >
                          ✕ Quitar
                        </button>
                      </div>

                      {/* Selector segmentado de categoría */}
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: isAdolescentAllowed ? 'repeat(4, 1fr)' : 'repeat(3, 1fr)',
                          gap: '3px',
                          background: 'rgba(0, 0, 0, 0.35)',
                          padding: '2px',
                          borderRadius: '8px',
                          border: '1px solid rgba(255, 255, 255, 0.1)',
                        }}
                      >
                        {Object.values(CATEGORIA_CONFIG)
                          .filter((cat) => isAdolescentAllowed || cat.id !== 'adolescente')
                          .map((cat) => {
                          const isSelected = currentCat === cat.id;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => handleCategoriaChange(paxItem.uid, cat.id)}
                              title={`Cambiar a ${cat.label} (${cat.sub})`}
                              style={{
                                border: 'none',
                                borderRadius: '6px',
                                padding: '4px 2px',
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                background: isSelected ? cat.bgSolid : 'transparent',
                                color: isSelected ? '#FFFFFF' : '#94A3B8',
                                transition: 'all 0.15s',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {cat.label}
                            </button>
                          );
                        })}
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                        <input
                          type="text"
                          className="erp-input"
                          placeholder="Nombres"
                          value={paxItem.nombres}
                          onChange={(e) => handlePasajeroChange(paxItem.uid, 'nombres', e.target.value)}
                          style={{ width: '100%', minWidth: 0 }}
                        />
                        <input
                          type="text"
                          className="erp-input"
                          placeholder="Apellidos"
                          value={paxItem.apellidos}
                          onChange={(e) => handlePasajeroChange(paxItem.uid, 'apellidos', e.target.value)}
                          style={{ width: '100%', minWidth: 0 }}
                        />
                      </div>

                      <div style={{ display: 'flex', gap: '6px' }}>
                        <div style={{ width: '78px', flexShrink: 0 }}>
                          <CustomSelect
                            options={TIPO_DOC_OPTIONS}
                            value={paxItem.tipo_documento}
                            onChange={(val) => handlePasajeroChange(paxItem.uid, 'tipo_documento', val)}
                          />
                        </div>
                        <input
                          type="text"
                          className="erp-input"
                          placeholder={currentCat === 'infante' ? 'Documento (o Acta)' : 'Cédula / Documento'}
                          value={paxItem.documento}
                          onChange={(e) => handlePasajeroChange(paxItem.uid, 'documento', formatCedula(e.target.value))}
                          style={{ width: '100%', minWidth: 0 }}
                        />
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr', gap: '8px', alignItems: 'center' }}>
                        <CustomNumberInput
                          min={1}
                          max={99}
                          maxDigits={2}
                          value={paxItem.edad}
                          onChange={(e) => handleEdadChange(paxItem.uid, e.target.value)}
                          width="100%"
                        />

                        <input
                          type="tel"
                          className="erp-input"
                          placeholder="Teléfono (opcional)"
                          value={paxItem.telefono}
                          onChange={(e) => handlePasajeroChange(paxItem.uid, 'telefono', formatTelefono(e.target.value))}
                          style={{ width: '100%', minWidth: 0 }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* SECCIÓN 2: Productos y Servicios Contratados */}
      <div
        style={{
          background: '#0412548f',
          borderRadius: '16px',
          border: '1px solid rgba(255, 255, 255, 0.18)',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.15rem', color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <img src={imgProductos} style={{ width: '24px', height: '24px' }} alt="" />
              <span>Servicios de la Cotización</span>
            </h2>
            <p style={{ margin: '4px 0 0 0', fontSize: '0.8125rem', color: '#CBD5E1' }}>
              {isServicesLocked
                ? 'Los productos de esta venta se encuentran asegurados por estar en estado Venta Confirmada.'
                : isConfirmed && desbloqueoInfo.is_desbloqueado
                ? 'Permiso de edición activo por 24 horas. Puede agregar, modificar o eliminar servicios; los cambios se guardarán al presionar "Guardar Cambios".'
                : 'Detalle de los servicios incluidos en el presupuesto. Puede editarlos, agregar nuevos o removerlos antes de confirmar.'}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {isServicesLocked ? (
              <button
                type="button"
                onClick={() => {
                  setAdminCode('');
                  setUnlockError('');
                  setShowUnlockModal(true);
                }}
                onMouseEnter={() => setIsLockHovered(true)}
                onMouseLeave={() => setIsLockHovered(false)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  padding: '7px 16px',
                  minWidth: '185px',
                  borderRadius: '8px',
                  border: isLockHovered
                    ? '1px solid #10B981'
                    : '1px solid rgba(239, 68, 68, 0.45)',
                  background: isLockHovered
                    ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.22), rgba(5, 150, 105, 0.28))'
                    : 'rgba(239, 68, 68, 0.12)',
                  color: isLockHovered ? '#6EE7B7' : '#FCA5A5',
                  fontSize: '0.8125rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: isLockHovered
                    ? '0 0 14px rgba(16, 185, 129, 0.35)'
                    : '0 2px 8px rgba(239, 68, 68, 0.15)',
                  transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                }}
                title={isLockHovered ? 'Haga clic para ingresar código de administrador y desbloquear' : 'Servicios bloqueados por venta confirmada'}
              >
                {isLockHovered ? (
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{
                      transform: 'rotate(-4deg)',
                      transition: 'transform 0.25s ease',
                    }}
                  >
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path
                      d="M7 11V7a5 5 0 0 1 9.9-1"
                      style={{
                        transform: 'translateY(-2px)',
                        transformOrigin: '7px 11px',
                        transition: 'transform 0.25s ease',
                      }}
                    />
                  </svg>
                ) : (
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{
                      transition: 'transform 0.25s ease',
                    }}
                  >
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                )}
                <span>{isLockHovered ? 'Desbloquear' : 'Servicios Bloqueados'}</span>
              </button>
            ) : (
              <>
                {isConfirmed && desbloqueoInfo.is_desbloqueado && (
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '6px 14px',
                      background: 'rgba(16, 185, 129, 0.15)',
                      border: '1px solid rgba(16, 185, 129, 0.4)',
                      borderRadius: '8px',
                      color: '#6EE7B7',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                        <path d="M7 11V7a5 5 0 0 1 9.9-1" />
                      </svg>
                      <span>Desbloqueado (24h)</span>
                    </span>
                    <span style={{ color: '#A7F3D0', fontWeight: 600, fontFamily: 'monospace', fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10" />
                        <polyline points="12 6 12 12 16 14" />
                      </svg>
                      <span>{formatTimeRemaining(remainingSeconds)}</span>
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleOpenAddProductTypeModal}
                  className="btn-accent"
                >
                  <span>+</span>
                  <span>Agregar Servicio</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Tabla de Servicios Contratados */}
        <div style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid rgba(255, 255, 255, 0.12)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.875rem' }}>
            <thead>
              <tr style={{ background: 'rgba(255, 255, 255, 0.05)', color: '#CBD5E1', borderBottom: '1px solid rgba(255, 255, 255, 0.12)' }}>
                <th style={{ padding: '12px 16px', fontWeight: 600 }}>TIPO</th>
                <th style={{ padding: '12px 16px', fontWeight: 600 }}>SERVICIO</th>
                <th style={{ padding: '12px 16px', fontWeight: 600 }}>DETALLE</th>
                <th style={{ padding: '12px 16px', fontWeight: 600, textAlign: 'right' }}>MONTO</th>
                {isServicesLocked ? (
                  <th style={{ padding: '12px 16px', fontWeight: 600, textAlign: 'center' }}>ESTADO</th>
                ) : (
                  <th style={{ padding: '12px 16px', fontWeight: 600, textAlign: 'center', width: '130px' }}>ACCIONES</th>
                )}
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: '24px', textAlign: 'center', color: '#CBD5E1' }}>
                    No se han registrado servicios en esta cotización. Haga clic en "+ Agregar Servicio" para incluir servicios.
                  </td>
                </tr>
              ) : (
                items.map((it, idx) => (
                  <tr
                    key={it.uid || idx}
                    style={{
                      borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                      background: idx % 2 === 0 ? 'transparent' : 'rgba(255, 255, 255, 0.02)',
                    }}
                  >
                    <td style={{ padding: '12px 16px' }}>
                      <span
                        style={{
                          textTransform: 'capitalize',
                          fontWeight: 700,
                          fontSize: '0.8rem',
                          color: PRODUCT_COLOR_MAP?.[it.tipo]?.color || '#E87217',
                        }}
                      >
                        {it.tipo}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px', color: '#FFFFFF', fontWeight: 600 }}>
                      {it.titulo || 'Servicio'}
                    </td>
                    <td style={{ padding: '12px 16px', color: '#F8FAFC', fontSize: '0.8125rem' }}>
                      {it.detalle || 'N/A'}
                    </td>
                    <td style={{ padding: '12px 16px', color: '#FFFFFF', fontWeight: 700, textAlign: 'right' }}>
                      {formatMontoMoneda(it.precio, it.moneda || it.data?.moneda || 'USD')}
                    </td>
                    {isServicesLocked ? (
                      <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                          <span
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              padding: '3px 8px',
                              borderRadius: '6px',
                              background: 'rgba(74, 222, 128, 0.15)',
                              color: '#4ADE80',
                              border: '1px solid rgba(74, 222, 128, 0.3)',
                            }}
                          >
                            Fijo
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedVoucherService(it);
                              setShowVoucherModal(true);
                            }}
                            style={{
                              background: 'rgba(242, 101, 34, 0.15)',
                              border: '1px solid rgba(242, 101, 34, 0.4)',
                              color: '#FDBA74',
                              borderRadius: '6px',
                              padding: '3px 8px',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              transition: 'all 0.15s',
                            }}
                            title="Ver o imprimir voucher de este servicio"
                          >
                            <img src={imprimirIcon} alt="" style={{ width: '12px', height: '12px', filter: 'brightness(0) invert(1)' }} />
                            <span>Voucher</span>
                          </button>
                        </div>
                      </td>
                    ) : (
                      <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedVoucherService(it);
                              setShowVoucherModal(true);
                            }}
                            style={{
                              background: 'rgba(242, 101, 34, 0.15)',
                              border: '1px solid rgba(242, 101, 34, 0.4)',
                              color: '#FDBA74',
                              borderRadius: '6px',
                              padding: '4px 8px',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px',
                              transition: 'all 0.15s',
                            }}
                            title="Ver o imprimir voucher de este servicio"
                          >
                            <img src={imprimirIcon} alt="" style={{ width: '13px', height: '13px', filter: 'brightness(0) invert(1)' }} />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setItemToEdit(it);
                              setIsAddingProduct(false);
                            }}
                            style={{
                              background: 'rgba(59, 130, 246, 0.15)',
                              border: '1px solid rgba(59, 130, 246, 0.35)',
                              color: '#93C5FD',
                              borderRadius: '6px',
                              padding: '4px 8px',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px',
                              transition: 'all 0.15s',
                            }}
                            title="Editar producto"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                            </svg>
                          </button>

                          <button
                            type="button"
                            onClick={() => setItemToDelete(it)}
                            style={{
                              background: 'rgba(239, 68, 68, 0.15)',
                              border: '1px solid rgba(239, 68, 68, 0.35)',
                              color: '#F87171',
                              borderRadius: '6px',
                              padding: '4px 8px',
                              cursor: 'pointer',
                              fontSize: '0.78rem',
                              fontWeight: 600,
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px',
                              transition: 'all 0.15s',
                            }}
                            title="Eliminar este producto"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M3 6h18" />
                              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            </svg>
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* SECCIÓN 3: Abonos (Habilitado en Venta Confirmada) */}
      {isConfirmed && (
        <div
          style={{
            background: '#0412548f',
            borderRadius: '16px',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            padding: '24px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.15rem', color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <img src={imgAbono} style={{ width: '24px', height: '24px' }} alt="" />
                <span>Pagos Abonados</span>
              </h2>
              <p style={{ margin: '4px 0 0 0', fontSize: '0.8125rem', color: '#94A3B8' }}>
                Registro y conciliación de los pagos efectuados para esta venta.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsRegistrarPagoOpen(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '9px 18px',
                borderRadius: '8px',
                background: 'linear-gradient(135deg, #10B981, #059669)',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '0.875rem',
                border: 'none',
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)',
                transition: 'all 0.2s',
              }}
            >
              <span></span>
              <span>Registrar Abono</span>
            </button>
          </div>

          {/* Historial de Pagos */}
          <div style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid rgba(255, 255, 255, 0.12)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.875rem' }}>
              <thead>
                <tr style={{ background: 'rgba(255, 255, 255, 0.05)', color: '#CBD5E1', borderBottom: '1px solid rgba(255, 255, 255, 0.12)' }}>
                  <th style={{ padding: '12px 16px', fontWeight: 600 }}>TRANSACCIÓN</th>
                  <th style={{ padding: '12px 16px', fontWeight: 600 }}>MÉTODO</th>
                  <th style={{ padding: '12px 16px', fontWeight: 600 }}>FECHA</th>
                  <th style={{ padding: '12px 16px', fontWeight: 600, textAlign: 'right' }}>MONTO</th>
                  <th style={{ padding: '12px 16px', fontWeight: 600, textAlign: 'center' }}>ESTADO</th>
                  <th style={{ padding: '12px 16px', fontWeight: 600, textAlign: 'center' }}>ACCIONES</th>
                </tr>
              </thead>
              <tbody>
                {pagos.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '24px', textAlign: 'center', color: '#94A3B8' }}>
                      No se han registrado pagos para esta venta aún.
                    </td>
                  </tr>
                ) : (
                  pagos.map((p, idx) => (
                    <tr
                      key={p.id || idx}
                      style={{
                        borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                        background: idx % 2 === 0 ? 'transparent' : 'rgba(255, 255, 255, 0.02)',
                      }}
                    >
                      <td style={{ padding: '12px 16px', color: '#FFFFFF', fontWeight: 600 }}>
                        {p.numero_transaccion || `Pago #${p.id}`}
                      </td>
                      <td style={{ padding: '12px 16px', color: '#F8FAFC' }}>
                        {p.metodo_pago?.nombre || p.tipo_pago || 'Transferencia'}
                      </td>
                      <td style={{ padding: '12px 16px', color: '#F8FAFC', fontSize: '0.8125rem' }}>
                        {(p.fecha_pago || p.fecha_creacion) ? String(p.fecha_pago || p.fecha_creacion).split(/[T ]/)[0] : 'N/A'}
                      </td>
                      <td style={{ padding: '12px 16px', color: '#4ADE80', fontWeight: 700, textAlign: 'right' }}>
                        ${Number(p.monto_usd || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                        <Badge variant="success">Procesado</Badge>
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                          <button
                            type="button"
                            onClick={() => setPagoToEdit(p)}
                            title="Editar este pago (corregir monto o datos)"
                            style={{
                              background: 'rgba(59, 130, 246, 0.15)',
                              border: '1px solid rgba(59, 130, 246, 0.35)',
                              color: '#93C5FD',
                              borderRadius: '6px',
                              padding: '4px 10px',
                              cursor: 'pointer',
                              fontSize: '0.78rem',
                              fontWeight: 600,
                              transition: 'all 0.15s ease',
                            }}
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPagoToDelete(p)}
                            title="Eliminar este pago"
                            style={{
                              background: 'rgba(239, 68, 68, 0.15)',
                              border: '1px solid rgba(239, 68, 68, 0.35)',
                              color: '#F87171',
                              borderRadius: '6px',
                              padding: '4px 10px',
                              cursor: 'pointer',
                              fontSize: '0.78rem',
                              fontWeight: 600,
                              transition: 'all 0.15s ease',
                            }}
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M3 6h18" />
                              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            </svg>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECCIÓN 4: Observaciones y Fechas Generales */}
      

      {/* MODAL 1: Selección de Categoría de Servicio a Agregar */}
      {showAddProductTypeModal && (
        <Modal
          isOpen={true}
          onClose={() => setShowAddProductTypeModal(false)}
          title="Agregar Servicio o Producto a la Cotización"
          width="680px"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '6px 0 12px 0' }}>
            <p style={{ margin: 0, fontSize: '0.85rem', color: '#94A3B8' }}>
              Seleccione la categoría del producto que desea añadir a este presupuesto:
            </p>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                gap: '12px',
              }}
            >
              {PRODUCT_TABS.map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => handleSelectProductTypeToAdd(prod.id)}
                  style={{
                    background: 'rgba(255, 255, 255, 0.04)',
                    border: '1px solid rgba(255, 255, 255, 0.15)',
                    borderRadius: '12px',
                    padding: '16px 10px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    textAlign: 'center',
                    gap: '8px',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(232, 114, 23, 0.18)';
                    e.currentTarget.style.borderColor = '#E87217';
                    e.currentTarget.style.transform = 'translateY(-2px)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'rgba(255, 255, 255, 0.04)';
                    e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.15)';
                    e.currentTarget.style.transform = 'translateY(0)';
                  }}
                >
                  {typeof prod.icon === 'string' && !prod.icon.includes('/') && !prod.icon.includes('.') ? (
                    <span style={{ fontSize: '2rem' }}>{prod.icon}</span>
                  ) : (
                    <img src={prod.icon} alt="" style={{ width: '32px', height: '32px', objectFit: 'contain' }} />
                  )}
                  <span style={{ fontWeight: 700, color: '#FFFFFF', fontSize: '0.9rem' }}>{prod.label}</span>
                  <span style={{ fontSize: '0.72rem', color: '#94A3B8', lineHeight: 1.2 }}>{prod.description}</span>
                </button>
              ))}
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL 2: Edición / Adición de Producto */}
      {Boolean(itemToEdit) && (
        <EditarProductoModal
          isOpen={true}
          item={itemToEdit}
          catalogos={catalogos}
          allPassengers={allPassengers}
          registeredHotels={registeredHotels}
          nochesEstadia={nochesEstadia}
          fechasViaje={{ checkin, checkout }}
          onClose={() => {
            setItemToEdit(null);
            setIsAddingProduct(false);
          }}
          onSave={handleSaveProductItem}
        />
      )}

      {/* MODAL 3: Confirmación de Eliminación de Producto */}
      {Boolean(itemToDelete) && (
        <EliminarProductoModal
          isOpen={true}
          item={itemToDelete}
          onClose={() => setItemToDelete(null)}
          onConfirm={handleConfirmDeleteItem}
        />
      )}

      {/* MODAL 4: Confirmación para cambiar estado a "Venta Confirmada" */}
      {showConfirmModal && (
        <ConfirmationModal
          isOpen={true}
          type="success"
          title="Confirmar Pase a Venta Confirmada"
          subtitle="¿Está seguro de que desea confirmar esta venta?"
          content={
            <div style={{ color: '#E2E8F0', fontSize: '0.875rem', lineHeight: 1.5 }}>
              <p style={{ margin: '0 0 10px 0' }}>
                Al pasar a <strong>Venta Confirmada</strong>:
              </p>
              <ul style={{ margin: '0 0 10px 0', paddingLeft: '20px', color: '#6EE7B7' }}>
                <li>Los servicios y productos quedarán bloqueados</li>
                <li>Se activará el módulo de pagos para el registro de abonos.</li>
                <li>Podrá seguir actualizando los datos de los pasajeros o añadir nuevos viajeros.</li>
              </ul>
              <div style={{ margin: 0, display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                <span>Total a confirmar:</span>
                {currencyKeys.length > 1 ? (
                  <span style={{ display: 'inline-flex', flexDirection: 'column', gap: '2px' }}>
                    {currencyKeys.map(c => (
                      <strong key={c}>{formatMontoMoneda(totalsByCurrency[c], c)}</strong>
                    ))}
                  </span>
                ) : (
                  <strong>{formatMontoMoneda(displayedTotal, primaryCurrency)}</strong>
                )}
              </div>
            </div>
          }
          confirmText="Sí, Confirmar Venta"
          onCancel={() => setShowConfirmModal(false)}
          onConfirm={() => handleSaveChanges(true)}
        />
      )}

      {/* MODAL 5: Registro de Abono */}
      {(isRegistrarPagoOpen || pagoToEdit) && (
        <RegistrarPagoModal
          isOpen={true}
          pago={pagoToEdit}
          onClose={() => {
            setIsRegistrarPagoOpen(false);
            setPagoToEdit(null);
          }}
          venta={ventaParaPago}
          onSuccess={() => {
            fetchVentaDetalle();
            setIsRegistrarPagoOpen(false);
            setPagoToEdit(null);
          }}
        />
      )}

      {/* MODAL 6: Confirmación de Eliminación de Pago */}
      {Boolean(pagoToDelete) && (
        <ConfirmationModal
          isOpen={true}
          type="danger"
          title="Eliminar Pago"
          subtitle="¿Está seguro de que desea eliminar este pago?"
          content={
            <div style={{ color: '#E2E8F0', fontSize: '0.875rem', lineHeight: 1.5 }}>
              <p style={{ margin: '0 0 10px 0' }}>
                Se eliminará el pago de <strong>${Number(pagoToDelete.monto_usd || 0).toFixed(2)}</strong> ({pagoToDelete.metodo_pago?.nombre || pagoToDelete.tipo_pago || 'Transferencia'}) con transacción <strong>{pagoToDelete.numero_transaccion || 'N/A'}</strong>.
              </p>
              <p style={{ margin: 0, color: '#FCA5A5' }}>
                Esta acción reajustará el total recaudado y el saldo pendiente de la venta.
              </p>
            </div>
          }
          confirmText="Sí, Eliminar Pago"
          isConfirming={isDeletingPago}
          onCancel={() => setPagoToDelete(null)}
          onConfirm={handleConfirmDeletePago}
          onClose={() => setPagoToDelete(null)}
        />
      )}

      {/* MODAL 7: Desbloqueo de Edición con Código de Administrador */}
      {showUnlockModal && (
        <Modal
          isOpen={true}
          onClose={() => {
            if (!unlocking) {
              setShowUnlockModal(false);
              setAdminCode('');
              setUnlockError('');
            }
          }}
          title="Autorización de Administrador"
          maxWidth="460px"
        >
          <form onSubmit={handleUnlockServices} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', background: '#0bd1f51a', border: '1px solid rgba(11, 204, 245, 0.3)', borderRadius: '10px', padding: '12px 14px' }}>
              <div style={{ fontSize: '0.84rem', color: '#CBD5E1', lineHeight: 1.45 }}>
                <strong style={{ color: 'rgb(77 213 252)' }}>Desbloqueo por 24H</strong>
                <p style={{ margin: '4px 0 0 0' }}>
                  Ingrese el código de autorización de un Administrador para habilitar la edición, modificación y eliminación de productos.
                </p>
              </div>
            </div>

            {canUseDailyAdminCode && dailyAdminCode && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: '1px dashed rgba(11, 204, 245, 0.3)',
                  borderRadius: '8px',
                  fontSize: '0.8rem',
                }}
              >
                <div>
                  <span style={{ color: '#c5d4e8' }}>Código diario (Admin): </span>
                  <strong style={{ color: '#fff', fontFamily: 'monospace' }}>{dailyAdminCode}</strong>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAdminCode(dailyAdminCode);
                    if (unlockError) setUnlockError('');
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#38BDF8',
                    cursor: 'pointer',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                  }}
                >
                  Usar mi código
                </button>
              </div>
            )}

            <div>
              <label className="erp-label" style={{ marginBottom: '6px' }}>
                Código de Administrador <span style={{ color: '#EF4444' }}>*</span>
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showAdminCode ? 'text' : 'password'}
                  className="erp-input"
                  placeholder="Ingrese el código de seguridad..."
                  autoFocus
                  value={adminCode}
                  onChange={(e) => {
                    setAdminCode(e.target.value);
                    if (unlockError) setUnlockError('');
                  }}
                  disabled={unlocking}
                  style={{
                    width: '100%',
                    paddingRight: '40px',
                    borderColor: unlockError ? '#EF4444' : undefined,
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowAdminCode(!showAdminCode)}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: '#94A3B8',
                    cursor: 'pointer',
                    fontSize: '1rem',
                    padding: '2px',
                  }}
                  title={showAdminCode ? 'Ocultar código' : 'Mostrar código'}
                >
                  {showAdminCode ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                   : 
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>}
                </button>
              </div>
              {unlockError && (
                <span style={{ display: 'block', marginTop: '6px', fontSize: '0.75rem', color: '#F87171' }}>
                  {unlockError}
                </span>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
              <button
                type="button"
                className="btn-form-cancel"
                disabled={unlocking}
                onClick={() => {
                  setShowUnlockModal(false);
                  setAdminCode('');
                  setUnlockError('');
                }}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="btn-form-nxt"
                disabled={unlocking || !adminCode.trim()}
              >
                {unlocking ? 'Validando...' : 'Desbloquear'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL 8: Confirmación para Limpiar Pasajero Titular */}
      {showConfirmLimpiarTitular && (
        <ConfirmationModal
          isOpen={true}
          type="danger"
          title="Limpiar Pasajero Titular"
          subtitle="¿Está seguro de que desea limpiar los datos del pasajero titular?"
          content={
            <div style={{ color: '#E2E8F0', fontSize: '0.875rem', lineHeight: 1.5 }}>
              <p style={{ margin: '0 0 8px 0' }}>
                Se vaciarán los nombres, apellidos, documento, teléfono y correo electrónico ingresados para el cliente principal.
              </p>
              <p style={{ margin: 0, color: '#FCA5A5', fontSize: '0.8rem' }}>
                Esta acción no se puede deshacer de forma automática.
              </p>
            </div>
          }
          confirmText="Sí, Limpiar Datos"
          onCancel={() => setShowConfirmLimpiarTitular(false)}
          onConfirm={() => {
            setShowConfirmLimpiarTitular(false);
            executeLimpiarTitular();
          }}
          onClose={() => setShowConfirmLimpiarTitular(false)}
        />
      )}

      {/* MODAL 9: Confirmación para Limpiar Todos los Acompañantes */}
      {showConfirmLimpiarAcompanantes && (
        <ConfirmationModal
          isOpen={true}
          type="danger"
          title="Limpiar Pasajeros Acompañantes"
          subtitle="¿Está seguro de que desea limpiar los datos de todos los acompañantes?"
          content={
            <div style={{ color: '#E2E8F0', fontSize: '0.875rem', lineHeight: 1.5 }}>
              <p style={{ margin: '0 0 8px 0' }}>
                Se vaciarán los nombres, apellidos, documentos y teléfonos de todos los acompañantes registrados.
              </p>
              <p style={{ margin: 0, color: '#FCA5A5', fontSize: '0.8rem' }}>
                Las casillas y categorías de los acompañantes se conservarán.
              </p>
            </div>
          }
          confirmText="Sí, Limpiar Acompañantes"
          onCancel={() => setShowConfirmLimpiarAcompanantes(false)}
          onConfirm={() => {
            setShowConfirmLimpiarAcompanantes(false);
            executeLimpiarAcompanantes();
          }}
          onClose={() => setShowConfirmLimpiarAcompanantes(false)}
        />
      )}

      {/* MODAL 10: Confirmación para Quitar Acompañante con opción de "Recordar mi elección" */}
      {Boolean(paxToRemove) && (
        <ConfirmationModal
          isOpen={true}
          type="danger"
          title="Quitar Acompañante"
          subtitle="¿Desea quitar este pasajero acompañante de la cotización?"
          content={
            <div style={{ color: '#E2E8F0', fontSize: '0.875rem', lineHeight: 1.5 }}>
              <p style={{ margin: '0 0 10px 0' }}>
                Se removerá al acompañante{' '}
                <strong>
                  {(() => {
                    const idx = pasajeros.findIndex((p) => p.uid === paxToRemove.uid);
                    const numStr = idx >= 0 ? `#${idx + 2}` : '';
                    const fullName = `${paxToRemove.nombres || ''} ${paxToRemove.apellidos || ''}`.trim();
                    const catLabel = CATEGORIA_CONFIG[paxToRemove.tipo_pax]?.label || paxToRemove.tipo_pax || 'Acompañante';
                    return fullName ? `${numStr} (${catLabel}: ${fullName})` : `${numStr} (${catLabel})`;
                  })()}
                </strong>
                {paxToRemove.documento ? ` · Documento: ${paxToRemove.tipo_documento || 'V'}-${paxToRemove.documento}` : ''}.
              </p>
              <p style={{ margin: '0 0 14px 0', color: '#FCD34D', fontSize: '0.82rem' }}>
                Los servicios calculados por persona se reajustarán automáticamente.
              </p>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  cursor: 'pointer',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  userSelect: 'none',
                }}
              >
                <input
                  type="checkbox"
                  checked={dontAskRemovePaxChecked}
                  onChange={(e) => setDontAskRemovePaxChecked(e.target.checked)}
                  style={{ width: '16px', height: '16px', cursor: 'pointer', accentColor: '#EF4444' }}
                />
                <span style={{ fontSize: '0.84rem', color: '#F1F5F9', fontWeight: 500 }}>
                  Recordar mi elección para esta cotización (no volver a preguntar)
                </span>
              </label>
            </div>
          }
          confirmText="Sí, Quitar Acompañante"
          onCancel={() => setPaxToRemove(null)}
          onConfirm={() => {
            const uid = paxToRemove.uid;
            if (dontAskRemovePaxChecked) {
              setRememberRemovePaxChoice(true);
            }
            setPaxToRemove(null);
            executeRemovePasajero(uid);
          }}
          onClose={() => setPaxToRemove(null)}
        />
      )}

      {/* MODAL: Informe Oficial de Cotización o Venta */}
      {showInformeModal && (
        <InformeCotizacionRapidaModal
          isOpen={showInformeModal}
          onClose={() => setShowInformeModal(false)}
          cotizacion={cotizacionParaInforme}
          tipoInforme={isConfirmed ? 'venta' : 'cotizacion'}
          tasaReferencialVES={62.50}
        />
      )}

      {/* MODAL: Voucher de Servicio Oficial (Plantilla-voucher-NC) */}
      {showVoucherModal && (
        <VoucherServicioModal
          isOpen={showVoucherModal}
          onClose={() => {
            setShowVoucherModal(false);
            setSelectedVoucherService(null);
          }}
          cotizacion={cotizacionParaInforme}
          servicioInicial={selectedVoucherService}
        />
      )}

      {/* MODAL: Documento Oficial de Nota de Crédito (Plantilla-voucher-NC) */}
      {showDocNotaCreditoModal && (
        <NotaCreditoModal
          isOpen={showDocNotaCreditoModal}
          onClose={() => setShowDocNotaCreditoModal(false)}
          cotizacion={cotizacionParaInforme}
        />
      )}

      {/* MODAL: Confirmación para Convertir en Nota de Crédito */}
      {showNotaCreditoModal && (
        <ConfirmationModal
          isOpen={showNotaCreditoModal}
          onClose={() => setShowNotaCreditoModal(false)}
          onConfirm={handleConvertirNotaCredito}
          title="Convertir Venta en Nota de Crédito"
          message={`¿Está seguro de convertir la venta ${venta.numero_ficha} en una Nota de Crédito? Esta acción registrará formalmente el cambio de estado de la venta en el sistema.`}
          theme="warning"
          confirmText="Sí, Convertir en Nota de Crédito"
          processingText="Convirtiendo..."
          isProcessing={isConvertingNotaCredito}
        />
      )}
    </div>
  );
}
