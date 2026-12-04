import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

const DIAS_SEMANA = ['Lun', 'Mar', 'Mie', 'Jue', 'Vie', 'Sab', 'Do'];

export default function CustomDatePicker({
  value = '',
  onChange,
  type = 'date', // 'date' | 'datetime-local'
  showTime, // if undefined, inferred from type === 'datetime-local'
  placeholder,
  disabled = false,
  required = false,
  name,
  id,
  className = '',
  style = {},
  min,
  max,
}) {
  const isDateTime = showTime !== undefined ? showTime : type === 'datetime-local';
  const defaultPlaceholder = isDateTime ? 'DD/MM/AAAA --:--' : 'DD/MM/AAAA';

  const [isOpen, setIsOpen] = useState(false);
  const [showMonthDropdown, setShowMonthDropdown] = useState(false);
  const [showYearDropdown, setShowYearDropdown] = useState(false);
  const [placement, setPlacement] = useState({
    openUp: false,
    alignRight: false,
    top: 8,
    bottom: 8,
    left: 8,
    width: 320,
    maxHeight: 365,
  });

  const containerRef = useRef(null);
  const popoverRef = useRef(null);
  const monthDropdownRef = useRef(null);
  const yearDropdownRef = useRef(null);
  const dateInputRef = useRef(null);
  const hourInputRef = useRef(null);
  const minuteInputRef = useRef(null);

  // Parse current value into year, month (0-11), day (1-31), hour (0-23), minute (0-59), hasTime
  const parsedValue = useMemo(() => {
    if (!value) return null;
    try {
      // Handles 'YYYY-MM-DD', 'YYYY-MM-DDTHH:mm', 'YYYY-MM-DD HH:mm'
      const cleanVal = String(value).trim();
      const parts = cleanVal.split(/[T ]/);
      const dateParts = parts[0].split('-').map(Number);
      if (dateParts.length !== 3 || dateParts.some(isNaN)) return null;

      const [y, m, d] = dateParts;
      let hasTime = false;
      let hh = 0;
      let mm = 0;
      if (parts[1]) {
        const timeParts = parts[1].split(':').map(Number);
        if (timeParts.length >= 2 && !isNaN(timeParts[0]) && !isNaN(timeParts[1])) {
          hh = timeParts[0];
          mm = timeParts[1];
          if (hh !== 0 || mm !== 0) {
            hasTime = true;
          }
        }
      }
      return { year: y, month: m - 1, day: d, hour: hh, minute: mm, hasTime };
    } catch {
      return null;
    }
  }, [value]);

  const buildTimeStateFromParsed = useCallback((pv) => {
    if (pv && pv.hasTime) {
      const h24 = pv.hour;
      const period = h24 >= 12 ? 'PM' : 'AM';
      let h12 = h24 % 12;
      if (h12 === 0) h12 = 12;
      return {
        hour: String(h12).padStart(2, '0'),
        minute: String(pv.minute).padStart(2, '0'),
        period,
      };
    }
    return { hour: '00', minute: '00', period: 'AM' };
  }, []);

  // View state for navigating calendar months
  const today = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(() => parsedValue ? parsedValue.year : today.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => parsedValue ? parsedValue.month : today.getMonth());

  // Draft date (used in datetime mode before clicking "Aplicar")
  const [draftDate, setDraftDate] = useState(() =>
    parsedValue ? { year: parsedValue.year, month: parsedValue.month, day: parsedValue.day } : null
  );

  // Time state (12-hour format; default 00:00 when no time is registered)
  const [timeState, setTimeState] = useState(() => buildTimeStateFromParsed(parsedValue));
  const [hourModified, setHourModified] = useState(false);
  const [minuteModified, setMinuteModified] = useState(false);

  // Sync view and draft when value changes from outside or when opening popover
  useEffect(() => {
    if (parsedValue) {
      setViewYear(parsedValue.year);
      setViewMonth(parsedValue.month);
      setDraftDate({ year: parsedValue.year, month: parsedValue.month, day: parsedValue.day });
      setTimeState(buildTimeStateFromParsed(parsedValue));
    } else {
      setDraftDate(null);
      setTimeState({ hour: '00', minute: '00', period: 'AM' });
    }
  }, [parsedValue, buildTimeStateFromParsed]);

  useEffect(() => {
    if (isOpen) {
      setHourModified(false);
      setMinuteModified(false);
      if (parsedValue) {
        setViewYear(parsedValue.year);
        setViewMonth(parsedValue.month);
        setDraftDate({ year: parsedValue.year, month: parsedValue.month, day: parsedValue.day });
        setTimeState(buildTimeStateFromParsed(parsedValue));
      } else {
        setDraftDate(null);
        setTimeState({ hour: '00', minute: '00', period: 'AM' });
      }
    }
  }, [isOpen, parsedValue, buildTimeStateFromParsed]);

  // Dynamic positioning calculation for upward flip when space below is insufficient
  const updatePosition = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();

    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;

    const neededHeight = popoverRef.current?.scrollHeight || (isDateTime ? 450 : 380);

    // Flip upwards if space below is insufficient and space above is greater
    const shouldOpenUp = spaceBelow < neededHeight && spaceAbove > spaceBelow;

    // Check if horizontal space to the right is tight (popover is 320px wide)
    const spaceRight = window.innerWidth - rect.left;
    const shouldAlignRight = spaceRight < 330 && rect.right >= 320;
    const popoverWidth = Math.max(0, Math.min(320, window.innerWidth - 16));
    const popoverLeft = Math.max(8, Math.min(
      shouldAlignRight ? rect.right - popoverWidth : rect.left,
      window.innerWidth - popoverWidth - 8
    ));

    setPlacement({
      openUp: shouldOpenUp,
      alignRight: shouldAlignRight,
      top: Math.max(8, Math.min(rect.bottom + 8, window.innerHeight - 8)),
      bottom: Math.max(8, window.innerHeight - rect.top + 8),
      left: popoverLeft,
      width: popoverWidth,
      maxHeight: Math.max(120, Math.min(neededHeight, Math.max(spaceAbove, spaceBelow) - 16)),
    });
  }, [isDateTime]);

  // Update position on mount and whenever open or resize/scroll occurs
  useEffect(() => {
    updatePosition();
  }, [updatePosition]);

  useEffect(() => {
    if (isOpen) {
      updatePosition();
      const rafId = requestAnimationFrame(() => updatePosition());
      const handleScrollOrResize = () => updatePosition();
      window.addEventListener('resize', handleScrollOrResize);
      window.addEventListener('scroll', handleScrollOrResize, true);
      return () => {
        cancelAnimationFrame(rafId);
        window.removeEventListener('resize', handleScrollOrResize);
        window.removeEventListener('scroll', handleScrollOrResize, true);
      };
    }
  }, [isOpen, updatePosition]);

  // Close calendar or sub-dropdowns on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target) &&
        !popoverRef.current?.contains(e.target)
      ) {
        setIsOpen(false);
        setShowMonthDropdown(false);
        setShowYearDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Format value for emission to parent
  const emitChange = (newYear, newMonth, newDay, newTimeState = timeState) => {
    const yStr = String(newYear).padStart(4, '0');
    const mStr = String(newMonth + 1).padStart(2, '0');
    const dStr = String(newDay).padStart(2, '0');
    const dateStr = `${yStr}-${mStr}-${dStr}`;

    let finalValue = dateStr;
    if (isDateTime) {
      const parsedH = parseInt(newTimeState.hour, 10);
      const parsedM = parseInt(newTimeState.minute, 10);
      const safeH = isNaN(parsedH) ? 0 : parsedH;
      const safeM = isNaN(parsedM) ? 0 : Math.min(59, Math.max(0, parsedM));
      const hasRegisteredTime = (safeH >= 1 && safeH <= 12) || safeM > 0;

      if (hasRegisteredTime) {
        let h24 = safeH;
        if (safeH >= 1 && safeH <= 12) {
          if (newTimeState.period === 'PM' && h24 < 12) h24 += 12;
          if (newTimeState.period === 'AM' && h24 === 12) h24 = 0;
        }
        const hhStr = String(h24).padStart(2, '0');
        const mmStr = String(safeM).padStart(2, '0');
        finalValue = `${dateStr}T${hhStr}:${mmStr}`;
      }
    }

    if (onChange) {
      onChange({
        target: {
          value: finalValue,
          name: name || '',
          id: id || '',
        },
      });
    }
  };

  // Select a day
  const handleSelectDay = (dayObj) => {
    let targetYear = viewYear;
    let targetMonth = viewMonth;
    if (dayObj.isPrevMonth) {
      targetMonth = viewMonth === 0 ? 11 : viewMonth - 1;
      targetYear = viewMonth === 0 ? viewYear - 1 : viewYear;
      setViewMonth(targetMonth);
      setViewYear(targetYear);
    } else if (dayObj.isNextMonth) {
      targetMonth = viewMonth === 11 ? 0 : viewMonth + 1;
      targetYear = viewMonth === 11 ? viewYear + 1 : viewYear;
      setViewMonth(targetMonth);
      setViewYear(targetYear);
    }

    if (isDateTime) {
      // En modo fecha y hora, guardar en borrador hasta que el usuario presione "Aplicar"
      setDraftDate({ year: targetYear, month: targetMonth, day: dayObj.day });
      const dStr = String(dayObj.day).padStart(2, '0');
      const mStr = String(targetMonth + 1).padStart(2, '0');
      const yStr = String(targetYear).padStart(4, '0');
      setInputText(`${dStr}/${mStr}/${yStr}`);
    } else {
      emitChange(targetYear, targetMonth, dayObj.day);
      setIsOpen(false);
    }
  };

  // Apply selected date & optional time
  const handleApply = () => {
    const target = draftDate || (parsedValue
      ? { year: parsedValue.year, month: parsedValue.month, day: parsedValue.day }
      : { year: today.getFullYear(), month: today.getMonth(), day: today.getDate() });

    const normH = timeState.hour === '' ? '00' : timeState.hour.padStart(2, '0');
    const normM = timeState.minute === '' ? '00' : timeState.minute.padStart(2, '0');
    const normalizedTime = { ...timeState, hour: normH, minute: normM };

    setTimeState(normalizedTime);
    emitChange(target.year, target.month, target.day, normalizedTime);
    setIsOpen(false);
  };

  // Navigation handlers
  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(y => y - 1);
    } else {
      setViewMonth(m => m - 1);
    }
    setShowMonthDropdown(false);
    setShowYearDropdown(false);
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(y => y + 1);
    } else {
      setViewMonth(m => m + 1);
    }
    setShowMonthDropdown(false);
    setShowYearDropdown(false);
  };

  const focusMinuteInput = () => {
    requestAnimationFrame(() => {
      if (minuteInputRef.current) {
        minuteInputRef.current.focus();
        minuteInputRef.current.select();
      }
    });
  };

  const focusHourInput = () => {
    requestAnimationFrame(() => {
      if (hourInputRef.current) {
        hourInputRef.current.focus();
        hourInputRef.current.select();
      }
    });
  };

  // Time change handlers (bloquea entradas inválidas/extra en vez de forzar 12 y salta al campo sin modificar)
  const handleHourKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleApply();
      return;
    }
    if (e.key === ':' || (e.key === 'ArrowRight' && e.target.selectionStart === e.target.value.length)) {
      e.preventDefault();
      focusMinuteInput();
      return;
    }
    if (
      e.ctrlKey || e.metaKey || e.altKey ||
      ['Backspace', 'Delete', 'Tab', 'Escape', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)
    ) {
      return;
    }
    if (!/^\d$/.test(e.key)) {
      e.preventDefault();
      return;
    }

    const cur = timeState.hour || '';
    const selStart = e.target.selectionStart ?? cur.length;
    const selEnd = e.target.selectionEnd ?? cur.length;
    const hasSelection = selStart !== selEnd;

    // Si el campo aún está en '00' sin modificar y el usuario escribe un dígito, reemplazar '00' en lugar de añadir un 3er dígito
    if (!hourModified && cur === '00' && !hasSelection) {
      e.preventDefault();
      const num = parseInt(e.key, 10);
      if (num >= 2) {
        setTimeState(prev => ({ ...prev, hour: `0${e.key}` }));
        setHourModified(true);
        if (!minuteModified) focusMinuteInput();
      } else {
        setTimeState(prev => ({ ...prev, hour: e.key }));
        setHourModified(true);
      }
      return;
    }

    const candidate = hasSelection
      ? cur.slice(0, selStart) + e.key + cur.slice(selEnd)
      : cur.slice(0, selStart) + e.key + cur.slice(selStart);

    // Si ya está llena la hora (2 dígitos), no dejar escribir más y saltar a minutos si no se ha modificado
    if (candidate.length > 2) {
      e.preventDefault();
      if (!minuteModified) {
        focusMinuteInput();
      }
      return;
    }

    // Si el valor resultante excede 12, bloquear la escritura en lugar de devolver 12
    const num = parseInt(candidate, 10);
    if (!isNaN(num) && num > 12) {
      e.preventDefault();
      return;
    }
  };

  const handleHourChange = (e) => {
    const digits = e.target.value.replace(/\D/g, '');
    if (digits === '') {
      setTimeState(prev => ({ ...prev, hour: '' }));
      setHourModified(true);
      return;
    }
    if (digits.length > 2) {
      if (!minuteModified) {
        focusMinuteInput();
      }
      return;
    }

    const num = parseInt(digits, 10);
    if (isNaN(num) || num > 12) {
      return;
    }

    // Si escribe un solo dígito >= 2 (ej. 2..9), ya es una hora completa (02..09) en formato 12h
    if (digits.length === 1 && num >= 2) {
      setTimeState(prev => ({ ...prev, hour: `0${digits}` }));
      setHourModified(true);
      if (!minuteModified) {
        focusMinuteInput();
      }
      return;
    }

    setTimeState(prev => ({ ...prev, hour: digits }));
    setHourModified(true);

    if (digits.length === 2 && !minuteModified) {
      focusMinuteInput();
    }
  };

  const handleHourBlur = () => {
    if (!timeState.hour) {
      setTimeState(prev => ({ ...prev, hour: '00' }));
      return;
    }
    const num = parseInt(timeState.hour, 10);
    if (isNaN(num) || num <= 0) {
      setTimeState(prev => ({ ...prev, hour: '00' }));
      return;
    }
    const finalH = String(Math.min(12, num)).padStart(2, '0');
    setTimeState(prev => ({ ...prev, hour: finalH }));
  };

  const handleMinuteKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleApply();
      return;
    }
    if (e.key === 'ArrowLeft' && e.target.selectionStart === 0 && e.target.selectionEnd === 0) {
      e.preventDefault();
      focusHourInput();
      return;
    }
    if (e.key === 'Backspace' && timeState.minute === '') {
      e.preventDefault();
      focusHourInput();
      return;
    }
    if (
      e.ctrlKey || e.metaKey || e.altKey ||
      ['Backspace', 'Delete', 'Tab', 'Escape', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)
    ) {
      return;
    }
    if (!/^\d$/.test(e.key)) {
      e.preventDefault();
      return;
    }

    const cur = timeState.minute || '';
    const selStart = e.target.selectionStart ?? cur.length;
    const selEnd = e.target.selectionEnd ?? cur.length;
    const hasSelection = selStart !== selEnd;

    // Si el campo aún está en '00' sin modificar y el usuario escribe un dígito, reemplazar '00' limpiamente
    if (!minuteModified && cur === '00' && !hasSelection) {
      e.preventDefault();
      const num = parseInt(e.key, 10);
      if (num >= 6) {
        setTimeState(prev => ({ ...prev, minute: `0${e.key}` }));
        setMinuteModified(true);
        if (!hourModified) focusHourInput();
      } else {
        setTimeState(prev => ({ ...prev, minute: e.key }));
        setMinuteModified(true);
      }
      return;
    }

    const candidate = hasSelection
      ? cur.slice(0, selStart) + e.key + cur.slice(selEnd)
      : cur.slice(0, selStart) + e.key + cur.slice(selStart);

    // Si ya está lleno el minuto (2 dígitos), no dejar escribir más y saltar a hora si no se ha modificado
    if (candidate.length > 2) {
      e.preventDefault();
      if (!hourModified) {
        focusHourInput();
      }
      return;
    }

    // Si el valor resultante excede 59, bloquear escritura
    const num = parseInt(candidate, 10);
    if (!isNaN(num) && num > 59) {
      e.preventDefault();
      return;
    }
  };

  const handleMinuteChange = (e) => {
    const digits = e.target.value.replace(/\D/g, '');
    if (digits === '') {
      setTimeState(prev => ({ ...prev, minute: '' }));
      setMinuteModified(true);
      return;
    }
    if (digits.length > 2) {
      if (!hourModified) {
        focusHourInput();
      }
      return;
    }

    const num = parseInt(digits, 10);
    if (isNaN(num) || num > 59) {
      return;
    }

    // Si escribe un solo dígito >= 6 (6..9), ya es minuto completo (06..09)
    if (digits.length === 1 && num >= 6) {
      setTimeState(prev => ({ ...prev, minute: `0${digits}` }));
      setMinuteModified(true);
      if (!hourModified) {
        focusHourInput();
      }
      return;
    }

    setTimeState(prev => ({ ...prev, minute: digits }));
    setMinuteModified(true);

    if (digits.length === 2 && !hourModified) {
      focusHourInput();
    }
  };

  const handleMinuteBlur = () => {
    if (!timeState.minute) {
      setTimeState(prev => ({ ...prev, minute: '00' }));
      return;
    }
    const num = parseInt(timeState.minute, 10);
    if (isNaN(num) || num < 0) {
      setTimeState(prev => ({ ...prev, minute: '00' }));
      return;
    }
    const finalM = String(Math.min(59, num)).padStart(2, '0');
    setTimeState(prev => ({ ...prev, minute: finalM }));
  };

  const handleTogglePeriod = (period) => {
    setTimeState(prev => ({ ...prev, period }));
  };

  // Generate days grid
  const calendarDays = useMemo(() => {
    const days = [];
    const daysInCurrentMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    // First day of current month (0: Sun, 1: Mon, ..., 6: Sat)
    const firstDayIndex = new Date(viewYear, viewMonth, 1).getDay();
    // In Spanish standard, Monday is first (index 0). So Sun=0 becomes 6, Mon=1 becomes 0, etc.
    const startOffset = (firstDayIndex + 6) % 7;

    // Previous month padding days
    for (let i = startOffset - 1; i >= 0; i--) {
      days.push({
        day: daysInPrevMonth - i,
        isPrevMonth: true,
        isNextMonth: false,
      });
    }

    // Current month days
    for (let d = 1; d <= daysInCurrentMonth; d++) {
      days.push({
        day: d,
        isPrevMonth: false,
        isNextMonth: false,
      });
    }

    // Next month padding days to complete 35 or 42 cells (5 or 6 rows)
    const remaining = (7 - (days.length % 7)) % 7;
    for (let j = 1; j <= remaining; j++) {
      days.push({
        day: j,
        isPrevMonth: false,
        isNextMonth: true,
      });
    }

    return days;
  }, [viewYear, viewMonth]);

  // Year choices for dropdown: 100 years range (e.g. 1940 to 2040)
  const yearsList = useMemo(() => {
    const curY = today.getFullYear();
    const list = [];
    for (let y = curY - 80; y <= curY + 15; y++) {
      list.push(y);
    }
    return list;
  }, [today]);

  // Formatted date part (dd/mm/aaaa) and optional time part (hh:mm AM/PM)
  const dateDisplayText = useMemo(() => {
    if (!parsedValue) return '';
    const dStr = String(parsedValue.day).padStart(2, '0');
    const mStr = String(parsedValue.month + 1).padStart(2, '0');
    const yStr = String(parsedValue.year).padStart(4, '0');
    return `${dStr}/${mStr}/${yStr}`;
  }, [parsedValue]);

  const timeDisplayText = useMemo(() => {
    if (!isDateTime || !parsedValue || !parsedValue.hasTime) return '';
    let h12 = parsedValue.hour % 12;
    if (h12 === 0) h12 = 12;
    const hStr = String(h12).padStart(2, '0');
    const minStr = String(parsedValue.minute).padStart(2, '0');
    const p = parsedValue.hour >= 12 ? 'PM' : 'AM';
    return `${hStr}:${minStr} ${p}`;
  }, [parsedValue, isDateTime]);

  // Editable text state for direct keyboard typing (dd/mm/aaaa)
  const [inputText, setInputText] = useState(() => dateDisplayText);
  const [isInputFocused, setIsInputFocused] = useState(false);

  // Keep input text synced when value changes externally (e.g., calendar selection, clear, parent update)
  useEffect(() => {
    setInputText(dateDisplayText);
  }, [dateDisplayText]);

  const parseCompleteDDMMYYYY = (str) => {
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(str);
    if (!match) return null;
    const day = parseInt(match[1], 10);
    const month = parseInt(match[2], 10);
    const year = parseInt(match[3], 10);
    if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
      return null;
    }
    const testDate = new Date(year, month - 1, day);
    if (
      testDate.getFullYear() !== year ||
      testDate.getMonth() !== month - 1 ||
      testDate.getDate() !== day
    ) {
      return null;
    }
    return { year, month: month - 1, day };
  };

  const handleDateInputChange = (e) => {
    if (disabled) return;
    const raw = e.target.value;
    const isDeleting = raw.length < inputText.length;

    if (raw.trim() === '') {
      setInputText('');
      setDraftDate(null);
      if (onChange) {
        onChange({ target: { value: '', name: name || '', id: id || '' } });
      }
      return;
    }

    let formatted = '';

    // Permitir atajo si el usuario escribe "/" tras 1 dígito (ej. "4/" -> "04/", "04/5/" -> "04/05/")
    if (!isDeleting && raw.endsWith('/')) {
      const slashParts = raw.split('/').map(p => p.replace(/\D/g, ''));
      if (slashParts.length === 2 && slashParts[0].length === 1) {
        formatted = `0${slashParts[0]}/`;
      } else if (slashParts.length === 3 && slashParts[0].length >= 1 && slashParts[1].length === 1) {
        formatted = `${slashParts[0].padStart(2, '0').slice(0, 2)}/0${slashParts[1]}/`;
      }
    }

    if (!formatted) {
      const digits = raw.replace(/\D/g, '').slice(0, 8);
      if (isDeleting) {
        if (digits.length <= 2) {
          formatted = digits;
        } else if (digits.length <= 4) {
          formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`;
        } else {
          formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
        }
      } else {
        if (digits.length === 0) {
          formatted = '';
        } else if (digits.length === 1) {
          formatted = digits;
        } else if (digits.length === 2) {
          formatted = `${digits}/`;
        } else if (digits.length === 3) {
          formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`;
        } else if (digits.length === 4) {
          formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/`;
        } else {
          formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
        }
      }
    }

    setInputText(formatted);

    // Si completó dd/mm/aaaa válido, sincronizar calendario y emitir cambio
    if (formatted.length === 10) {
      const parsed = parseCompleteDDMMYYYY(formatted);
      if (parsed) {
        setViewYear(parsed.year);
        setViewMonth(parsed.month);
        setDraftDate(parsed);
        emitChange(parsed.year, parsed.month, parsed.day);
      }
    }
  };

  const handleDateInputBlur = () => {
    setIsInputFocused(false);
    if (inputText.trim() === '') {
      if (dateDisplayText !== '') {
        setInputText(dateDisplayText);
      }
      return;
    }
    const parsed = parseCompleteDDMMYYYY(inputText);
    if (!parsed) {
      // Si quedó incompleta o inválida, restaurar el último valor válido
      setInputText(dateDisplayText);
    } else {
      // Sincronizar con el valor aceptado por el padre (por si el padre rechazó la fecha)
      const typedFormatted = `${String(parsed.day).padStart(2, '0')}/${String(parsed.month + 1).padStart(2, '0')}/${String(parsed.year).padStart(4, '0')}`;
      if (dateDisplayText && dateDisplayText !== typedFormatted) {
        setInputText(dateDisplayText);
      }
    }
  };

  // Check if a day is currently selected
  const isDaySelected = (dayObj) => {
    const activeSel = isDateTime ? draftDate : parsedValue;
    if (!activeSel) return false;
    if (dayObj.isPrevMonth || dayObj.isNextMonth) return false;
    return (
      activeSel.year === viewYear &&
      activeSel.month === viewMonth &&
      activeSel.day === dayObj.day
    );
  };

  // Check if a day is today
  const isDayToday = (dayObj) => {
    if (dayObj.isPrevMonth || dayObj.isNextMonth) return false;
    return (
      today.getFullYear() === viewYear &&
      today.getMonth() === viewMonth &&
      today.getDate() === dayObj.day
    );
  };

  const handleClear = (e) => {
    e.stopPropagation();
    setInputText('');
    setDraftDate(null);
    if (onChange) {
      onChange({
        target: {
          value: '',
          name: name || '',
          id: id || '',
        },
      });
    }
  };

  return (
    <div
      ref={containerRef}
      className={`erp-datepicker-container ${disabled ? 'disabled' : ''} ${className}`}
      style={{ position: 'relative', width: '100%', ...style }}
      onMouseEnter={updatePosition}
    >
      {/* Hidden input for standard HTML forms / form submission */}
      {name && <input type="hidden" name={name} value={value || ''} />}

      {/* Trigger Input Bar */}
      <div
        className={`erp-datepicker-trigger ${isOpen || isInputFocused ? 'active' : ''}`}
        onClick={() => {
          if (!disabled) {
            dateInputRef.current?.focus();
            if (!isOpen) {
              updatePosition();
              setIsOpen(true);
              setShowMonthDropdown(false);
              setShowYearDropdown(false);
            }
          }
        }}
      >
        <input
          ref={dateInputRef}
          type="text"
          inputMode="numeric"
          maxLength={10}
          disabled={disabled}
          value={inputText}
          placeholder={placeholder || defaultPlaceholder}
          className="erp-datepicker-input"
          onFocus={() => {
            if (!disabled) {
              setIsInputFocused(true);
              updatePosition();
              setIsOpen(true);
              setShowMonthDropdown(false);
              setShowYearDropdown(false);
            }
          }}
          onBlur={handleDateInputBlur}
          onChange={handleDateInputChange}
          onKeyDown={(e) => {
            if (disabled) return;
            if (e.key === 'Enter') {
              e.preventDefault();
              const parsed = parseCompleteDDMMYYYY(inputText);
              if (parsed) {
                setViewYear(parsed.year);
                setViewMonth(parsed.month);
                setDraftDate(parsed);
                emitChange(parsed.year, parsed.month, parsed.day);
                setIsOpen(false);
              } else if (isDateTime) {
                handleApply();
              } else {
                setIsOpen(false);
              }
            } else if (e.key === 'Escape') {
              setInputText(dateDisplayText);
              setIsOpen(false);
              dateInputRef.current?.blur();
            }
          }}
        />

        {timeDisplayText && (
          <span
            className="erp-datepicker-time-pill"
            onClick={(e) => {
              e.stopPropagation();
              if (!disabled) {
                updatePosition();
                setIsOpen(true);
              }
            }}
          >
            {timeDisplayText}
          </span>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          {(value || inputText) && !disabled && (
            <button
              type="button"
              className="erp-datepicker-clear-btn"
              title="Borrar fecha"
              onClick={handleClear}
            >
              ✕
            </button>
          )}

          {/* Calendar SVG Icon (toggles popover) */}
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            onClick={(e) => {
              e.stopPropagation();
              if (!disabled) {
                updatePosition();
                setIsOpen(prev => !prev);
                setShowMonthDropdown(false);
                setShowYearDropdown(false);
              }
            }}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: disabled ? 'not-allowed' : 'pointer',
            }}
            title="Abrir calendario"
          >
            <svg
              className="erp-datepicker-icon"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
          </button>
        </div>
      </div>

      {/* Calendar Popover */}
      {isOpen && createPortal(
        <div
          ref={popoverRef}
          className={`erp-calendar-popover ${placement.openUp ? 'open-up' : ''} ${placement.alignRight ? 'align-right' : ''}`}
          style={{
            position: 'fixed',
            ...(placement.openUp
              ? { top: 'auto', bottom: placement.bottom }
              : { top: placement.top, bottom: 'auto' }),
            left: placement.left,
            right: 'auto',
            width: placement.width,
            maxHeight: `${placement.maxHeight}px`,
            overflowY: 'auto',
          }}
        >
          {/* Top Blue Pill Accent */}
          <div className="erp-calendar-top-pill" />

          {/* Header (Prev, Month, Year, Next) */}
          <div className="erp-calendar-header">
            {/* Prev Month Button */}
            <button
              type="button"
              className="erp-calendar-nav-btn"
              onClick={handlePrevMonth}
              title="Mes anterior"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>

            {/* Month & Year Selectors */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', position: 'relative' }}>
              {/* Month Selector Button */}
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className={`erp-calendar-header-title ${showMonthDropdown ? 'open' : ''}`}
                  onClick={() => {
                    setShowMonthDropdown(prev => !prev);
                    setShowYearDropdown(false);
                  }}
                >
                  {MESES[viewMonth]}
                </button>

                {/* Month Dropdown */}
                {showMonthDropdown && (
                  <div ref={monthDropdownRef} className="erp-calendar-dropdown month-dropdown">
                    {MESES.map((mes, idx) => (
                      <div
                        key={mes}
                        className={`erp-calendar-dropdown-item ${idx === viewMonth ? 'selected' : ''}`}
                        onClick={() => {
                          setViewMonth(idx);
                          setShowMonthDropdown(false);
                        }}
                      >
                        {mes}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Year Selector Button */}
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className={`erp-calendar-header-title ${showYearDropdown ? 'open' : ''}`}
                  onClick={() => {
                    setShowYearDropdown(prev => !prev);
                    setShowMonthDropdown(false);
                  }}
                >
                  {viewYear}
                </button>

                {/* Year Dropdown */}
                {showYearDropdown && (
                  <div ref={yearDropdownRef} className="erp-calendar-dropdown year-dropdown">
                    {yearsList.map((y) => (
                      <div
                        key={y}
                        className={`erp-calendar-dropdown-item ${y === viewYear ? 'selected' : ''}`}
                        onClick={() => {
                          setViewYear(y);
                          setShowYearDropdown(false);
                        }}
                      >
                        {y}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Next Month Button */}
            <button
              type="button"
              className="erp-calendar-nav-btn"
              onClick={handleNextMonth}
              title="Mes siguiente"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          </div>

          {/* Days of Week Header */}
          <div className="erp-calendar-weekdays">
            {DIAS_SEMANA.map((dia) => (
              <div key={dia} className="erp-calendar-weekday">
                {dia}
              </div>
            ))}
          </div>

          {/* Calendar Days Grid */}
          <div className="erp-calendar-days-grid">
            {calendarDays.map((dObj, idx) => {
              const selected = isDaySelected(dObj);
              const todayFlag = isDayToday(dObj);
              const isOtherMonth = dObj.isPrevMonth || dObj.isNextMonth;

              return (
                <div
                  key={`${dObj.day}-${idx}`}
                  className={`erp-calendar-day-cell ${selected ? 'selected' : ''} ${isOtherMonth ? 'other-month' : ''} ${todayFlag ? 'today' : ''}`}
                  onClick={() => handleSelectDay(dObj)}
                >
                  {dObj.day}
                </div>
              );
            })}
          </div>

          {/* Time Picker Bar (Hora 00:00 AM/PM) */}
          {isDateTime && (
            <>
              <div className="erp-calendar-time-bar">
                <span className="erp-calendar-time-label">Hora</span>

                {/* Time Box: HH:MM */}
                <div className="erp-calendar-time-input-box">
                  <input
                    ref={hourInputRef}
                    type="text"
                    inputMode="numeric"
                    maxLength={2}
                    className="erp-calendar-time-subinput"
                    value={timeState.hour}
                    onFocus={(e) => e.target.select()}
                    onKeyDown={handleHourKeyDown}
                    onChange={handleHourChange}
                    onBlur={handleHourBlur}
                    title="Hora (01 - 12, o 00 sin hora)"
                  />
                  <span className="erp-calendar-time-colon">:</span>
                  <input
                    ref={minuteInputRef}
                    type="text"
                    inputMode="numeric"
                    maxLength={2}
                    className="erp-calendar-time-subinput"
                    value={timeState.minute}
                    onFocus={(e) => e.target.select()}
                    onKeyDown={handleMinuteKeyDown}
                    onChange={handleMinuteChange}
                    onBlur={handleMinuteBlur}
                    title="Minutos (00 - 59)"
                  />
                </div>

                {/* AM / PM Toggle */}
                <div className="erp-calendar-period-toggle">
                  <button
                    type="button"
                    className={`erp-calendar-period-btn ${timeState.period === 'AM' ? 'active' : ''}`}
                    onClick={() => handleTogglePeriod('AM')}
                  >
                    AM
                  </button>
                  <button
                    type="button"
                    className={`erp-calendar-period-btn ${timeState.period === 'PM' ? 'active' : ''}`}
                    onClick={() => handleTogglePeriod('PM')}
                  >
                    PM
                  </button>
                </div>
              </div>

              {/* Footer con botón Hoy y Aplicar para guardar fecha y hora */}
              <div className="erp-calendar-footer">
                <button
                  type="button"
                  className="erp-calendar-today-btn"
                  onClick={() => {
                    const now = new Date();
                    setViewYear(now.getFullYear());
                    setViewMonth(now.getMonth());
                    setDraftDate({ year: now.getFullYear(), month: now.getMonth(), day: now.getDate() });
                  }}
                >
                  Hoy
                </button>
                <button
                  type="button"
                  className="erp-calendar-apply-btn"
                  onClick={handleApply}
                >
                  Aplicar
                </button>
              </div>
            </>
          )}

          {/* Date-only Footer: Quick "Hoy" and "Listo" buttons */}
          {!isDateTime && (
            <div className="erp-calendar-footer">
              <button
                type="button"
                className="erp-calendar-today-btn"
                onClick={() => {
                  const now = new Date();
                  setViewYear(now.getFullYear());
                  setViewMonth(now.getMonth());
                  emitChange(now.getFullYear(), now.getMonth(), now.getDate());
                  setIsOpen(false);
                }}
              >
                Hoy
              </button>
              <button
                type="button"
                className="erp-calendar-done-btn"
                onClick={() => setIsOpen(false)}
              >
                Cerrar
              </button>
            </div>
          )}
        </div>,
        document.body
      )}
    </div>
  );
}
