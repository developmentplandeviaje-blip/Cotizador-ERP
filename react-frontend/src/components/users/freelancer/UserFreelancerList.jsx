import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import DeleteConfirmationModal from '../../common/DeleteConfirmationModal';
import UserFreelancerModal from './UserFreelancerModal';
import Modal from '../../common/Modal';
import MetodosPagoExportModal from '../modals/MetodosPagoExportModal';
import Badge from '../../common/Badge';
import Pagination from '../../common/Pagination';
import imgAgregar from '../../../assets/Agregar.svg';
import imgSearch from '../../../assets/lupa.svg';
import imgStar from '../../../assets/star-fill.svg';
import imgDivisas from '../../../assets/Divisas.svg';
import imgBanco from '../../../assets/cuenta-bancaria.svg';
import { showToast } from '../../../utils/toast';

export default function UserFreelancerList({ user: currentUser }) {
  const userObj = currentUser || JSON.parse(localStorage.getItem('user') || '{}');
  const role = (userObj?.level || '').trim().toLowerCase();
  const isAdminOrGerente = ['admin', 'administrador'].includes(role);
  const isTarifas = role === 'tarifas';
  const isFreelancer = role === 'freelancer';

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);

  // Sorting
  const [sortConfig, setSortConfig] = useState({ key: 'id', direction: 'desc' });

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [userToEdit, setUserToEdit] = useState(null);

  // Authorization modal for Tarifas
  const [authModal, setAuthModal] = useState({
    isOpen: false,
    action: null, // 'create' | 'edit' | 'toggle'
    targetUser: null,
    code: '',
    loading: false,
    error: '',
  });

  // Delete modal state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [linksModalUser, setLinksModalUser] = useState(null);
  const [exportModalUser, setExportModalUser] = useState(null);
  const [exportModalCategory, setExportModalCategory] = useState('todos');

  // Toggling status state
  const [togglingId, setTogglingId] = useState(null);

  // Popover states
  const [hoveredComisiones, setHoveredComisiones] = useState(null);
  const [hoveredFreelancer, setHoveredFreelancer] = useState(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get('/v1/users/freelancer', {
        params: {
          search,
          status: selectedStatus !== '' ? selectedStatus : undefined,
          page,
          per_page: 10,
          sort_by: sortConfig.key,
          sort_order: sortConfig.direction,
        },
      });
      let fetchedUsers = res.data.data || [];
      if (isFreelancer) {
        fetchedUsers = fetchedUsers.filter((u) => u.id === userObj?.id);
      }
      setUsers(fetchedUsers);
      setPage(res.data.meta?.current_page || 1);
      setLastPage(res.data.meta?.last_page || 1);
      setTotal(res.data.meta?.total || 0);
    } catch (err) {
      console.error('Error cargando usuarios freelancer:', err);
    } finally {
      setLoading(false);
    }
  }, [page, search, selectedStatus, sortConfig, isFreelancer, userObj?.id]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const getSortIndicator = (key) => {
    if (sortConfig.key !== key) {
      return <span style={{ opacity: 0.3, marginLeft: '6px' }}></span>;
    }
    return (
      <span style={{ marginLeft: '6px', color: '#E87217', fontWeight: 'bold' }}>
        {sortConfig.direction === 'asc' ? '↑' : '↓'}
      </span>
    );
  };

  const handleCopyLink = (item) => {
    setLinksModalUser(item);
  };

  const copySpecificLink = (url) => {
    navigator.clipboard.writeText(url).then(() => {
      showToast('Enlace copiado al portapapeles.', 'success');
    }).catch(err => console.error('Error al copiar: ', err));
  };

  const handleOpenCreate = () => {
    setUserToEdit(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (userItem) => {
    setUserToEdit(userItem);
    setIsModalOpen(true);
  };

  const handleRequestAction = (action, item = null) => {
    if (isAdminOrGerente) {
      if (action === 'create') handleOpenCreate();
      else if (action === 'edit') handleOpenEdit(item);
      else if (action === 'toggle') handleToggleStatus(item);
      return;
    }

    if (isTarifas) {
      setAuthModal({
        isOpen: true,
        action,
        targetUser: item,
        code: '',
        loading: false,
        error: '',
      });
    }
  };

  const handleConfirmAuthCode = async (e) => {
    if (e) e.preventDefault();
    if (!authModal.code.trim()) {
      setAuthModal((prev) => ({ ...prev, error: 'Por favor ingrese el código de autorización.' }));
      return;
    }

    setAuthModal((prev) => ({ ...prev, loading: true, error: '' }));
    try {
      const res = await axios.post('/v1/users/freelancer/verificar-codigo', {
        codigo: authModal.code.trim(),
      });
      if (res.data?.valid) {
        const { action, targetUser } = authModal;
        setAuthModal({ isOpen: false, action: null, targetUser: null, code: '', loading: false, error: '' });
        if (action === 'create') {
          handleOpenCreate();
        } else if (action === 'edit') {
          handleOpenEdit(targetUser);
        } else if (action === 'toggle') {
          handleToggleStatus(targetUser);
        }
      } else {
        setAuthModal((prev) => ({ ...prev, loading: false, error: res.data?.message || 'Código inválido.' }));
      }
    } catch (err) {
      console.error('Error al verificar código:', err);
      setAuthModal((prev) => ({
        ...prev,
        loading: false,
        error: err.response?.data?.message || 'Código de autorización inválido o no reconocido.',
      }));
    }
  };

  const handleSaveSuccess = () => {
    setIsModalOpen(false);
    showToast(userToEdit ? 'Usuario actualizado exitosamente.' : 'Usuario registrado exitosamente.', 'success');
    setUserToEdit(null);
    fetchUsers();
  };

  const handleToggleStatus = async (userItem) => {
    setTogglingId(userItem.id);
    try {
      await axios.patch(`/v1/users/freelancer/${userItem.id}/toggle-status`);
      showToast(`Estado de ${userItem.first_name} actualizado.`, 'success');
      fetchUsers();
    } catch (err) {
      console.error('Error al cambiar estado:', err);
    } finally {
      setTogglingId(null);
    }
  };

  const handlePromptDelete = (userItem) => {
    setDeleteError('');
    setDeleteTarget(userItem);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setDeleteError('');
    try {
      await axios.delete(`/v1/users/freelancer/${deleteTarget.id}`);
      showToast('Usuario eliminado exitosamente.', 'success');
      setDeleteTarget(null);
      fetchUsers();
    } catch (err) {
      if (err.response?.status === 422 && err.response.data?.errors?.user) {
        setDeleteError(err.response.data.errors.user[0]);
      } else if (err.response?.data?.message) {
        setDeleteError(err.response.data.message);
      } else {
        setDeleteError('No se pudo eliminar el usuario seleccionado.');
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const getInitials = (first, last) => {
    const f = first ? first.charAt(0).toUpperCase() : '';
    const l = last ? last.charAt(0).toUpperCase() : '';
    return `${f}${l}` || 'U';
  };

  return (
    <div style={{ width: '100%' }}>
      {/* Breadcrumb & Title */}
      <div style={{ marginBottom: '6px' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8125rem', color: '#b9c8ddff', marginBottom: '6px', }}>
          <span>Usuarios</span>
          <span>›</span>
          <span style={{ color: '#E87217', fontWeight: 600 }}>Freelancer</span>
        </div>
        <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700, color: '#FFFFFF' }}>
          Usuarios Freelancer
        </h1>
      </div>

      {/* Top Toolbar Controls */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '16px',
        marginBottom: '20px',
        padding: '0px 20px',
      }}>
        {/* Search & Dropdown Filters */}
        <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Search Input */}
          <div style={{ position: 'relative', width: '300px' }}>
            <span style={{
              position: 'absolute',
              left: '14px',
              top: '50%',
              transform: 'translateY(-40%)',
              fontSize: '1rem',
            }}>
              <img src={imgSearch} alt="" style={{ width: '20px', height: '20px' }} />
            </span>
            <input
              type="text"
              className="erp-input"
              style={{
                width: '100%',
                borderRadius: '9999px',
                background: 'linear-gradient(150deg, rgb(255 255 255 / 8%) 1%, rgb(0 17 89 / 65%) 73%, rgb(255 255 255 / 39%) 108%)',
                height: '38px',
                paddingLeft: '40px',
                boxShadow: 'rgba(0, 0, 0, 0.4) 3px 3px 6px, rgba(255, 255, 255, 0.05) -3px -3px 6px',
                border: '1px solid rgb(255 255 255 / 56%)',
                color: '#FFFFFF'
              }}
              placeholder="Buscar por nombre, correo o RIF..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          {/* Status Filter */}
          <div style={{ width: '180px' }}>
            <select
              className="erp-input"
              style={{
                borderRadius: '9999px',
                background: 'linear-gradient(150deg, rgb(255 255 255 / 8%) 1%, rgb(0 17 89 / 65%) 73%, rgb(255 255 255 / 39%) 108%)',
                height: '38px',
                paddingLeft: '14px',
                paddingRight: '36px',
                boxShadow: 'rgba(0, 0, 0, 0.4) 3px 3px 6px, rgba(255, 255, 255, 0.05) -3px -3px 6px',
                border: '1px solid rgb(255 255 255 / 56%)',
                color: selectedStatus ? '#FFFFFF' : '#b9c8ddff',
                cursor: 'pointer',
                appearance: 'none',
                WebkitAppearance: 'none',
                MozAppearance: 'none',
                backgroundImage: `url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23b9c8dd' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6 9 12 15 18 9'%3e%3c/polyline%3e%3c/svg%3e")`,
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'calc(100% - 12px) center',
                backgroundSize: '16px',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setPage(1);
              }}>
              <option value="" style={{ backgroundColor: '#101c44', color: '#FFF' }}>
                Todos los estados
              </option>
              <option value="1" style={{ backgroundColor: '#101c44', color: '#FFF' }}>
                Habilitados
              </option>
              <option value="0" style={{ backgroundColor: '#101c44', color: '#FFF' }}>
                Deshabilitados
              </option>
            </select>
          </div>
        </div>

        {/* Action Buttons */}
        {(isAdminOrGerente || isTarifas) && (
          <div style={{ display: 'flex', gap: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', position: 'relative', flexDirection: 'column' }}>
              <button
                className="btn-secondary"
                onClick={() => handleRequestAction('create')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                title={isTarifas ? "Agregar Freelancer (Requiere Código)" : "Agregar nuevo usuario freelancer"}>
                <img src={imgAgregar} alt="Agregar" style={{ width: '20px', height: '20px' }} />
              </button>
              <span className='title-input'>Agregar</span>
            </div>
          </div>
        )}
      </div>

      {/* Main Table */}
      <div style={{
        background: 'rgba(188, 192, 215, 0.09)',
        border: '1px solid rgba(255, 255, 255, 0.12)',
        borderRadius: '16px',
        overflow: 'hidden',
        boxShadow: '0 4px 20px rgba(0,0,0,0.25)',
      }}>
        <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, textAlign: 'left', fontSize: '0.875rem' }}>
          <thead>
            <tr style={{ background: '#e8721726' }}>
              <th style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.84)', padding: '14px 16px', color: '#FFFFFF', fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', borderTopLeftRadius: '16px' }}>
                Usuario
              </th>
              <th onClick={() => handleSort('first_name')}
                style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.84)', padding: '14px 16px', color: '#FFFFFF', fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', cursor: 'pointer', userSelect: 'none', }}>
                Nombre / Email {getSortIndicator('first_name')}
              </th>
              <th style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.84)', padding: '14px 16px', color: '#FFFFFF', fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase' }}>
                Datos Empresa (Freelancer)
              </th>
              <th style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.84)', padding: '14px 16px', color: '#FFFFFF', fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase' }}>
                Comisiones
              </th>
              <th onClick={() => handleSort('status')}
                style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.84)', padding: '14px 16px', color: '#FFFFFF', fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', cursor: 'pointer', userSelect: 'none', }}>
                Estado {getSortIndicator('status')}
              </th>
              <th onClick={() => handleSort('date_creation')}
                style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.84)', padding: '14px 16px', color: '#FFFFFF', fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', cursor: 'pointer', userSelect: 'none', }}>
                Registro {getSortIndicator('date_creation')}
              </th>
              <th style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.84)', padding: '14px 16px', color: '#FFFFFF', fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', textAlign: 'center', borderTopRightRadius: '16px' }}>
                Acciones
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="7" style={{ padding: '40px', textAlign: 'center', color: '#b9c8ddff' }}>
                  <div className="spinner-border" style={{ margin: '0 auto 12px auto' }} />
                  <p style={{ margin: 0, fontSize: '0.875rem' }}>Cargando usuarios freelancer...</p>
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan="7" style={{ padding: '40px', textAlign: 'center', color: '#b9c8ddff' }}>
                  <span style={{ fontSize: '2rem', display: 'block', marginBottom: '8px' }}>👤</span>
                  <p style={{ margin: 0, fontSize: '1rem', fontWeight: 500, color: '#E2E8F0' }}>
                    No se encontraron usuarios
                  </p>
                  <p style={{ margin: '4px 0 0', fontSize: '0.8125rem' }}>
                    Intente ajustando los filtros de búsqueda o registre un nuevo freelancer.
                  </p>
                </td>
              </tr>
            ) : (
              users.map((item) => (
                <tr
                  key={item.id}
                  style={{
                    transition: 'background 0.2s',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(157, 175, 206, 0.17)')}
                  onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                >
                  {/* Avatar Initials */}
                  <td style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.51)', padding: '12px 16px' }}>
                    <div
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '50%',
                        backgroundColor: '#E87217',
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 700,
                        fontSize: '0.8125rem',
                        boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                      }}
                    >
                      {getInitials(item.first_name, item.last_name)}
                    </div>
                  </td>

                  {/* Name & Email */}
                  <td style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.51)', padding: '12px 16px' }}>
                    <div style={{ fontWeight: 600, color: '#FFFFFF', fontSize: '0.875rem' }}>
                      {item.full_name}
                    </div>
                    <div style={{ color: '#b9c8ddff', fontSize: '0.8125rem' }}>
                      {item.email}
                    </div>
                  </td>

                  {/* Freelancer Company Preview */}
                  <td style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.51)', padding: '12px 16px', position: 'relative' }}>
                    {item.freelancer ? (
                      <div>
                        <button
                          type="button"
                          onClick={() => setHoveredFreelancer(hoveredFreelancer === item.id ? null : item.id)}
                          style={{
                            background: 'rgba(59, 130, 246, 0.1)',
                            border: '1px solid rgba(59, 130, 246, 0.3)',
                            borderRadius: '6px',
                            padding: '4px 10px',
                            color: '#60A5FA',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <span>{item.freelancer.nombre}</span>
                        </button>
                        
                        {hoveredFreelancer === item.id && (
                          <div
                            style={{
                              position: 'absolute',
                              left: '16px',
                              top: '40px',
                              backgroundColor: '#001231eb',
                              border: '1px solid rgba(255, 255, 255, 0.08)',
                              borderRadius: '10px',
                              padding: '12px',
                              zIndex: 100,
                              boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
                              minWidth: '220px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '6px',
                              fontSize: '0.75rem',
                            }}
                          >
                            <div style={{ color: '#FFFFFF', fontWeight: 600, marginBottom: '4px' }}>{item.freelancer.nombre}</div>
                            {item.freelancer.rif && (
                              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: '#94A3B8' }}>RIF:</span>
                                <span style={{ color: '#E2E8F0' }}>{item.freelancer.rif}</span>
                              </div>
                            )}
                            {item.freelancer.telefono_1 && (
                              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: '#94A3B8' }}>Teléfono:</span>
                                <span style={{ color: '#E2E8F0' }}>{item.freelancer.telefono_1}</span>
                              </div>
                            )}
                            {item.freelancer.direccion && (
                              <div style={{ display: 'flex', flexDirection: 'column', marginTop: '4px' }}>
                                <span style={{ color: '#94A3B8' }}>Dirección:</span>
                                <span style={{ color: '#E2E8F0', marginTop: '2px' }}>{item.freelancer.direccion}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span style={{ color: '#94A3B8', fontSize: '0.8125rem' }}>N/A</span>
                    )}
                  </td>

                  {/* Commissions Preview */}
                  <td style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.51)', padding: '12px 16px', position: 'relative' }}>
                    <button
                      type="button"
                      onClick={() => setHoveredComisiones(hoveredComisiones === item.id ? null : item.id)}
                      style={{
                        background: 'rgba(232, 114, 23, 0.1)',
                        border: '1px solid rgba(232, 114, 23, 0.3)',
                        borderRadius: '6px',
                        padding: '4px 10px',
                        color: '#E87217',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <span>Ver %</span>
                    </button>

                    {hoveredComisiones === item.id && (
                      <div
                        style={{
                          position: 'absolute',
                          left: '16px',
                          top: '40px',
                          backgroundColor: '#001231eb',
                          border: '1px solid rgba(255, 255, 255, 0.08)',
                          borderRadius: '10px',
                          padding: '12px',
                          zIndex: 100,
                          boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
                          minWidth: '200px',
                          display: 'grid',
                          gridTemplateColumns: '1fr 1fr',
                          gap: '6px',
                          fontSize: '0.75rem',
                        }}
                      >
                        {Object.entries(item.comisiones || {}).map(([key, val]) => (
                          <div key={key} style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                            <span style={{ color: '#b9c8ddff', textTransform: 'capitalize' }}>{key}:</span>
                            <span style={{ color: '#E87217', fontWeight: 600 }}>{val}%</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </td>

                  {/* Status with Toggle */}
                  <td style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.51)', padding: '12px 16px' }}>
                    {isFreelancer ? (
                      item.status ? (
                        <Badge variant="success">Habilitado</Badge>
                      ) : (
                        <Badge variant="error">Deshabilitado</Badge>
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRequestAction('toggle', item)}
                        disabled={togglingId === item.id}
                        title={isTarifas ? "Cambiar estado (Requiere Código)" : "Haga click para cambiar el estado"}
                        style={{
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          padding: 0,
                          opacity: togglingId === item.id ? 0.5 : 1,
                        }}
                      >
                        {item.status ? (
                          <Badge variant="success">Habilitado</Badge>
                        ) : (
                          <Badge variant="error">Deshabilitado</Badge>
                        )}
                      </button>
                    )}
                  </td>

                  {/* Date Creation */}
                  <td style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.51)', padding: '12px 16px', color: '#b9c8ddff', fontSize: '0.8125rem' }}>
                    {item.date_creation ? item.date_creation.split(' ')[0] : '—'}
                  </td>

                  {/* Actions */}
                  <td style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.51)', padding: '12px 16px', textAlign: 'center' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      {/* Copy Link Button */}
                      <button
                        type="button"
                        onClick={() => handleCopyLink(item)}
                        title="Copiar enlace de métodos de pago"
                        style={{
                          background: 'rgba(37, 99, 235, 0.1)',
                          border: '1px solid rgba(37, 99, 235, 0.3)',
                          borderRadius: '8px',
                          padding: '6px 10px',
                          color: '#60A5FA',
                          fontSize: '0.8125rem',
                          cursor: 'pointer',
                          transition: 'all 0.2s',
                        }}
                      >
                        Enlace
                      </button>

                      {(isAdminOrGerente || isTarifas) && (
                        <button
                          type="button"
                          onClick={() => handleRequestAction('edit', item)}
                          title={isTarifas ? "Editar freelancer (Requiere Código)" : "Editar freelancer"}
                          style={{
                            background: 'rgba(255, 255, 255, 0.05)',
                            border: '1px solid rgba(255, 255, 255, 0.15)',
                            borderRadius: '8px',
                            padding: '6px 10px',
                            color: '#F8FAFC',
                            fontSize: '0.8125rem',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                          }}
                        >
                          Editar
                        </button>
                      )}

                      {/* Delete Button */}
                      {isAdminOrGerente && (
                        <button
                          type="button"
                          onClick={() => handlePromptDelete(item)}
                          title="Eliminar freelancer"
                          style={{
                            background: 'rgba(239, 68, 68, 0.1)',
                            border: '1px solid rgba(239, 68, 68, 0.3)',
                            borderRadius: '8px',
                            padding: '6px 10px',
                            color: '#F87171',
                            fontSize: '0.8125rem',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                          }}
                        >
                          Eliminar
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {/* Pagination */}
        {total > 0 && (
          <div
            style={{
              padding: '16px 20px',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              borderTop: '1px solid rgba(255, 255, 255, 0.08)',
              fontSize: '0.8125rem',
              color: '#94A3B8',
            }}
          >
            <Pagination page={page} lastPage={lastPage} setPage={setPage} />
          </div>
        )}
      </div>

      {/* User Create/Edit Modal */}
      <UserFreelancerModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveSuccess}
        userToEdit={userToEdit}
      />

      {/* Delete Confirmation Modal */}
      <DeleteConfirmationModal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        isDeleting={isDeleting}
        error={deleteError}
        title="Confirmar Eliminación"
        subtitle="Esta acción intentará remover al freelancer y su usuario asociado"
        content={
          <p style={{ color: '#F8FAFC', fontSize: '0.875rem', lineHeight: '1.5', margin: 0 }}>
            ¿Está seguro de que desea eliminar a <strong style={{ color: '#FFFFFF' }}>{deleteTarget?.full_name}</strong> (<span style={{ color: '#E87217' }}>{deleteTarget?.freelancer?.nombre}</span>)?
          </p>
        }
        confirmText="Eliminar Freelancer"
      />

      {/* Links & Export Modal */}
      {linksModalUser && (
        <Modal
          isOpen={true}
          onClose={() => setLinksModalUser(null)}
          title="Links y Exportación de Métodos de Pago"
          width="700px"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '10px 0' }}>

            {/* Banner superior para Exportar Todos */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 18px',
                background: 'linear-gradient(90deg, rgba(232, 114, 23, 0.15), rgba(37, 99, 235, 0.15))',
                borderRadius: '10px',
                border: '1px solid rgba(232, 114, 23, 0.35)',
              }}
            >
              <div>
                <span style={{ fontSize: '0.875rem', fontWeight: 700, color: '#F8FAFC', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <img src={imgStar} alt="" style={{ width: '15px', height: '15px', objectFit: 'contain' }} />
                  <span>Documento Completo de Cuentas ({linksModalUser.full_name || linksModalUser.first_name})</span>
                </span>
                <span style={{ fontSize: '0.75rem', color: '#94A3B8', display: 'block', marginTop: '2px' }}>
                  Incluye todos los métodos asignados (Divisas y Bolívares) en una sola vista membretada
                </span>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => {
                    setExportModalCategory('todos');
                    setExportModalUser(linksModalUser);
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    background: '#E87217',
                    border: 'none',
                    borderRadius: '6px',
                    color: '#FFFFFF',
                    fontSize: '0.8125rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                  <span>Ver / Exportar</span>
                </button>
              </div>
            </div>

            {/* Fila Divisas */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', background: 'rgba(15, 23, 42, 0.4)', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxWidth: '380px' }}>
                <span style={{ fontSize: '0.8125rem', color: '#94A3B8', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <img src={imgDivisas} alt="" style={{ width: '15px', height: '15px', objectFit: 'contain' }} />
                  <span>Divisas:</span>
                </span>
                <span style={{ fontSize: '0.8125rem', color: '#60A5FA', wordBreak: 'break-all' }}>
                  https://cotizador.plandeviaje.com.ve/metodo-de-pago/{linksModalUser.id}/divisas
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => copySpecificLink(`https://cotizador.plandeviaje.com.ve/metodo-de-pago/${linksModalUser.id}/divisas`)}
                  style={{ background: 'rgba(255, 255, 255, 0.1)', border: 'none', borderRadius: '6px', padding: '6px 9px', cursor: 'pointer', color: '#F8FAFC', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  title="Copiar Enlace"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                  <span>Link</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportModalCategory('divisas');
                    setExportModalUser(linksModalUser);
                  }}
                  style={{ background: 'rgba(232, 114, 23, 0.2)', border: '1px solid #E87217', borderRadius: '6px', padding: '6px 9px', cursor: 'pointer', color: '#FB923C', fontSize: '0.75rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  title="Generar PDF"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                  </svg>
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportModalCategory('divisas');
                    setExportModalUser(linksModalUser);
                  }}
                  style={{ background: '#2563EB', border: 'none', borderRadius: '6px', padding: '6px 9px', cursor: 'pointer', color: '#FFFFFF', fontSize: '0.75rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  title="Descargar Imagen"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <polyline points="21 15 16 10 5 21" />
                  </svg>
                  <span>Imagen</span>
                </button>
              </div>
            </div>

            {/* Fila Bolivares */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', background: 'rgba(15, 23, 42, 0.4)', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxWidth: '380px' }}>
                <span style={{ fontSize: '0.8125rem', color: '#94A3B8', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <img src={imgBanco} alt="" style={{ width: '15px', height: '15px', objectFit: 'contain' }} />
                  <span>Bolivares:</span>
                </span>
                <span style={{ fontSize: '0.8125rem', color: '#60A5FA', wordBreak: 'break-all' }}>
                  https://cotizador.plandeviaje.com.ve/metodo-de-pago/{linksModalUser.id}/bolivares
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => copySpecificLink(`https://cotizador.plandeviaje.com.ve/metodo-de-pago/${linksModalUser.id}/bolivares`)}
                  style={{ background: 'rgba(255, 255, 255, 0.1)', border: 'none', borderRadius: '6px', padding: '6px 9px', cursor: 'pointer', color: '#F8FAFC', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  title="Copiar Enlace"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                  <span>Link</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportModalCategory('bolivares');
                    setExportModalUser(linksModalUser);
                  }}
                  style={{ background: 'rgba(232, 114, 23, 0.2)', border: '1px solid #E87217', borderRadius: '6px', padding: '6px 9px', cursor: 'pointer', color: '#FB923C', fontSize: '0.75rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  title="Generar PDF"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                  </svg>
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportModalCategory('bolivares');
                    setExportModalUser(linksModalUser);
                  }}
                  style={{ background: '#2563EB', border: 'none', borderRadius: '6px', padding: '6px 9px', cursor: 'pointer', color: '#FFFFFF', fontSize: '0.75rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  title="Descargar Imagen"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <polyline points="21 15 16 10 5 21" />
                  </svg>
                  <span>Imagen</span>
                </button>
              </div>
            </div>

            {/* Fila Bolivares Provisional */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', background: 'rgba(15, 23, 42, 0.4)', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxWidth: '380px' }}>
                <span style={{ fontSize: '0.8125rem', color: '#94A3B8', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FACC15" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                  </svg>
                  <span>Bolivares Provisional:</span>
                </span>
                <span style={{ fontSize: '0.8125rem', color: '#60A5FA', wordBreak: 'break-all' }}>
                  https://cotizador.plandeviaje.com.ve/metodo-de-pago/{linksModalUser.id}/bolivares/provisional
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => copySpecificLink(`https://cotizador.plandeviaje.com.ve/metodo-de-pago/${linksModalUser.id}/bolivares/provisional`)}
                  style={{ background: 'rgba(255, 255, 255, 0.1)', border: 'none', borderRadius: '6px', padding: '6px 9px', cursor: 'pointer', color: '#F8FAFC', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  title="Copiar Enlace"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                  <span>Link</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportModalCategory('provisional');
                    setExportModalUser(linksModalUser);
                  }}
                  style={{ background: 'rgba(232, 114, 23, 0.2)', border: '1px solid #E87217', borderRadius: '6px', padding: '6px 9px', cursor: 'pointer', color: '#FB923C', fontSize: '0.75rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  title="Generar PDF"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                  </svg>
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportModalCategory('provisional');
                    setExportModalUser(linksModalUser);
                  }}
                  style={{ background: '#2563EB', border: 'none', borderRadius: '6px', padding: '6px 9px', cursor: 'pointer', color: '#FFFFFF', fontSize: '0.75rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  title="Descargar Imagen"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <polyline points="21 15 16 10 5 21" />
                  </svg>
                  <span>Imagen</span>
                </button>
              </div>
            </div>

          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
            <button type="button" className="btn-form-cancel" onClick={() => setLinksModalUser(null)}>
              Cerrar
            </button>
          </div>
        </Modal>
      )}

      {/* Modal de exportación de métodos de pago (PDF, Imagen, WhatsApp) */}
      <MetodosPagoExportModal
        isOpen={!!exportModalUser}
        onClose={() => setExportModalUser(null)}
        user={exportModalUser}
        initialCategory={exportModalCategory}
      />

      {/* Modal de Código de Autorización para Tarifas */}
      <Modal
        isOpen={authModal.isOpen}
        onClose={() => setAuthModal((prev) => ({ ...prev, isOpen: false, code: '', error: '' }))}
        title="Autorización Requerida"
        width="440px"
      >
        <form onSubmit={handleConfirmAuthCode} style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '8px' }}>
          <p style={{ color: '#E2E8F0', fontSize: '0.875rem', margin: 0 }}>
            Para{' '}
            <strong style={{ color: '#E87217' }}>
              {authModal.action === 'create' && 'agregar un nuevo freelancer'}
              {authModal.action === 'edit' && `editar a ${authModal.targetUser?.first_name || 'este freelancer'}`}
              {authModal.action === 'toggle' && `${authModal.targetUser?.status ? 'inhabilitar' : 'habilitar'} a ${authModal.targetUser?.first_name || 'este freelancer'}`}
            </strong>
            , ingrese el código de autorización diario o clave administrativa:
          </p>

          <div>
            <label style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 500, color: '#94A3B8', marginBottom: '6px' }}>
              Código de Autorización
            </label>
            <input
              type="password"
              className="erp-input"
              style={{ width: '100%', height: '40px', fontSize: '1rem', letterSpacing: '2px', textAlign: 'center' }}
              value={authModal.code}
              onChange={(e) => setAuthModal((prev) => ({ ...prev, code: e.target.value, error: '' }))}
              placeholder="••••••••"
              autoFocus
            />
            {authModal.error && (
              <span style={{ fontSize: '0.78rem', color: '#EF4444', marginTop: '6px', display: 'block' }}>
                {authModal.error}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '8px' }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setAuthModal((prev) => ({ ...prev, isOpen: false, code: '', error: '' }))}
              style={{ padding: '8px 16px', fontSize: '0.85rem' }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={authModal.loading}
              style={{ padding: '8px 20px', fontSize: '0.85rem' }}
            >
              {authModal.loading ? 'Verificando...' : 'Confirmar'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
