import React, { useState, useRef, useEffect, useMemo } from 'react';
import calendarioIcon from '../../../assets/calendario-01.svg';

const MESES_ES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function formatDateToLabel(dateStr) {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const day = parts[2].padStart(2, '0');
  const monthIdx = parseInt(parts[1], 10) - 1;
  const monthName = MESES_ES[monthIdx] || parts[1];
  return `${day} • ${monthName}`;
}

function toIsoDate(d) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Calcula dinámicamente las últimas 6 semanas cerradas
 * siguiendo el ciclo semanal de Viernes a Jueves (orden cronológico descendente).
 */
export function getLastSixWeeks(referenceDate = new Date()) {
  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const dayOfWeek = today.getDay(); // 0 = Dom ... 5 = Vie, 6 = Sáb
  const daysSinceFriday = (dayOfWeek - 5 + 7) % 7;

  // Inicio del ciclo actual (viernes más reciente o hoy si es viernes)
  const currentCycleStart = new Date(today);
  currentCycleStart.setDate(today.getDate() - daysSinceFriday);

  // Última semana cerrada: viernes anterior hasta el jueves previo al ciclo actual
  const latestWeekStart = new Date(currentCycleStart);
  latestWeekStart.setDate(currentCycleStart.getDate() - 7);

  const weeks = [];
  for (let i = 0; i < 6; i++) {
    const startD = new Date(latestWeekStart);
    startD.setDate(latestWeekStart.getDate() - i * 7);

    const endD = new Date(startD);
    endD.setDate(startD.getDate() + 6); // Jueves

    const startDateStr = toIsoDate(startD);
    const endDateStr = toIsoDate(endD);
    const startLbl = formatDateToLabel(startDateStr);
    const endLbl = formatDateToLabel(endDateStr);

    weeks.push({
      label: `${startLbl} | ${endLbl}`,
      start: startLbl,
      end: endLbl,
      startDate: startDateStr,
      endDate: endDateStr,
    });
  }

  return weeks;
}

export default function DateFilterPill({ 
  label, 
  start, 
  end,
  startDate,
  endDate,
  onSelectRange,
  onClick 
}) {
  const quickWeeks = useMemo(() => getLastSixWeeks(), []);
  const defaultWeek = quickWeeks[0];

  const effectiveLabel = label || defaultWeek.label;
  const effectiveStartDate = startDate || defaultWeek.startDate;
  const effectiveEndDate = endDate || defaultWeek.endDate;

  const [isOpen, setIsOpen] = useState(false);
  const [customStart, setCustomStart] = useState(effectiveStartDate);
  const [customEnd, setCustomEnd] = useState(effectiveEndDate);
  const containerRef = useRef(null);

  let displayStart = start;
  let displayEnd = end;

  if (!displayStart || !displayEnd) {
    if (effectiveLabel && effectiveLabel.includes('|')) {
      const parts = effectiveLabel.split('|');
      displayStart = parts[0]?.trim() || defaultWeek.start;
      displayEnd = parts[1]?.trim() || defaultWeek.end;
    } else {
      displayStart = effectiveLabel || defaultWeek.start;
      displayEnd = "";
    }
  }

  // Cerrar al hacer clic fuera
  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Actualizar valores de inputs cuando cambian las props
  useEffect(() => {
    if (startDate) setCustomStart(startDate);
    if (endDate) setCustomEnd(endDate);
  }, [startDate, endDate]);

  const handleToggle = (e) => {
    e.stopPropagation();
    setIsOpen(!isOpen);
    if (onClick) onClick(e);
  };

  const handleSelectQuickWeek = (week) => {
    if (onSelectRange) {
      onSelectRange(week.startDate, week.endDate, week.label);
    }
    setIsOpen(false);
  };

  const handleApplyCustom = (e) => {
    e.preventDefault();
    if (!customStart || !customEnd) return;

    const startLbl = formatDateToLabel(customStart);
    const endLbl = formatDateToLabel(customEnd);
    const rangeLbl = `${startLbl} | ${endLbl}`;

    if (onSelectRange) {
      onSelectRange(customStart, customEnd, rangeLbl);
    }
    setIsOpen(false);
  };

  // Al cambiar la fecha "Desde", sugerir automáticamente la fecha "Hasta" (Viernes a Jueves: +6 días)
  const handleStartChange = (e) => {
    const newStart = e.target.value;
    setCustomStart(newStart);
    if (newStart) {
      const d = new Date(newStart + 'T00:00:00');
      d.setDate(d.getDate() + 6); // +6 días corresponde a jueves
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      setCustomEnd(`${yyyy}-${mm}-${dd}`);
    }
  };

  return (
    <div ref={containerRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        className="dash-date-pill"
        onClick={handleToggle}
        title="Haga clic para elegir semana (Viernes a Jueves)"
      >
        <span>{displayStart}</span>
        {displayEnd && <span className="sep">|</span>}
        {displayEnd && <span>{displayEnd}</span>}
        <span style={{ fontSize: '0.62rem', opacity: 0.7, marginLeft: '3px' }}>
          {isOpen ? '▲' : '▼'}
        </span>
      </button>

      {/* Popover desplegable */}
      {isOpen && (
        <div className="dash-date-popover" onClick={(e) => e.stopPropagation()}>
          <div className="dash-date-popover-header">
            <span className="dash-date-popover-title" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <img src={calendarioIcon} alt="" style={{ width: '16px', height: '16px', objectFit: 'contain' }} />
              <span>Elegir Semana</span>
            </span>
            <button 
              type="button" 
              className="dash-date-popover-close"
              onClick={() => setIsOpen(false)}
            >
              ✕
            </button>
          </div>

          <span className="dash-date-popover-hint">
            Ciclo semanal: Viernes a Jueves (Cierre semanal)
          </span>

          {/* Lista de semanas rápidas */}
          <div className="dash-date-quick-list">
            {quickWeeks.map((w, idx) => {
              const isCurrent = effectiveLabel.includes(w.start) && effectiveLabel.includes(w.end);
              return (
                <button
                  key={idx}
                  type="button"
                  className={`dash-date-quick-btn ${isCurrent ? 'active' : ''}`}
                  onClick={() => handleSelectQuickWeek(w)}
                >
                  <span style={{ fontWeight: isCurrent ? '700' : '500' }}>
                    {w.label}
                  </span>
                  <span style={{ fontSize: '0.68rem', opacity: 0.65 }}>
                    {isCurrent ? '✓ Actual' : 'Seleccionar'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Rango Personalizado */}
          <form className="dash-date-custom-section" onSubmit={handleApplyCustom}>
            <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: '600' }}>
              Fechas personalizadas:
            </div>
            <div className="dash-date-inputs-row">
              <div className="dash-date-input-group">
                <label>Desde (Viernes):</label>
                <input 
                  type="date" 
                  value={customStart} 
                  onChange={handleStartChange}
                  required 
                />
              </div>
              <div className="dash-date-input-group">
                <label>Hasta (Jueves / Vie):</label>
                <input 
                  type="date" 
                  value={customEnd} 
                  onChange={(e) => setCustomEnd(e.target.value)}
                  required 
                />
              </div>
            </div>
            <button type="submit" className="dash-date-apply-btn">
              Aplicar Rango
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
