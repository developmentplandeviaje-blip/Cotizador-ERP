import React, { useState, useMemo, useRef, useEffect } from 'react';

/**
 * Calculates a clean, human-friendly Y-axis scale and tick set
 * based on the maximum data value.
 */
function getNiceScale(maxVal) {
  if (!maxVal || maxVal <= 0) {
    return { maxTick: 5, yTicks: [5, 4, 3, 2, 1, 0] };
  }
  if (maxVal <= 5) {
    return { maxTick: 5, yTicks: [5, 4, 3, 2, 1, 0] };
  }
  if (maxVal <= 10) {
    return { maxTick: 10, yTicks: [10, 8, 6, 4, 2, 0] };
  }
  if (maxVal <= 20) {
    return { maxTick: 20, yTicks: [20, 15, 10, 5, 0] };
  }
  if (maxVal <= 30) {
    return { maxTick: 30, yTicks: [30, 25, 20, 15, 10, 5, 0] };
  }
  if (maxVal <= 50) {
    return { maxTick: 50, yTicks: [50, 40, 30, 20, 10, 0] };
  }
  if (maxVal <= 100) {
    return { maxTick: 100, yTicks: [100, 80, 60, 40, 20, 0] };
  }
  if (maxVal <= 200) {
    return { maxTick: 200, yTicks: [200, 150, 100, 50, 0] };
  }
  if (maxVal <= 300) {
    return { maxTick: 300, yTicks: [300, 250, 200, 150, 100, 50, 0] };
  }
  if (maxVal <= 500) {
    return { maxTick: 500, yTicks: [500, 400, 300, 200, 100, 0] };
  }
  if (maxVal <= 1000) {
    return { maxTick: 1000, yTicks: [1000, 800, 600, 400, 200, 0] };
  }

  // Dynamic scale for values > 1000
  const magnitude = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const ratio = maxVal / magnitude;
  let step = magnitude;
  if (ratio <= 2) step = 0.5 * magnitude;
  else if (ratio <= 5) step = 1 * magnitude;
  else step = 2 * magnitude;

  const ceilMax = Math.ceil(maxVal / step) * step;
  const ticks = [];
  for (let t = ceilMax; t >= 0; t -= step) {
    ticks.push(Math.round(t));
  }
  return { maxTick: ceilMax, yTicks: ticks };
}

/**
 * Returns clean Spanish abbreviation for month names
 */
function getShortMonth(monthName = '') {
  if (!monthName) return '';
  const clean = monthName.trim().toLowerCase();
  const map = {
    'enero': 'Ene',
    'febrero': 'Feb',
    'marzo': 'Mar',
    'abril': 'Abr',
    'mayo': 'May',
    'junio': 'Jun',
    'julio': 'Jul',
    'agosto': 'Ago',
    'septiembre': 'Sep',
    'setiembre': 'Sep',
    'octubre': 'Oct',
    'noviembre': 'Nov',
    'diciembre': 'Dic'
  };
  return map[clean] || (monthName.length > 4 ? monthName.slice(0, 3) : monthName);
}

