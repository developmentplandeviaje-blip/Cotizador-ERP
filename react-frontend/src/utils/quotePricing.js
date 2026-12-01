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

export const findTarifaForDates = (tarifas, checkin, checkout) => {
  if (!Array.isArray(tarifas) || tarifas.length === 0) return null;

  const cIn = normalizeDateStr(checkin);
  const cOut = normalizeDateStr(checkout) || cIn;

  if (!cIn && !cOut) {
    return tarifas[0];
  }

  // 1. Checkin y checkout caen ambos dentro del rango de la tarifa (rango completo)
  if (cIn && cOut) {
    const perfectMatch = tarifas.find(t => {
      const d = normalizeDateStr(t.desde);
      const h = normalizeDateStr(t.hasta);
      if (!d || !h) return false;
      return cIn >= d && cOut <= h;
    });
    if (perfectMatch) return perfectMatch;
  }

  // 2. La fecha de Check-in cae dentro del rango de la tarifa (el viaje inicia en esta temporada)
  if (cIn) {
    const checkinMatch = tarifas.find(t => {
      const d = normalizeDateStr(t.desde);
      const h = normalizeDateStr(t.hasta);
      if (!d || !h) return false;
      return cIn >= d && cIn <= h;
    });
    if (checkinMatch) return checkinMatch;
  }

  // 3. La fecha de Check-out cae dentro del rango de la tarifa
  if (cOut) {
    const checkoutMatch = tarifas.find(t => {
      const d = normalizeDateStr(t.desde);
      const h = normalizeDateStr(t.hasta);
      if (!d || !h) return false;
      return cOut >= d && cOut <= h;
    });
    if (checkoutMatch) return checkoutMatch;
  }

  // 4. El rango de viaje envuelve por completo la temporada (cIn <= desde && cOut >= hasta)
  if (cIn && cOut) {
    const envelopMatch = tarifas.find(t => {
      const d = normalizeDateStr(t.desde);
      const h = normalizeDateStr(t.hasta);
      if (!d || !h) return false;
      return cIn <= d && cOut >= h;
    });
    if (envelopMatch) return envelopMatch;
  }

  // 5. Tarifa abierta o sin fechas delimitadas (tarifa base o por defecto)
  const openTarifa = tarifas.find(t => !normalizeDateStr(t.desde) && !normalizeDateStr(t.hasta));
  if (openTarifa) return openTarifa;

  // 6. Si no coincide exactamente con ningún rango, buscar la tarifa más cercana por proximidad de fechas al checkin
  const refDate = cIn || cOut;
  const inTime = Date.parse(`${refDate}T00:00:00Z`);
  if (!isNaN(inTime)) {
    let closestTarifa = tarifas[0];
    let minDiff = Infinity;

    for (const t of tarifas) {
      const d = normalizeDateStr(t.desde);
      const h = normalizeDateStr(t.hasta);
      if (!d && !h) continue;

      const dTime = d ? Date.parse(`${d}T00:00:00Z`) : null;
      const hTime = h ? Date.parse(`${h}T00:00:00Z`) : null;

      let diff = 0;
      if (dTime !== null && inTime < dTime) {
        diff = Math.abs(dTime - inTime);
      } else if (hTime !== null && inTime > hTime) {
        diff = Math.abs(inTime - hTime);
      } else {
        diff = 0;
      }

      if (diff < minDiff) {
        minDiff = diff;
        closestTarifa = t;
      }
    }
    return closestTarifa;
  }

  return tarifas[0];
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
