export const normalizeDateStr = (val) => {
  if (!val) return '';
  if (typeof val === 'string') {
    const match = val.match(/^\d{4}-\d{2}-\d{2}/);
    if (match) return match[0];
    return val.split('T')[0].trim();
  }
  if (val instanceof Date && !isNaN(val)) {
    return val.toISOString().split('T')[0];
  }
  return '';
};

export const formatDateDisplay = (val) => {
  const norm = normalizeDateStr(val);
  if (!norm) return '';
  const parts = norm.split('-');
  if (parts.length !== 3) return norm;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

export const getTarifasDateRange = (tarifas) => {
  if (!Array.isArray(tarifas) || tarifas.length === 0) return null;
  let minDesde = '';
  let maxHasta = '';

  for (const t of tarifas) {
    const d = normalizeDateStr(t?.desde);
    const h = normalizeDateStr(t?.hasta);
    if (d && (!minDesde || d < minDesde)) minDesde = d;
    if (h && (!maxHasta || h > maxHasta)) maxHasta = h;
  }

  if (!minDesde && !maxHasta) return null;
  return {
    desde: minDesde || maxHasta,
    hasta: maxHasta || minDesde,
  };
};

const getStayNightDates = (checkin, checkout) => {
  const cIn = normalizeDateStr(checkin);
  const cOut = normalizeDateStr(checkout) || cIn;
  if (!cIn) return [];

  const startMs = Date.parse(`${cIn}T00:00:00Z`);
  const endMs = Date.parse(`${cOut}T00:00:00Z`);
  if (!Number.isFinite(startMs)) return [];
  if (!Number.isFinite(endMs) || endMs <= startMs) return [cIn];

  const nights = [];
  const totalDays = Math.min(730, Math.round((endMs - startMs) / 86400000));
  for (let i = 0; i < totalDays; i++) {
    const dt = new Date(startMs + i * 86400000);
    nights.push(dt.toISOString().split('T')[0]);
  }
  return nights.length > 0 ? nights : [cIn];
};

const isDateCoveredByTarifa = (dateStr, t) => {
  const d = normalizeDateStr(t?.desde);
  const h = normalizeDateStr(t?.hasta);
  if (!d && !h) return true; // Tarifa abierta sin fechas delimitadas
  if (d && !h) return dateStr >= d;
  if (!d && h) return dateStr <= h;
  return dateStr >= d && dateStr <= h;
};

export const findTarifaForDates = (tarifas, checkin, checkout) => {
  if (!Array.isArray(tarifas) || tarifas.length === 0) return null;

  const cIn = normalizeDateStr(checkin);
  const cOut = normalizeDateStr(checkout) || cIn;

  if (!cIn && !cOut) {
    return tarifas[0];
  }

  const nights = getStayNightDates(cIn, cOut);
  if (nights.length === 0) return null;

  // Verificar que todas las noches de la estadía tengan al menos una tarifa vigente
  const allNightsCovered = nights.every(night =>
    tarifas.some(t => isDateCoveredByTarifa(night, t))
  );
  if (!allNightsCovered) {
    return null;
  }

  const lastNight = nights[nights.length - 1];

  // 1. Checkin y última noche caen dentro de una misma tarifa delimitada
  const perfectMatch = tarifas.find(t => {
    const d = normalizeDateStr(t?.desde);
    const h = normalizeDateStr(t?.hasta);
    if (!d || !h) return false;
    return cIn >= d && lastNight <= h;
  });
  if (perfectMatch) return perfectMatch;

  // 2. La fecha de Check-in cae dentro de una tarifa delimitada (estadía cruza temporadas consecutivas cubiertas)
  const checkinMatch = tarifas.find(t => {
    const d = normalizeDateStr(t?.desde);
    const h = normalizeDateStr(t?.hasta);
    if (!d || !h) return false;
    return cIn >= d && cIn <= h;
  });
  if (checkinMatch) return checkinMatch;

  // 3. Tarifa abierta o sin fechas delimitadas
  const openTarifa = tarifas.find(t => !normalizeDateStr(t?.desde) && !normalizeDateStr(t?.hasta));
  if (openTarifa) return openTarifa;

  return null;
};

export const validateHotelTarifaAvailability = (tarifas, checkin, checkout) => {
  const cIn = normalizeDateStr(checkin);
  const cOut = normalizeDateStr(checkout) || cIn;
  const availableRange = getTarifasDateRange(tarifas);

  if (!cIn) {
    return {
      available: Array.isArray(tarifas) && tarifas.length > 0,
      tarifa: Array.isArray(tarifas) && tarifas.length > 0 ? tarifas[0] : null,
      availableRange,
      message: null,
    };
  }

  const tarifa = findTarifaForDates(tarifas, cIn, cOut);
  if (tarifa) {
    return {
      available: true,
      tarifa,
      availableRange,
      message: null,
    };
  }

  const reqStart = formatDateDisplay(cIn);
  const reqEnd = formatDateDisplay(cOut);
  const rangeSuffix = availableRange
    ? ` Solo hasta la fecha ${formatDateDisplay(availableRange.desde)} - ${formatDateDisplay(availableRange.hasta)}`
    : '';

  return {
    available: false,
    tarifa: null,
    availableRange,
    message: `No se puede agregar el producto, no hay tarifas disponibles para ${reqStart} - ${reqEnd}.${rangeSuffix}`,
  };
};

export const normalizeHotelAdolescentPassengers = (data, hotel, hideCosts = false) => {
  const adolescentes = Number(data.adolescente || 0);
  if (adolescentes <= 0) return data;

  const ageRange = String(hotel?.edad_adolescentes || '').trim();
  const hasAdolescentAgeRange = /\d/.test(ageRange);
  const hasAdolescentPrice = Number(data.precio_noche_adolescente || 0) > 0;
  const hasAdolescentCost = Number(data.costo_noche_adolescente || 0) > 0;
  const hasAdolescentRate = hasAdolescentPrice && (hideCosts || hasAdolescentCost);

  if (hasAdolescentAgeRange && hasAdolescentRate) return data;

  return {
    ...data,
    adultos: Number(data.adultos || 0) + adolescentes,
    adolescente: 0,
  };
};

export const formatMontoMoneda = (monto, moneda = 'USD') => {
  const num = Number(monto || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const curr = String(moneda || 'USD').toUpperCase().trim();
  if (curr === 'EUR') return `€${num} EUR`;
  if (curr === 'VES' || curr === 'BS') return `Bs. ${num}`;
  return `$${num} USD`;
};

export const getCurrencySymbol = (moneda = 'USD') => {
  const curr = String(moneda || 'USD').toUpperCase().trim();
  if (curr === 'EUR') return '€';
  if (curr === 'VES' || curr === 'BS') return 'Bs.';
  return '$';
};
