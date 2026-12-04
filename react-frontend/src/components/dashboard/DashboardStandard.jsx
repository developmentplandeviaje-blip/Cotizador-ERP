import React, { useState, useEffect } from 'react';
import axios from 'axios';
import './styles/dashboard.css';
import DateFilterPill, { getLastSixWeeks } from './components/DateFilterPill';
import UserProfileCard from './components/UserProfileCard';
import SpeedAnualCard from './components/SpeedAnualCard';
import TopVentasBarList from './components/TopVentasBarList';
import TrimestralChart from './components/TrimestralChart';
import ActivityFeedCard from './components/ActivityFeedCard';

export default function DashboardStandard({ user, onNavigate, onUserChange }) {
  const userLevel = (user?.level || '').trim().toLowerCase();
  const isFreelancer = userLevel === 'freelancer' || Boolean(user?.id_freelancer);
  const defaultWeek = getLastSixWeeks()[0];

  const [data, setData] = useState({
    rangoFecha: defaultWeek.label,
    startLabel: defaultWeek.start,
    endLabel: defaultWeek.end,
    startDate: defaultWeek.startDate,
    endDate: defaultWeek.endDate,
    topVentas: [],
    speed: null,
    trimestral: null,
    fichasRecientes: [],
    loading: true
  });

  const fetchDashboardData = async (start, end, label) => {
    setData(prev => ({ 
      ...prev, 
      loading: true,
      ...(start && end ? { startDate: start, endDate: end } : {}),
      ...(label ? { rangoFecha: label } : {})
    }));
    try {
      let url = '/v1/dashboard/top-ventas';
      if (start && end) {
        url += `?fecha_inicio=${start}&fecha_fin=${end}`;
      }
      const res = await axios.get(url);
      if (res.data && res.data.success) {
        setData({
          rangoFecha: res.data.rango_fecha || label || defaultWeek.label,
          startLabel: res.data.start_label || defaultWeek.start,
          endLabel: res.data.end_label || defaultWeek.end,
          startDate: res.data.fecha_inicio || start || defaultWeek.startDate,
          endDate: res.data.fecha_fin || end || defaultWeek.endDate,
          topVentas: res.data.top_ventas || [],
          speed: res.data.speed || null,
          trimestral: res.data.trimestral || null,
          fichasRecientes: res.data.fichas_recientes || [],
          loading: false
        });
      }
    } catch (err) {
      console.error('Error fetching dashboard standard data:', err);
      setData(prev => ({ ...prev, loading: false }));
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [user?.id]);

  const handleViewItem = (item) => {
    const scope = item.scope || (isFreelancer ? 'freelancer' : (user?.id_aliado ? 'aliados' : 'agencia'));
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
    <div className="dashboard-root" style={{ padding: '0 16px 12px 16px', minHeight: 'calc(100vh - 90px)' }}>
      <div className="dashboard-glass-container" style={{ padding: '20px 24px', gap: '14px' }}>
        {isFreelancer ? (
          /* ================= FREELANCER LAYOUT (Image 2) =================
             Left: Estadísticas Trimestral (full height)
             Right Top: Speed Semanal/Mensual/Anual + User Profile Card (side-by-side)
             Right Bottom: Activity Feed Card
          */
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(500px, 1.45fr) minmax(420px, 1fr)',
              gap: '22px',
              alignItems: 'stretch',
              width: '100%',
              flex: 1,
            }}
          >
            {/* Left Column: Full-height TrimestralChart */}
            <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
              <TrimestralChart
                trimestralData={data.trimestral}
                loading={data.loading}
              />
            </div>

            {/* Right Column: Speed + Profile on top, Activity Feed below */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', height: '100%' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '16px',
                  alignItems: 'stretch',
                }}
              >
                <SpeedAnualCard
                  speedData={data.speed}
                  loading={data.loading}
                  moneda="USD"
                />
                <UserProfileCard
                  user={user}
                  onUserChange={onUserChange}
                  variant="vertical"
                />
              </div>

              <div style={{ flex: 1 }}>
                <ActivityFeedCard
                  items={data.fichasRecientes}
                  loading={data.loading}
                  onViewItem={handleViewItem}
                  maxItems={7}
                  minItems={5}
                />
              </div>
            </div>
          </div>
        ) : (
          /* ================= NON-ADMIN / NON-FREELANCER LAYOUT (Image 1) =================
             Left Top: [DateFilterPill + "Top De Ventas"] on left, SpeedAnualCard on right
             Left Middle: TopVentasBarList (horizontal ranked bars)
             Left Bottom: Estadísticas Trimestral
             Right Top: UserProfileCard (vertical)
             Right Bottom: ActivityFeedCard
          */
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(580px, 1.85fr) minmax(330px, 1fr)',
              gap: '22px',
              alignItems: 'stretch',
              width: '100%',
              flex: 1,
            }}
          >
            {/* Left Workspace */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', height: '100%' }}>
              {/* Top Row of Left Workspace */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-end',
                  gap: '16px',
                  flexWrap: 'wrap',
                }}
              >
                {/* Date Pill + Top De Ventas title */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap', paddingBottom: '4px' }}>
                  <DateFilterPill
                    label={data.rangoFecha}
                    start={data.startLabel}
                    end={data.endLabel}
                    startDate={data.startDate}
                    endDate={data.endDate}
                    onSelectRange={(start, end, label) => fetchDashboardData(start, end, label)}
                  />
                  <span style={{ fontSize: '1.3rem', color: '#ffffff', letterSpacing: '0.2px' }}>
                    <span style={{ fontWeight: 400 }}>Top De </span>
                    <strong style={{ fontWeight: 800 }}>Ventas</strong>
                  </span>
                </div>

                {/* Speed Card */}
                <div style={{ minWidth: '205px' }}>
                  <SpeedAnualCard
                    speedData={data.speed}
                    loading={data.loading}
                    moneda="USD"
                    compact={true}
                  />
                </div>
              </div>

              {/* Horizontal Ranked Bars Card */}
              <TopVentasBarList
                items={data.topVentas}
                loading={data.loading}
                hideTitle={true}
              />

              {/* Estadísticas Trimestral */}
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                <TrimestralChart
                  trimestralData={data.trimestral}
                  loading={data.loading}
                  compact={true}
                />
              </div>
            </div>

            {/* Right Column */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', height: '100%' }}>
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <div style={{ width: '100%', maxWidth: '240px' }}>
                  <UserProfileCard
                    user={user}
                    onUserChange={onUserChange}
                    variant="vertical"
                    compact={true}
                  />
                </div>
              </div>

              <div style={{ flex: 1 }}>
                <ActivityFeedCard
                  items={data.fichasRecientes}
                  loading={data.loading}
                  onViewItem={handleViewItem}
                  maxItems={6}
                  minItems={4}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