export default function TrimestralChart({
  trimestralData,
  loading = false,
  minHeight = '260px',
  compact = false
}) {
  // 'ventas' | 'cotizaciones'
  const [activeSeries, setActiveSeries] = useState('ventas');
  const [selectedMonthIdx, setSelectedMonthIdx] = useState(2); // 0: M-2, 1: M-1, 2: Current

  // Responsive width detection to abbreviate month labels when card is narrow
  const chartWrapperRef = useRef(null);
  const [isNarrow, setIsNarrow] = useState(false);

  useEffect(() => {
    if (!chartWrapperRef.current) return;
    const checkWidth = (w) => {
      setIsNarrow(w < 490);
    };

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect) {
          checkWidth(entry.contentRect.width);
        }
      }
    });

    ro.observe(chartWrapperRef.current);
    checkWidth(chartWrapperRef.current.offsetWidth);

    return () => ro.disconnect();
  }, []);

  // Default fallback data if backend is still loading
  const defaultData = useMemo(() => ({
    meses: [
      { mes: "Septiembre", ventas: 225, cotizaciones: 326 },
      { mes: "Octubre", ventas: 261, cotizaciones: 360 },
      { mes: "Noviembre", ventas: 137, cotizaciones: 183 }
    ],
    ventas: {
      rendimiento: "137 VENTAS",
      variabilidad: "-47,51%",
      actual: 137,
      anterior: 261
    },
    cotizaciones: {
      rendimiento: "183 COTIZACIONES",
      variabilidad: "-49,17%",
      actual: 183,
      anterior: 360
    }
  }), []);

  const data = trimestralData || defaultData;
  const meses = data.meses && data.meses.length === 3 ? data.meses : defaultData.meses;

  // Active series stats
  const activeStats = activeSeries === 'ventas' 
    ? (data.ventas || defaultData.ventas)
    : (data.cotizaciones || defaultData.cotizaciones);

  // Values for the 3 months
  const v0 = Number(meses[0]?.ventas ?? 0);
  const v1 = Number(meses[1]?.ventas ?? 0);
  const v2 = Number(meses[2]?.ventas ?? 0);

  const c0 = Number(meses[0]?.cotizaciones ?? 0);
  const c1 = Number(meses[1]?.cotizaciones ?? 0);
  const c2 = Number(meses[2]?.cotizaciones ?? 0);

  // Dynamic scale calculation based on actual data
  const { maxTick, yTicks } = useMemo(() => {
    const highestVal = Math.max(v0, v1, v2, c0, c1, c2, 0);
    return getNiceScale(highestVal);
  }, [v0, v1, v2, c0, c1, c2]);

  // Coordinate mapping for SVG (540x228)
  // X range: 46 (start) to 525 (end)
  // Peaks at: x0=140 (M-2, 25.93%), x1=285 (M-1, 52.78%), x2=430 (Current, 79.63%)
  // Y range: 32 (val=maxTick) to 218 (val=0)
  const yTop = 32;
  const yBottom = 218;
  const plotHeight = yBottom - yTop; // 186px

  const getY = (val) => {
    const clamped = Math.max(0, Math.min(maxTick, val));
    return yBottom - (clamped / maxTick) * plotHeight;
  };

  const computeWavePaths = (val0, val1, val2) => {
    const y1 = getY(val0);
    const y2 = getY(val1);
    const y3 = getY(val2);

    const x0 = 46;
    const y0 = Math.min(yBottom, y1 + (yBottom - y1) * 0.35);

    const x1 = 140;
    const x12 = 212.5;
    const valley12 = Math.max(y1, y2) + (yBottom - Math.max(y1, y2)) * 0.45;
    const y12 = Math.min(yBottom, valley12);

    const x2 = 285;
    const x23 = 357.5;
    const valley23 = Math.max(y2, y3) + (yBottom - Math.max(y2, y3)) * 0.45;
    const y23 = Math.min(yBottom, valley23);

    const x3 = 430;
    const x4 = 525;
    const y4 = Math.min(yBottom, y3 + (yBottom - y3) * 0.38);

    const lineD = `
      M ${x0} ${y0}
      C ${x0 + 40} ${y0}, ${x1 - 40} ${y1}, ${x1} ${y1}
      C ${x1 + 35} ${y1}, ${x12 - 35} ${y12}, ${x12} ${y12}
      C ${x12 + 35} ${y12}, ${x2 - 35} ${y2}, ${x2} ${y2}
      C ${x2 + 35} ${y2}, ${x23 - 35} ${y23}, ${x23} ${y23}
      C ${x23 + 35} ${y23}, ${x3 - 35} ${y3}, ${x3} ${y3}
      C ${x3 + 40} ${y3}, ${x4 - 30} ${y4}, ${x4} ${y4}
    `;

    const areaD = `
      M ${x0} ${yBottom}
      L ${x0} ${y0}
      C ${x0 + 40} ${y0}, ${x1 - 40} ${y1}, ${x1} ${y1}
      C ${x1 + 35} ${y1}, ${x12 - 35} ${y12}, ${x12} ${y12}
      C ${x12 + 35} ${y12}, ${x2 - 35} ${y2}, ${x2} ${y2}
      C ${x2 + 35} ${y2}, ${x23 - 35} ${y23}, ${x23} ${y23}
      C ${x23 + 35} ${y23}, ${x3 - 35} ${y3}, ${x3} ${y3}
      C ${x3 + 40} ${y3}, ${x4 - 30} ${y4}, ${x4} ${y4}
      L ${x4} ${yBottom}
      Z
    `;

    return { lineD, areaD, points: [{ x: x1, y: y1 }, { x: x2, y: y2 }, { x: x3, y: y3 }] };
  };

  const blueWave = useMemo(() => computeWavePaths(v0, v1, v2), [v0, v1, v2, maxTick]);
  const orangeWave = useMemo(() => computeWavePaths(c0, c1, c2), [c0, c1, c2, maxTick]);

  // Active tooltip position based on selected month (0, 1, or 2)
  const activeWave = activeSeries === 'ventas' ? blueWave : orangeWave;
  const activeMonthPoint = activeWave.points[selectedMonthIdx] || activeWave.points[2];
  const activeMonthVal = activeSeries === 'ventas'
    ? (selectedMonthIdx === 0 ? v0 : selectedMonthIdx === 1 ? v1 : v2)
    : (selectedMonthIdx === 0 ? c0 : selectedMonthIdx === 1 ? c1 : c2);

  return (
    <div 
      className="dash-card" 
      style={{ 
        padding: compact ? '14px 20px 12px 20px' : '22px 24px 18px 24px', 
        display: 'flex', 
        flexDirection: 'column',
        height: '100%',
        minHeight: compact ? '210px' : minHeight,
        boxSizing: 'border-box'
      }}
    >
      {/* Header Row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
        {/* Title */}
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: '1.25rem', fontWeight: '800', color: '#2563eb', letterSpacing: '-0.2px' }}>
            Estadísticas
          </span>
          <span style={{ fontSize: '1.25rem', fontWeight: '800', color: '#2563eb', marginTop: '-4px', letterSpacing: '-0.2px' }}>
            Trimestral
          </span>
        </div>

        {/* Right Stats: RENDIMIENTO & VARIABILIDAD */}
        <div style={{ display: 'flex', gap: '24px', textAlign: 'right' }}>
          <div>
            <div style={{ fontSize: '0.68rem', fontWeight: '700', color: 'rgba(255,255,255,0.6)', letterSpacing: '0.5px' }}>
              RENDIMIENTO
            </div>
            <div style={{ 
              fontSize: '0.95rem', 
              fontWeight: '800', 
              color: '#ffffff',
              transition: 'all 0.25s ease'
            }}>
              {activeStats.rendimiento}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.68rem', fontWeight: '700', color: 'rgba(255,255,255,0.6)', letterSpacing: '0.5px' }}>
              VARIABILIDAD
            </div>
            <div style={{ 
              fontSize: '0.95rem', 
              fontWeight: '800', 
              color: '#ffffff',
              transition: 'all 0.25s ease'
            }}>
              {activeStats.variabilidad}
            </div>
          </div>
        </div>
      </div>

      {/* SVG Wave Chart Container - Expands to fill available vertical space */}
      <div 
        ref={chartWrapperRef}
        style={{ width: '100%', flex: 1, minHeight: compact ? '130px' : '180px', display: 'flex', flexDirection: 'column' }}
      >
        {/* SVG Chart Area with 100% Crisp HTML Overlays */}
        <div style={{ position: 'relative', width: '100%', flex: 1, minHeight: compact ? '110px' : '150px' }}>
          <svg 
            width="100%" 
            height="100%" 
            viewBox="0 0 540 228" 
            preserveAspectRatio="none"
            style={{ width: '100%', height: '100%', display: 'block' }}
          >
            <defs>
              {/* Orange Gradient Fill */}
              <linearGradient id="chartOrangeGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="rgba(255, 115, 0, 0.75)" />
                <stop offset="50%" stopColor="rgba(255, 115, 0, 0.35)" />
                <stop offset="100%" stopColor="rgba(255, 115, 0, 0.0)" />
              </linearGradient>

              {/* Blue Gradient Fill */}
              <linearGradient id="chartBlueGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="rgba(0, 162, 255, 0.85)" />
                <stop offset="50%" stopColor="rgba(0, 110, 255, 0.4)" />
                <stop offset="100%" stopColor="rgba(0, 70, 255, 0.0)" />
              </linearGradient>

              {/* Glowing lines filter */}
              <filter id="neonLineGlow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="2.5" result="blur" />
                <feComposite in="SourceGraphic" in2="blur" operator="over" />
              </filter>
            </defs>

            {/* Dynamic Grid lines */}
            {yTicks.map((val, idx) => {
              const yPos = yTop + (idx / Math.max(1, yTicks.length - 1)) * plotHeight;
              const isZeroLine = val === 0;
              return (
                <line
                  key={`line-${val}-${idx}`}
                  x1="46"
                  y1={yPos}
                  x2="525"
                  y2={yPos}
                  stroke={isZeroLine ? "rgba(255, 255, 255, 0.45)" : "rgba(255, 255, 255, 0.16)"}
                  strokeWidth={isZeroLine ? "1.5" : "1"}
                  strokeDasharray={isZeroLine ? "none" : "3,3"}
                />
              );
            })}

            {/* ORANGE WAVE (Cotizaciones) */}
            <path
              d={orangeWave.areaD}
              fill="url(#chartOrangeGrad)"
              opacity={activeSeries === 'cotizaciones' ? 0.95 : 0.45}
              style={{ transition: 'all 0.4s ease', cursor: 'pointer' }}
              onClick={() => setActiveSeries('cotizaciones')}
            />
            <path
              d={orangeWave.lineD}
              fill="none"
              stroke="#ff7300"
              strokeWidth={activeSeries === 'cotizaciones' ? 3.2 : 2.0}
              filter="url(#neonLineGlow)"
              opacity={activeSeries === 'cotizaciones' ? 1 : 0.65}
              style={{ transition: 'all 0.4s ease', cursor: 'pointer' }}
              onClick={() => setActiveSeries('cotizaciones')}
            />

            {/* BLUE WAVE (Ventas) */}
            <path
              d={blueWave.areaD}
              fill="url(#chartBlueGrad)"
              opacity={activeSeries === 'ventas' ? 0.95 : 0.4}
              style={{ transition: 'all 0.4s ease', cursor: 'pointer' }}
              onClick={() => setActiveSeries('ventas')}
            />
            <path
              d={blueWave.lineD}
              fill="none"
              stroke="#00a2ff"
              strokeWidth={activeSeries === 'ventas' ? 3.2 : 2.0}
              filter="url(#neonLineGlow)"
              opacity={activeSeries === 'ventas' ? 1 : 0.65}
              style={{ transition: 'all 0.4s ease', cursor: 'pointer' }}
              onClick={() => setActiveSeries('ventas')}
            />

            {/* Interactive Month Dots for active series */}
            {activeWave.points.map((pt, idx) => (
              <g 
                key={idx} 
                style={{ cursor: 'pointer' }} 
                onClick={() => setSelectedMonthIdx(idx)}
              >
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={selectedMonthIdx === idx ? 5.5 : 4}
                  fill="#ffffff"
                  stroke={activeSeries === 'ventas' ? '#00a2ff' : '#ff7300'}
                  strokeWidth={selectedMonthIdx === idx ? 2.5 : 1.8}
                  filter="drop-shadow(0 0 6px rgba(0,0,0,0.5))"
                  style={{ transition: 'all 0.25s ease' }}
                />
              </g>
            ))}
          </svg>

          {/* Y Axis Numbers - 100% Sharp HTML Typography, immune to SVG aspect-ratio blurring */}
          <div 
            style={{ 
              position: 'absolute', 
              left: 0, 
              top: 0, 
              width: '8%', 
              height: '100%', 
              pointerEvents: 'none' 
            }}
          >
            {yTicks.map((val, idx) => {
              const yPosPercent = ((yTop + (idx / Math.max(1, yTicks.length - 1)) * plotHeight) / 228) * 100;
              return (
                <span
                  key={`ytick-${val}-${idx}`}
                  style={{
                    position: 'absolute',
                    top: `${yPosPercent}%`,
                    right: '6px',
                    transform: 'translateY(-50%)',
                    fontSize: '0.70rem',
                    fontWeight: '600',
                    color: 'rgba(255, 255, 255, 0.65)',
                    userSelect: 'none',
                    lineHeight: 1
                  }}
                >
                  {val}
                </span>
              );
            })}
          </div>

          {/* Floating Tooltip Pill over Active Month Peak - 100% Sharp HTML */}
          <div
            style={{
              position: 'absolute',
              left: `${(activeMonthPoint.x / 540) * 100}%`,
              top: `${(activeMonthPoint.y / 228) * 100}%`,
              transform: 'translate(-50%, -100%) translateY(-8px)',
              transition: 'left 0.4s cubic-bezier(0.4, 0, 0.2, 1), top 0.4s cubic-bezier(0.4, 0, 0.2, 1)',
              pointerEvents: 'none',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              zIndex: 10
            }}
          >
            {/* Tooltip Badge */}
            <div
              style={{
                background: '#ffffff',
                border: `1.5px solid ${activeSeries === 'ventas' ? '#00a2ff' : '#ff7300'}`,
                borderRadius: '4px',
                padding: '2px 9px',
                fontSize: '0.75rem',
                fontWeight: '800',
                color: '#0f172a',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.45)',
                whiteSpace: 'nowrap',
                lineHeight: 1.2
              }}
            >
              {activeMonthVal}
            </div>
            {/* Arrow pointer */}
            <div
              style={{
                width: 0,
                height: 0,
                borderLeft: '4.5px solid transparent',
                borderRight: '4.5px solid transparent',
                borderTop: '5px solid #ffffff',
                marginTop: '-0.5px'
              }}
            />
          </div>
        </div>

        {/* X Axis Month Labels - Rendered in HTML for 100% sharp typography with zero blurriness */}
        <div 
          style={{ 
            position: 'relative', 
            width: '100%', 
            height: '24px', 
            marginTop: '4px' 
          }}
        >
          {meses.map((m, idx) => {
            const leftPercent = idx === 0 ? '25.93%' : idx === 1 ? '52.78%' : '79.63%';
            const isSelected = selectedMonthIdx === idx;
            const displayName = isNarrow ? getShortMonth(m.mes) : m.mes;
            return (
              <span 
                key={m.mes || idx} 
                onClick={() => setSelectedMonthIdx(idx)}
                style={{ 
                  position: 'absolute',
                  left: leftPercent,
                  transform: 'translateX(-50%)',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  fontSize: isNarrow ? '0.78rem' : '0.84rem',
                  fontWeight: isSelected ? '800' : '600',
                  color: isSelected ? '#ffffff' : 'rgba(255,255,255,0.7)',
                  whiteSpace: 'nowrap',
                  userSelect: 'none',
                  letterSpacing: '0.2px'
                }}
                title={m.mes}
              >
                {displayName}
              </span>
            );
          })}
        </div>
      </div>

      {/* Bottom Legend (Interactive Clickable Series Selectors) */}
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '32px', marginTop: '10px' }}>
        {/* Ventas Selector */}
        <button
          type="button"
          onClick={() => setActiveSeries('ventas')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            background: activeSeries === 'ventas' ? 'rgba(0, 162, 255, 0.16)' : 'transparent',
            border: activeSeries === 'ventas' ? '1px solid rgba(0, 162, 255, 0.45)' : '1px solid transparent',
            borderRadius: '16px',
            padding: '4px 12px',
            cursor: 'pointer',
            opacity: activeSeries === 'ventas' ? 1 : 0.6,
            transition: 'all 0.25s ease',
            outline: 'none'
          }}
          title="Seleccionar serie Ventas"
        >
          <span style={{ display: 'inline-flex', alignItems: 'center' }}>
            <span style={{ width: '12px', height: '2px', background: '#00a2ff' }} />
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#00a2ff', boxShadow: '0 0 6px #00a2ff', margin: '0 -1px' }} />
            <span style={{ width: '12px', height: '2px', background: '#00a2ff' }} />
          </span>
          <span style={{ fontSize: '0.82rem', color: '#ffffff', fontWeight: activeSeries === 'ventas' ? '700' : '500' }}>
            Ventas
          </span>
        </button>

        {/* Cotizaciones Selector */}
        <button
          type="button"
          onClick={() => setActiveSeries('cotizaciones')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            background: activeSeries === 'cotizaciones' ? 'rgba(255, 115, 0, 0.16)' : 'transparent',
            border: activeSeries === 'cotizaciones' ? '1px solid rgba(255, 115, 0, 0.45)' : '1px solid transparent',
            borderRadius: '16px',
            padding: '4px 12px',
            cursor: 'pointer',
            opacity: activeSeries === 'cotizaciones' ? 1 : 0.6,
            transition: 'all 0.25s ease',
            outline: 'none'
          }}
          title="Seleccionar serie Cotizaciones"
        >
          <span style={{ display: 'inline-flex', alignItems: 'center' }}>
            <span style={{ width: '12px', height: '2px', background: '#ff7300' }} />
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#ff7300', boxShadow: '0 0 6px #ff7300', margin: '0 -1px' }} />
            <span style={{ width: '12px', height: '2px', background: '#ff7300' }} />
          </span>
          <span style={{ fontSize: '0.82rem', color: '#ffffff', fontWeight: activeSeries === 'cotizaciones' ? '700' : '500' }}>
            Cotizaciones
          </span>
        </button>
      </div>
    </div>
  );
}
