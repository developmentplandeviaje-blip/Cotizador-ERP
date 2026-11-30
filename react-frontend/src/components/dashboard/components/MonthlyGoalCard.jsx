import React, { useState } from 'react';

export default function MonthlyGoalCard({ 
  speedData, 
  meta, 
  totalRecibido, 
  moneda = "USD",
  initialView = 0 // 0: Semanal, 1: Mensual
}) {
  const [activeIndex, setActiveIndex] = useState(initialView);

  const semanalMeta = speedData?.semanal?.formatted_meta || "5,000.00";
  const semanalTotal = speedData?.semanal?.formatted_total || "0.00";

  const mensualMeta = speedData?.mensual?.formatted_meta || meta || "22,500.00";
  const mensualTotal = speedData?.mensual?.formatted_total || totalRecibido || "0.00";

  const pages = [
    {
      key: 'semanal',
      label: 'semanal',
      title: 'Meta semanal',
      meta: semanalMeta,
      total: semanalTotal
    },
    {
      key: 'mensual',
      label: 'mensual',
      title: 'Meta mensual',
      meta: mensualMeta,
      total: mensualTotal
    }
  ];

  const current = pages[activeIndex] || pages[0];

  return (
    <div 
      className="dash-card" 
      style={{ 
        padding: '16px 28px', 
        display: 'flex', 
        flexDirection: 'column', 
        alignItems: 'center', 
        textAlign: 'center',
        minWidth: '240px'
      }}
    >
      {/* Header Meta */}
      <span style={{ fontSize: '0.85rem', fontWeight: '600', color: 'rgba(255, 255, 255, 0.9)' }}>
        Meta
      </span>
      <span 
        onClick={() => setActiveIndex(prev => (prev === 0 ? 1 : 0))}
        style={{ 
          fontSize: '0.72rem', 
          color: 'rgba(255, 255, 255, 0.65)', 
          marginTop: '-2px', 
          marginBottom: '8px',
          cursor: 'pointer',
          userSelect: 'none'
        }}
        title="Alternar entre semanal y mensual"
      >
        ({current.label})
      </span>

      {/* Glowing Neon Badge */}
      <div 
        className="dash-glow-badge-orange" 
        style={{ 
          marginBottom: '14px', 
          transition: 'all 0.3s ease',
          cursor: 'pointer' 
        }}
        onClick={() => setActiveIndex(prev => (prev === 0 ? 1 : 0))}
        title="Clic para alternar meta semanal / mensual"
      >
        {moneda} {current.meta}
      </div>

      {/* Total recibido */}
      <span style={{ fontSize: '0.78rem', color: 'rgba(255, 255, 255, 0.7)', fontWeight: '500', marginBottom: '4px' }}>
        Total recibido
      </span>
      <span style={{ fontSize: '1.25rem', fontWeight: '800', color: '#ffffff', letterSpacing: '0.3px', transition: 'all 0.3s ease' }}>
        {moneda} {current.total}
      </span>

      {/* Pagination Dots (0: Semanal primero, 1: Mensual después) */}
      <div 
        className="dash-dots" 
        style={{ 
          marginTop: '10px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}
      >
        {pages.map((p, idx) => {
          const isSelected = activeIndex === idx;
          return (
            <button
              key={p.key}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`dash-dot ${isSelected ? 'active-orange' : ''}`}
              style={{
                background: isSelected ? '#ff7300' : 'rgba(255, 255, 255, 0.28)',
                boxShadow: isSelected ? '0 0 10px rgba(255, 115, 0, 0.85)' : 'none',
                width: isSelected ? '10px' : '8px',
                height: isSelected ? '10px' : '8px',
                borderRadius: '50%',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                transition: 'all 0.25s ease',
                outline: 'none'
              }}
              title={p.title}
            />
          );
        })}
      </div>
    </div>
  );
}
