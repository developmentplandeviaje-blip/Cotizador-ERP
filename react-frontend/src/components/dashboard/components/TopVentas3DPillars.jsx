import React from 'react';

function getInitials(name, fallback = '') {
  if (fallback) return fallback;
  if (!name) return '??';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].substring(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function TopVentas3DPillars({ topVentas = [], loading = false }) {
  const seller1 = topVentas?.[0] || null;
  const seller2 = topVentas?.[1] || null;
  const seller3 = topVentas?.[2] || null;

  return (
    <div 
      className="dash-card" 
      style={{ 
        padding: '16px 14px 12px 14px', 
        display: 'flex', 
        flexDirection: 'column', 
        justifyContent: 'center',
        alignItems: 'center',
        height: '100%',
        minHeight: '380px',
        opacity: loading ? 0.75 : 1,
        transition: 'opacity 0.25s ease'
      }}
    >
      <svg 
        width="100%" 
        height="100%" 
        viewBox="0 0 280 440" 
        preserveAspectRatio="xMidYMid meet"
        style={{ width: '100%', height: '100%', minHeight: '360px', overflow: 'visible' }}
      >
        <defs>
          {/* 2D Bar Gradient (Deep Navy Blue -> Cobalt Blue -> Smoky Steel Light Blue) */}
          <linearGradient id="bar2DGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#04154a" />
            <stop offset="22%" stopColor="#0b2c86" />
            <stop offset="50%" stopColor="#1e4bc4" />
            <stop offset="78%" stopColor="#556c92" />
            <stop offset="100%" stopColor="#8294ad" />
          </linearGradient>

          {/* Circular Badge Radial Gradient */}
          <radialGradient id="badgeRadialGrad" cx="36%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#2b6fff" />
            <stop offset="35%" stopColor="#1347ce" />
            <stop offset="72%" stopColor="#06227c" />
            <stop offset="100%" stopColor="#02103f" />
          </radialGradient>

          {/* Soft Drop Shadow for Bars */}
          <filter id="barShadow" x="-15%" y="-10%" width="130%" height="125%">
            <feDropShadow dx="0" dy="4" stdDeviation="5" floodColor="rgba(0,0,0,0.45)" />
          </filter>

          {/* Glowing Drop Shadow for Circular Badges */}
          <filter id="badgeShadow" x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="rgba(0,0,0,0.55)" />
          </filter>

          {/* ClipPaths for Circular Avatar Images */}
          <clipPath id="avatarClip1">
            <circle cx="54" cy="60" r="29" />
          </clipPath>
          <clipPath id="avatarClip2">
            <circle cx="140" cy="145" r="29" />
          </clipPath>
          <clipPath id="avatarClip3">
            <circle cx="226" cy="225" r="29" />
          </clipPath>
        </defs>

        {/* Title at Top Right (Opposite to Pillar 1) */}
        <g style={{ userSelect: 'none' }}>
          <text
            x="256"
            y="55"
            textAnchor="end"
            fill="#092368"
            fontSize="24"
            fontWeight="900"
            letterSpacing="-0.3px"
            style={{ fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}
          >
            Top De
          </text>
          <text
            x="256"
            y="88"
            textAnchor="end"
            fill="#ff6a00"
            fontSize="26"
            fontWeight="900"
            letterSpacing="-0.3px"
            style={{ fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}
          >
            Ventas
          </text>
        </g>

        {/* ===================== PILLAR 1 (LEFT - 1° LUGAR - TALLEST) ===================== */}
        <g filter="url(#barShadow)" style={{ cursor: 'pointer' }}>
          <title>{seller1 ? `1° Lugar: ${seller1.name} (${seller1.amount || ''})` : '1° Lugar: Sin registros'}</title>
          {/* Bar Body: Capsule top (r=30), flat bottom (r=6), extends from y=60 to y=390 */}
          <path
            d="M 24 90 A 30 30 0 0 1 84 90 L 84 384 A 6 6 0 0 1 78 390 L 30 390 A 6 6 0 0 1 24 384 Z"
            fill="url(#bar2DGrad)"
          />
        </g>

        {/* Circle Badge 1 */}
        <g filter="url(#badgeShadow)" style={{ cursor: 'pointer' }}>
          <title>{seller1 ? `1° Lugar: ${seller1.name}` : ''}</title>
          <circle
            cx="54"
            cy="60"
            r="29"
            fill="url(#badgeRadialGrad)"
            stroke="#3882f6"
            strokeWidth="3"
          />
          {seller1?.avatar ? (
            <image
              href={seller1.avatar}
              x="25"
              y="31"
              width="58"
              height="58"
              preserveAspectRatio="xMidYMid slice"
              clipPath="url(#avatarClip1)"
            />
          ) : (
            <text
              x="54"
              y="66"
              textAnchor="middle"
              fill={seller1 ? "#ffffff" : "rgba(255, 255, 255, 0.4)"}
              fontSize="16"
              fontWeight="900"
              letterSpacing="0.8px"
              style={{
                userSelect: 'none',
                fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
              }}
            >
              {seller1 ? getInitials(seller1.name, seller1.initials) : '-'}
            </text>
          )}
        </g>

        {/* Amount Label 1 */}
        <text
          x="54"
          y="418"
          textAnchor="middle"
          fill="#60a5fa"
          fontSize="12"
          fontWeight="700"
          style={{
            userSelect: 'none',
            fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
          }}
        >
          {seller1?.amount || 'USD 0'}
        </text>


        {/* ===================== PILLAR 2 (CENTER - 2° LUGAR - MEDIUM) ===================== */}
        <g filter="url(#barShadow)" style={{ cursor: 'pointer' }}>
          <title>{seller2 ? `2° Lugar: ${seller2.name} (${seller2.amount || ''})` : '2° Lugar: Sin registros'}</title>
          {/* Bar Body: Capsule top (r=30), flat bottom (r=6), extends from y=145 to y=390 */}
          <path
            d="M 110 175 A 30 30 0 0 1 170 175 L 170 384 A 6 6 0 0 1 164 390 L 116 390 A 6 6 0 0 1 110 384 Z"
            fill="url(#bar2DGrad)"
          />
        </g>

        {/* Circle Badge 2 */}
        <g filter="url(#badgeShadow)" style={{ cursor: 'pointer' }}>
          <title>{seller2 ? `2° Lugar: ${seller2.name}` : ''}</title>
          <circle
            cx="140"
            cy="145"
            r="29"
            fill="url(#badgeRadialGrad)"
            stroke="#3882f6"
            strokeWidth="3"
          />
          {seller2?.avatar ? (
            <image
              href={seller2.avatar}
              x="111"
              y="116"
              width="58"
              height="58"
              preserveAspectRatio="xMidYMid slice"
              clipPath="url(#avatarClip2)"
            />
          ) : (
            <text
              x="140"
              y="151"
              textAnchor="middle"
              fill={seller2 ? "#ffffff" : "rgba(255, 255, 255, 0.4)"}
              fontSize="16"
              fontWeight="900"
              letterSpacing="0.8px"
              style={{
                userSelect: 'none',
                fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
              }}
            >
              {seller2 ? getInitials(seller2.name, seller2.initials) : '-'}
            </text>
          )}
        </g>

        {/* Amount Label 2 */}
        <text
          x="140"
          y="418"
          textAnchor="middle"
          fill="#cbd5e1"
          fontSize="11.5"
          fontWeight="600"
          style={{
            userSelect: 'none',
            fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
          }}
        >
          {seller2?.amount || 'USD 0'}
        </text>


        {/* ===================== PILLAR 3 (RIGHT - 3° LUGAR - SHORTEST) ===================== */}
        <g filter="url(#barShadow)" style={{ cursor: 'pointer' }}>
          <title>{seller3 ? `3° Lugar: ${seller3.name} (${seller3.amount || ''})` : '3° Lugar: Sin registros'}</title>
          {/* Bar Body: Capsule top (r=30), flat bottom (r=6), extends from y=225 to y=390 */}
          <path
            d="M 196 255 A 30 30 0 0 1 256 255 L 256 384 A 6 6 0 0 1 250 390 L 202 390 A 6 6 0 0 1 196 384 Z"
            fill="url(#bar2DGrad)"
          />
        </g>

        {/* Circle Badge 3 */}
        <g filter="url(#badgeShadow)" style={{ cursor: 'pointer' }}>
          <title>{seller3 ? `3° Lugar: ${seller3.name}` : ''}</title>
          <circle
            cx="226"
            cy="225"
            r="29"
            fill="url(#badgeRadialGrad)"
            stroke="#3882f6"
            strokeWidth="3"
          />
          {seller3?.avatar ? (
            <image
              href={seller3.avatar}
              x="197"
              y="196"
              width="58"
              height="58"
              preserveAspectRatio="xMidYMid slice"
              clipPath="url(#avatarClip3)"
            />
          ) : (
            <text
              x="226"
              y="231"
              textAnchor="middle"
              fill={seller3 ? "#ffffff" : "rgba(255, 255, 255, 0.4)"}
              fontSize="16"
              fontWeight="900"
              letterSpacing="0.8px"
              style={{
                userSelect: 'none',
                fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
              }}
            >
              {seller3 ? getInitials(seller3.name, seller3.initials) : '-'}
            </text>
          )}
        </g>

        {/* Amount Label 3 */}
        <text
          x="226"
          y="418"
          textAnchor="middle"
          fill="#94a3b8"
          fontSize="11.5"
          fontWeight="600"
          style={{
            userSelect: 'none',
            fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
          }}
        >
          {seller3?.amount || 'USD 0'}
        </text>
      </svg>
    </div>
  );
}
