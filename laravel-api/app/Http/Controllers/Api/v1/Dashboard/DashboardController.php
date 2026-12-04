<?php

namespace App\Http\Controllers\Api\v1\Dashboard;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    /**
     * Meses en español con abreviación de 3 letras.
     */
    private const MESES_ES = [
        1 => 'Ene', 2 => 'Feb', 3 => 'Mar', 4 => 'Abr',
        5 => 'May', 6 => 'Jun', 7 => 'Jul', 8 => 'Ago',
        9 => 'Sep', 10 => 'Oct', 11 => 'Nov', 12 => 'Dic'
    ];

    /**
     * Obtiene el Top 3 de vendedores (Asesores y Líderes) por abonos en USD
     * durante la semana anterior (ciclo de Viernes a Jueves).
     */
    public function topVentas(Request $request): JsonResponse
    {
        $now = Carbon::now();

        // Si se proveen fechas específicas por query params
        if ($request->filled('fecha_inicio') && $request->filled('fecha_fin')) {
            $startDate = Carbon::parse($request->input('fecha_inicio'))->startOfDay();
            $endDate = Carbon::parse($request->input('fecha_fin'))->endOfDay();
        } else {
            // Ciclo semanal cerrado de viernes a jueves (siempre dinámico respecto a la fecha actual)
            if ($now->isFriday()) {
                $currentCycleStart = $now->copy()->startOfDay();
            } else {
                $currentCycleStart = $now->copy()->previous(Carbon::FRIDAY)->startOfDay();
            }
            $startDate = $currentCycleStart->copy()->subWeek()->startOfDay();
            $endDate = $currentCycleStart->copy()->subDay()->endOfDay();
        }

        // Consultar los 3 primeros vendedores con mayor cantidad de USD abonados
        // Regla: Si es EUR se suma 1:1 como USD. Si es USD se toma monto_original. Si es otra moneda, monto_usd.
        // Líderes también cuentan como asesores.
        $topSellers = DB::table('pago_venta as p')
            ->join('ventas as v', 'p.id_venta', '=', 'v.id')
            ->join('user as u', 'v.id_user', '=', 'u.id')
            ->whereBetween('p.fecha_pago', [$startDate, $endDate])
            ->where(function ($q) {
                $q->whereRaw("LOWER(u.level) LIKE '%asesor%'")
                  ->orWhereRaw("LOWER(u.level) LIKE '%lider%'")
                  ->orWhereRaw("LOWER(u.level) LIKE '%líder%'");
            })
            ->select([
                'u.id as user_id',
                DB::raw("CONCAT(TRIM(u.first_name), ' ', TRIM(u.last_name)) as name"),
                'u.level',
                DB::raw("ROUND(SUM(
                    CASE 
                        WHEN p.moneda_pago = 'EUR' THEN COALESCE(p.monto_original, p.monto_usd, 0)
                        WHEN p.moneda_pago = 'USD' THEN COALESCE(p.monto_original, p.monto_usd, 0)
                        ELSE COALESCE(p.monto_usd, 0)
                    END
                ), 2) as total_usd")
            ])
            ->groupBy('u.id', 'u.first_name', 'u.last_name', 'u.level')
            ->orderByDesc('total_usd')
            ->limit(3)
            ->get();

        $maxTotal = (float) ($topSellers->first()?->total_usd ?? 0);

        $items = $topSellers->map(function ($seller) use ($maxTotal) {
            $total = (float) $seller->total_usd;
            // Proporción con respecto al máximo (tope 95% para estética visual)
            $percentage = $maxTotal > 0 ? (int) round(($total / $maxTotal) * 95) : 0;
            if ($total > 0 && $percentage < 15) {
                $percentage = 15;
            }

            $nameParts = preg_split('/\s+/', trim((string)$seller->name));
            $initials = '';
            if (count($nameParts) >= 2) {
                $initials = strtoupper(mb_substr($nameParts[0], 0, 1) . mb_substr(end($nameParts), 0, 1));
            } elseif (count($nameParts) === 1 && !empty($nameParts[0])) {
                $initials = strtoupper(mb_substr($nameParts[0], 0, 2));
            }

            return [
                'user_id' => $seller->user_id,
                'name' => $seller->name,
                'level' => $seller->level,
                'total' => $total,
                'amount' => 'USD ' . number_format(round($total), 0, '.', ','),
                'percentage' => $percentage,
                'initials' => $initials,
                'avatar' => null,
            ];
        });

        // Formato de fechas para el DateFilterPill: DD • Mes (ej. "28 • Ago | 04 • Sep")
        $startDay = sprintf('%02d', $startDate->day);
        $startMonth = self::MESES_ES[$startDate->month] ?? $startDate->format('M');
        $startLabel = "{$startDay} • {$startMonth}";

        $endDay = sprintf('%02d', $endDate->day);
        $endMonth = self::MESES_ES[$endDate->month] ?? $endDate->format('M');
        $endLabel = "{$endDay} • {$endMonth}";

        $rangoFecha = "{$startLabel} | {$endLabel}";

        // Identificar contexto del usuario autenticado
        $currentUser = $request->user();
        $userLevel = strtolower(trim($currentUser?->level ?? ''));
        $isFreelancer = $userLevel === 'freelancer' || !empty($currentUser?->id_freelancer);
        $isAliado = $userLevel === 'aliado' || !empty($currentUser?->id_aliado);
        $isAsesor = $userLevel === 'asesor';
        $canViewAll = in_array($userLevel, ['admin', 'administrador', 'lider', 'líder', 'operativo', 'administracion', 'administración', 'contabilidad', 'tarifas']);

        // Roles oficiales de la agencia:
        // Asesores, líderes, operativo, tarifas, contabilidad y administración
        $rolesAgencia = [
            'asesor', 'lider', 'líder', 'operativo', 'tarifas', 
            'contabilidad', 'administracion', 'administración'
        ];

        // Estadísticas de Clientes (Frecuentes vs Nuevos)
        // Se evalúa la concurrencia de nombres de clientes/pasajeros (pax) en el sistema:
        // - Frecuentes: Clientes cuyo nombre completo tiene más de una concurrencia histórica (total_ocurrencias > 1)
        // - Nuevos: Clientes cuyo nombre completo solo se ha registrado una vez (total_ocurrencias = 1)
        // - Si la sesión es de un asesor, freelancer o aliado, muestra sus clientes propios
        $clientesQuery = "
            SELECT 
                COUNT(DISTINCT CASE WHEN h.total_ocurrencias > 1 THEN h.nombre_key END) as frecuentes,
                COUNT(DISTINCT CASE WHEN h.total_ocurrencias = 1 THEN h.nombre_key END) as nuevos,
                COUNT(DISTINCT h.nombre_key) as total
            FROM persona_venta p
            JOIN ventas v ON p.id_venta = v.id
            LEFT JOIN user u ON v.id_user = u.id
            JOIN (
                SELECT 
                    CONCAT(TRIM(LOWER(nombres)), ' ', TRIM(LOWER(apellidos))) as nombre_key,
                    COUNT(*) as total_ocurrencias
                FROM persona_venta
                WHERE nombres IS NOT NULL AND TRIM(nombres) != ''
                GROUP BY CONCAT(TRIM(LOWER(nombres)), ' ', TRIM(LOWER(apellidos)))
            ) h ON CONCAT(TRIM(LOWER(p.nombres)), ' ', TRIM(LOWER(p.apellidos))) = h.nombre_key
            WHERE v.fecha_creacion BETWEEN ? AND ?
        ";

        $clientesParams = [$startDate, $endDate];

        if ($isFreelancer && $currentUser) {
            $clientesQuery .= " AND v.id_user = ? ";
            $clientesParams[] = $currentUser->id;
        } elseif ($isAliado && $currentUser) {
            if (!empty($currentUser->id_aliado)) {
                $clientesQuery .= " AND (u.id_aliado = ? OR v.id_user = ?) ";
                $clientesParams[] = $currentUser->id_aliado;
                $clientesParams[] = $currentUser->id;
            } else {
                $clientesQuery .= " AND v.id_user = ? ";
                $clientesParams[] = $currentUser->id;
            }
        } elseif (($isAsesor || !$canViewAll) && $currentUser) {
            $clientesQuery .= " AND v.id_user = ? ";
            $clientesParams[] = $currentUser->id;
        }

        $clientesStats = DB::selectOne($clientesQuery, $clientesParams);
        $clientesFrecuentes = (int) ($clientesStats->frecuentes ?? 0);
        $clientesNuevos = (int) ($clientesStats->nuevos ?? 0);

        // Estadísticas de Ventas (Confirmadas vs Anuladas) para el periodo semanal:
        // - Confirmadas: Fichas que cambiaron a estado de venta (confirmadas)
        // - Anuladas: Fichas canceladas o eliminadas generadas por usuarios de la agencia (asesores, líderes, operativo, tarifas, contabilidad y administración),
        //             quedadas en cotización o nota de crédito (excluyendo administradores).
        // - Si la sesión es de un asesor, freelancer o aliado, muestra exclusivamente las fichas propias
        $ventasQuery = DB::table('ventas as v')
            ->leftJoin('user as u', 'v.id_user', '=', 'u.id')
            ->whereBetween('v.fecha_creacion', [$startDate, $endDate]);

        if ($isFreelancer && $currentUser) {
            // Sesión Freelancer: muestra sus propias fichas
            $ventasStats = (clone $ventasQuery)
                ->where('v.id_user', $currentUser->id)
                ->selectRaw("
                    COUNT(CASE WHEN LOWER(v.estado) = 'venta' THEN 1 END) as confirmadas,
                    COUNT(CASE WHEN LOWER(v.estado) != 'venta' THEN 1 END) as anuladas
                ")
                ->first();
        } elseif ($isAliado && $currentUser) {
            // Sesión Aliado: muestra las propias de su alianza/usuario
            $ventasStats = (clone $ventasQuery)
                ->where(function ($q) use ($currentUser) {
                    if (!empty($currentUser->id_aliado)) {
                        $q->where('u.id_aliado', $currentUser->id_aliado)
                          ->orWhere('v.id_user', $currentUser->id);
                    } else {
                        $q->where('v.id_user', $currentUser->id);
                    }
                })
                ->selectRaw("
                    COUNT(CASE WHEN LOWER(v.estado) = 'venta' THEN 1 END) as confirmadas,
                    COUNT(CASE WHEN LOWER(v.estado) != 'venta' THEN 1 END) as anuladas
                ")
                ->first();
        } elseif (($isAsesor || !$canViewAll) && $currentUser) {
            // Sesión Asesor: muestra sus propias fichas
            $ventasStats = (clone $ventasQuery)
                ->where('v.id_user', $currentUser->id)
                ->selectRaw("
                    COUNT(CASE WHEN LOWER(v.estado) = 'venta' THEN 1 END) as confirmadas,
                    COUNT(CASE WHEN LOWER(v.estado) != 'venta' THEN 1 END) as anuladas
                ")
                ->first();
        } else {
            // Sesión de Agencia (Administrador, Lider, Asesor, Operativo, Tarifas, Contabilidad, Administración)
            // Anuladas: Fichas canceladas, eliminadas o en cotización/nota de crédito generadas por usuarios de la agencia
            $rolesIn = "'" . implode("','", $rolesAgencia) . "'";
            $ventasStats = (clone $ventasQuery)
                ->selectRaw("
                    COUNT(CASE 
                        WHEN LOWER(v.estado) = 'venta' THEN 1 
                    END) as confirmadas,
                    COUNT(CASE 
                        WHEN LOWER(v.estado) != 'venta' 
                         AND (
                             LOWER(COALESCE(u.level, '')) IN ({$rolesIn})
                             OR (u.id_freelancer IS NULL AND u.id_aliado IS NULL AND LOWER(COALESCE(u.level, '')) NOT IN ('admin', 'administrador'))
                         )
                        THEN 1 
                    END) as anuladas
                ")
                ->first();
        }

        $ventasConfirmadas = (int) ($ventasStats->confirmadas ?? 0);
        $ventasAnuladas = (int) ($ventasStats->anuladas ?? 0);

        // ==========================================
        // SPEED: Totales abonados (Anual, Mensual, Semanal) y Metas
        // Metas: Anual = 540,000 USD | Mensual = 45,000 USD | Semanal = 10,000 USD
        // ==========================================
        $yearStart = $startDate->copy()->startOfYear();
        $yearEnd = $startDate->copy()->endOfYear();

        $monthStart = $startDate->copy()->startOfMonth();
        $monthEnd = $startDate->copy()->endOfMonth();

        $weekStart = $startDate->copy()->startOfDay();
        $weekEnd = $endDate->copy()->endOfDay();

        $outerStart = $yearStart->copy()->min($weekStart)->toDateTimeString();
        $outerEnd = $yearEnd->copy()->max($weekEnd)->toDateTimeString();

        $speedUserCondition = "";
        $speedParams = [
            $yearStart->toDateTimeString(), $yearEnd->toDateTimeString(),
            $monthStart->toDateTimeString(), $monthEnd->toDateTimeString(),
            $weekStart->toDateTimeString(), $weekEnd->toDateTimeString(),
            $outerStart, $outerEnd
        ];

        if ($isFreelancer && $currentUser) {
            $speedUserCondition = " AND v.id_user = ? ";
            $speedParams[] = $currentUser->id;
        } elseif ($isAliado && $currentUser) {
            if (!empty($currentUser->id_aliado)) {
                $speedUserCondition = " AND (u.id_aliado = ? OR v.id_user = ?) ";
                $speedParams[] = $currentUser->id_aliado;
                $speedParams[] = $currentUser->id;
            } else {
                $speedUserCondition = " AND v.id_user = ? ";
                $speedParams[] = $currentUser->id;
            }
        } elseif (($isAsesor || !$canViewAll) && $currentUser) {
            $speedUserCondition = " AND v.id_user = ? ";
            $speedParams[] = $currentUser->id;
        }

        $speedStats = DB::selectOne("
            SELECT 
                ROUND(SUM(CASE 
                    WHEN p.fecha_pago BETWEEN ? AND ? THEN 
                        CASE 
                            WHEN p.moneda_pago = 'EUR' THEN COALESCE(p.monto_original, p.monto_usd, 0)
                            WHEN p.moneda_pago = 'USD' THEN COALESCE(p.monto_original, p.monto_usd, 0)
                            ELSE COALESCE(p.monto_usd, 0)
                        END
                    ELSE 0 
                END), 2) as total_anual,
                ROUND(SUM(CASE 
                    WHEN p.fecha_pago BETWEEN ? AND ? THEN 
                        CASE 
                            WHEN p.moneda_pago = 'EUR' THEN COALESCE(p.monto_original, p.monto_usd, 0)
                            WHEN p.moneda_pago = 'USD' THEN COALESCE(p.monto_original, p.monto_usd, 0)
                            ELSE COALESCE(p.monto_usd, 0)
                        END
                    ELSE 0 
                END), 2) as total_mensual,
                ROUND(SUM(CASE 
                    WHEN p.fecha_pago BETWEEN ? AND ? THEN 
                        CASE 
                            WHEN p.moneda_pago = 'EUR' THEN COALESCE(p.monto_original, p.monto_usd, 0)
                            WHEN p.moneda_pago = 'USD' THEN COALESCE(p.monto_original, p.monto_usd, 0)
                            ELSE COALESCE(p.monto_usd, 0)
                        END
                    ELSE 0 
                END), 2) as total_semanal
            FROM pago_venta p
            JOIN ventas v ON p.id_venta = v.id
            LEFT JOIN user u ON v.id_user = u.id
            WHERE p.fecha_pago BETWEEN ? AND ?
            {$speedUserCondition}
        ", $speedParams);

        $totalAnual = (float) ($speedStats->total_anual ?? 0);
        $totalMensual = (float) ($speedStats->total_mensual ?? 0);
        $totalSemanal = (float) ($speedStats->total_semanal ?? 0);

        // Metas:
        // Individual (Asesores, Freelancers, Aliados): Semanal = 5,000 USD | Mensual = 22,500 USD | Anual = 270,000 USD
        // General / Administrador: Semanal = 10,000 USD | Mensual = 45,000 USD | Anual = 540,000 USD
        if ($isAsesor || $isFreelancer || $isAliado || !$canViewAll) {
            $metaAnual = 270000.0;
            $metaMensual = 22500.0;
            $metaSemanal = 5000.0;
        } else {
            $metaAnual = 540000.0;
            $metaMensual = 45000.0;
            $metaSemanal = 10000.0;
        }

        $speedData = [
            'anual' => [
                'titulo' => 'SPEED ANUAL',
                'meta' => $metaAnual,
                'total' => $totalAnual,
                'formatted_meta' => number_format($metaAnual, 2, '.', ','),
                'formatted_total' => number_format($totalAnual, 2, '.', ','),
                'porcentaje' => $metaAnual > 0 ? min(100, round(($totalAnual / $metaAnual) * 100, 1)) : 0,
            ],
            'mensual' => [
                'titulo' => 'SPEED MENSUAL',
                'meta' => $metaMensual,
                'total' => $totalMensual,
                'formatted_meta' => number_format($metaMensual, 2, '.', ','),
                'formatted_total' => number_format($totalMensual, 2, '.', ','),
                'porcentaje' => $metaMensual > 0 ? min(100, round(($totalMensual / $metaMensual) * 100, 1)) : 0,
            ],
            'semanal' => [
                'titulo' => 'SPEED SEMANAL',
                'meta' => $metaSemanal,
                'total' => $totalSemanal,
                'formatted_meta' => number_format($metaSemanal, 2, '.', ','),
                'formatted_total' => number_format($totalSemanal, 2, '.', ','),
                'porcentaje' => $metaSemanal > 0 ? min(100, round(($totalSemanal / $metaSemanal) * 100, 1)) : 0,
            ],
        ];

        // ==========================================
        // ESTADÍSTICAS TRIMESTRAL (Flujo Ventas vs Cotizaciones de 3 meses)
        // ==========================================
        $mesesNombres = [
            1 => 'Enero', 2 => 'Febrero', 3 => 'Marzo', 4 => 'Abril',
            5 => 'Mayo', 6 => 'Junio', 7 => 'Julio', 8 => 'Agosto',
            9 => 'Septiembre', 10 => 'Octubre', 11 => 'Noviembre', 12 => 'Diciembre'
        ];

        $mCurrent = $now->copy()->startOfMonth();
        $mPrev1 = $mCurrent->copy()->subMonthNoOverflow(1)->startOfMonth();
        $mPrev2 = $mCurrent->copy()->subMonthNoOverflow(2)->startOfMonth();

        $monthWindows = [
            [
                'index' => 0,
                'name' => $mesesNombres[(int)$mPrev2->month] ?? $mPrev2->format('F'),
                'start' => $mPrev2->copy()->startOfMonth()->toDateTimeString(),
                'end' => $mPrev2->copy()->endOfMonth()->toDateTimeString(),
            ],
            [
                'index' => 1,
                'name' => $mesesNombres[(int)$mPrev1->month] ?? $mPrev1->format('F'),
                'start' => $mPrev1->copy()->startOfMonth()->toDateTimeString(),
                'end' => $mPrev1->copy()->endOfMonth()->toDateTimeString(),
            ],
            [
                'index' => 2,
                'name' => $mesesNombres[(int)$mCurrent->month] ?? $mCurrent->format('F'),
                'start' => $mCurrent->copy()->startOfMonth()->toDateTimeString(),
                'end' => $mCurrent->copy()->endOfMonth()->toDateTimeString(),
            ],
        ];

        $trimestralStart = $monthWindows[0]['start'];
        $trimestralEnd = $monthWindows[2]['end'];

        $trimestralUserCondition = "";
        $trimestralParams = [
            $monthWindows[0]['start'], $monthWindows[0]['end'],
            $monthWindows[0]['start'], $monthWindows[0]['end'],

            $monthWindows[1]['start'], $monthWindows[1]['end'],
            $monthWindows[1]['start'], $monthWindows[1]['end'],

            $monthWindows[2]['start'], $monthWindows[2]['end'],
            $monthWindows[2]['start'], $monthWindows[2]['end'],

            $trimestralStart, $trimestralEnd
        ];

        if ($isFreelancer && $currentUser) {
            $trimestralUserCondition = " AND v.id_user = ? ";
            $trimestralParams[] = $currentUser->id;
        } elseif ($isAliado && $currentUser) {
            if (!empty($currentUser->id_aliado)) {
                $trimestralUserCondition = " AND (u.id_aliado = ? OR v.id_user = ?) ";
                $trimestralParams[] = $currentUser->id_aliado;
                $trimestralParams[] = $currentUser->id;
            } else {
                $trimestralUserCondition = " AND v.id_user = ? ";
                $trimestralParams[] = $currentUser->id;
            }
        } elseif (($isAsesor || !$canViewAll) && $currentUser) {
            $trimestralUserCondition = " AND v.id_user = ? ";
            $trimestralParams[] = $currentUser->id;
        }

        $trimestralRow = DB::selectOne("
            SELECT 
                COUNT(CASE WHEN v.fecha_creacion BETWEEN ? AND ? AND LOWER(v.estado) = 'venta' THEN 1 END) as ventas_m2,
                COUNT(CASE WHEN v.fecha_creacion BETWEEN ? AND ? THEN 1 END) as cotiz_m2,

                COUNT(CASE WHEN v.fecha_creacion BETWEEN ? AND ? AND LOWER(v.estado) = 'venta' THEN 1 END) as ventas_m1,
                COUNT(CASE WHEN v.fecha_creacion BETWEEN ? AND ? THEN 1 END) as cotiz_m1,

                COUNT(CASE WHEN v.fecha_creacion BETWEEN ? AND ? AND LOWER(v.estado) = 'venta' THEN 1 END) as ventas_m0,
                COUNT(CASE WHEN v.fecha_creacion BETWEEN ? AND ? THEN 1 END) as cotiz_m0
            FROM ventas v
            LEFT JOIN user u ON v.id_user = u.id
            WHERE v.fecha_creacion BETWEEN ? AND ?
            {$trimestralUserCondition}
        ", $trimestralParams);

        $vM2 = (int) ($trimestralRow->ventas_m2 ?? 0);
        $cM2 = (int) ($trimestralRow->cotiz_m2 ?? 0);

        $vM1 = (int) ($trimestralRow->ventas_m1 ?? 0);
        $cM1 = (int) ($trimestralRow->cotiz_m1 ?? 0);

        $vM0 = (int) ($trimestralRow->ventas_m0 ?? 0);
        $cM0 = (int) ($trimestralRow->cotiz_m0 ?? 0);

        // Variabilidad respecto al mes anterior (M0 vs M1)
        $varVentasNum = $vM1 > 0 ? round((($vM0 - $vM1) / $vM1) * 100, 2) : 0.0;
        $varCotizNum = $cM1 > 0 ? round((($cM0 - $cM1) / $cM1) * 100, 2) : 0.0;

        $formatVar = function($num) {
            $sign = $num > 0 ? '+' : ($num < 0 ? '-' : '');
            return $sign . number_format(abs($num), 2, ',', '.') . '%';
        };

        $trimestralData = [
            'meses' => [
                [
                    'mes' => $monthWindows[0]['name'],
                    'ventas' => $vM2,
                    'cotizaciones' => $cM2,
                ],
                [
                    'mes' => $monthWindows[1]['name'],
                    'ventas' => $vM1,
                    'cotizaciones' => $cM1,
                ],
                [
                    'mes' => $monthWindows[2]['name'],
                    'ventas' => $vM0,
                    'cotizaciones' => $cM0,
                ],
            ],
            'ventas' => [
                'rendimiento' => "{$vM0} VENTAS",
                'variabilidad' => $formatVar($varVentasNum),
                'variabilidad_num' => $varVentasNum,
                'actual' => $vM0,
                'anterior' => $vM1,
            ],
            'cotizaciones' => [
                'rendimiento' => "{$cM0} COTIZACIONES",
                'variabilidad' => $formatVar($varCotizNum),
                'variabilidad_num' => $varCotizNum,
                'actual' => $cM0,
                'anterior' => $cM1,
            ],
        ];

        // ==========================================
        // FICHAS RECIENTES (Las 18 primeras fichas para el Activity Feed)
        // ==========================================
        $fichasQuery = DB::table('ventas as v')
            ->leftJoin('persona_venta as pv', function($join) {
                $join->on('v.id', '=', 'pv.id_venta')
                     ->where('pv.principal', '=', 1);
            })
            ->leftJoin('user as u', 'v.id_user', '=', 'u.id')
            ->select(
                'v.id',
                'v.numero_ficha',
                'v.estado',
                'v.fecha_creacion',
                'v.descuento_monto',
                DB::raw("TRIM(CONCAT_WS(' ', pv.nombres, pv.apellidos)) as cliente_nombre"),
                'u.level as user_level',
                'u.id_aliado as user_id_aliado',
                'u.id_freelancer as user_id_freelancer'
            );

        if ($isFreelancer && $currentUser) {
            $fichasQuery->where('v.id_user', $currentUser->id);
        } elseif ($isAliado && $currentUser) {
            if (!empty($currentUser->id_aliado)) {
                $fichasQuery->where(function($q) use ($currentUser) {
                    $q->where('u.id_aliado', $currentUser->id_aliado)
                      ->orWhere('v.id_user', $currentUser->id);
                });
            } else {
                $fichasQuery->where('v.id_user', $currentUser->id);
            }
        } elseif (($isAsesor || !$canViewAll) && $currentUser) {
            // Perfil Asesor: muestra exclusivamente sus fichas propias
            $fichasQuery->where('v.id_user', $currentUser->id);
        } else {
            // Scope Agencia: Excluir explícitamente Freelancers y Aliados para coincidir 1:1 con Ventas Agencia
            $fichasQuery->where(function($q) {
                $q->where(function($sub) {
                    $sub->where('u.level', '!=', 'Freelancer')
                        ->orWhereNull('u.level');
                })
                ->whereNull('u.id_freelancer')
                ->whereNull('u.id_aliado');
            });
        }

        $fichasRows = $fichasQuery->orderByDesc('v.id')
            ->limit(30)
            ->get();

        $fichasIds = $fichasRows->pluck('id')->toArray();

        $hotelesTotales = [];
        $vuelosTotales = [];
        $trasladosTotales = [];
        $excursionesTotales = [];
        $paquetesTotales = [];
        $vehiculosTotales = [];
        $ferriesTotales = [];
        $otrosTotales = [];

        if (!empty($fichasIds)) {
            $hotelesTotales = DB::table('hotel_venta')
                ->whereIn('id_venta', $fichasIds)
                ->select('id_venta', DB::raw('SUM((precio_noche_adulto * IF(adultos > 0, adultos, 1) + precio_noche_adolescente * IFNULL(adolescente, 0) + precio_noche_nino * IF(IFNULL(ninos, 0) > IFNULL(ninos_gratis, 0), IFNULL(ninos, 0) - IFNULL(ninos_gratis, 0), 0)) * IF(IF(noches > 0, noches, 1) > IFNULL(noches_gratis, 0), IF(noches > 0, noches, 1) - IFNULL(noches_gratis, 0), 1)) as total'))
                ->groupBy('id_venta')
                ->pluck('total', 'id_venta');

            $vuelosTotales = DB::table('vuelo_venta')
                ->whereIn('id_venta', $fichasIds)
                ->select('id_venta', DB::raw('SUM(precio_adulto * IF(adultos > 0, adultos, 1) + precio_nino * IFNULL(ninos, 0) + precio_infante * IFNULL(infantes, 0)) as total'))
                ->groupBy('id_venta')
                ->pluck('total', 'id_venta');

            $trasladosTotales = DB::table('traslado_venta')
                ->whereIn('id_venta', $fichasIds)
                ->select('id_venta', DB::raw('SUM(precio_historico) as total'))
                ->groupBy('id_venta')
                ->pluck('total', 'id_venta');

            $excursionesTotales = DB::table('excursion_venta')
                ->whereIn('id_venta', $fichasIds)
                ->select('id_venta', DB::raw('SUM(precio_adulto * IF(adultos > 0, adultos, 1) + precio_nino * IFNULL(ninos, 0)) as total'))
                ->groupBy('id_venta')
                ->pluck('total', 'id_venta');

            $paquetesTotales = DB::table('paquete_venta')
                ->whereIn('id_venta', $fichasIds)
                ->select('id_venta', DB::raw('SUM(precio_adulto * IF(adultos > 0, adultos, 1) + precio_nino * IFNULL(ninos, 0)) as total'))
                ->groupBy('id_venta')
                ->pluck('total', 'id_venta');

            $vehiculosTotales = DB::table('vehiculo_venta')
                ->whereIn('id_venta', $fichasIds)
                ->select('id_venta', DB::raw('SUM(precio_unitario * IF(dias > 0, dias, 1)) as total'))
                ->groupBy('id_venta')
                ->pluck('total', 'id_venta');

            $ferriesTotales = DB::table('ferry_venta')
                ->whereIn('id_venta', $fichasIds)
                ->select('id_venta', DB::raw('SUM(precio_adulto * IF(adultos > 0, adultos, 1) + precio_nino * IFNULL(ninos, 0) + precio_vehiculo * IFNULL(vehiculos, 0)) as total'))
                ->groupBy('id_venta')
                ->pluck('total', 'id_venta');

            $otrosTotales = DB::table('otro_venta')
                ->whereIn('id_venta', $fichasIds)
                ->select('id_venta', DB::raw('SUM(precio) as total'))
                ->groupBy('id_venta')
                ->pluck('total', 'id_venta');
        }

        $fichasRecientes = [];
        foreach ($fichasRows as $f) {
            $fId = $f->id;
            $rawTotal = (float)($hotelesTotales[$fId] ?? 0)
                + (float)($vuelosTotales[$fId] ?? 0)
                + (float)($trasladosTotales[$fId] ?? 0)
                + (float)($excursionesTotales[$fId] ?? 0)
                + (float)($paquetesTotales[$fId] ?? 0)
                + (float)($vehiculosTotales[$fId] ?? 0)
                + (float)($ferriesTotales[$fId] ?? 0)
                + (float)($otrosTotales[$fId] ?? 0);

            $totalUSD = max(0, $rawTotal - (float)($f->descuento_monto ?? 0));

            $estRaw = strtolower(trim((string)$f->estado));
            $color = 'green';
            $tipo = 'venta';
            $estadoDisplay = 'Venta';

            if (str_contains($estRaw, 'nota') || str_contains($estRaw, 'credito') || str_contains($estRaw, 'crédito')) {
                $color = 'red';
                $tipo = 'nota_credito';
                $estadoDisplay = 'Nota de Crédito';
            } elseif (str_contains($estRaw, 'cotiz')) {
                $color = 'orange';
                $tipo = 'cotizacion';
                $estadoDisplay = 'Cotización';
            } else {
                $color = 'green';
                $tipo = 'venta';
                $estadoDisplay = 'Venta';
            }

            $scope = 'agencia';
            if (strtolower((string)$f->user_level) === 'freelancer' || !empty($f->user_id_freelancer)) {
                $scope = 'freelancer';
            } elseif (!empty($f->user_id_aliado)) {
                $scope = 'aliados';
            }

            $cliente = !empty($f->cliente_nombre) ? $f->cliente_nombre : 'Cliente General';
            $fecha = !empty($f->fecha_creacion) ? \Carbon\Carbon::parse($f->fecha_creacion)->format('d/m/Y') : '';

            $fichasRecientes[] = [
                'id' => $f->id,
                'numero_ficha' => $f->numero_ficha,
                'cliente' => $cliente,
                'fecha' => $fecha,
                'total' => round($totalUSD, 2),
                'amount' => round($totalUSD) . ' USD',
                'estado' => $estadoDisplay,
                'color' => $color,
                'tipo' => $tipo,
                'scope' => $scope,
            ];
        }

        return response()->json([
            'success' => true,
            'rango_fecha' => $rangoFecha,
            'start_label' => $startLabel,
            'end_label' => $endLabel,
            'fecha_inicio' => $startDate->toDateString(),
            'fecha_fin' => $endDate->toDateString(),
            'top_ventas' => $items,
            'clientes' => [
                'frecuentes' => $clientesFrecuentes,
                'nuevos' => $clientesNuevos,
                'total' => $clientesFrecuentes + $clientesNuevos,
            ],
            'ventas_kpi' => [
                'confirmadas' => $ventasConfirmadas,
                'anuladas' => $ventasAnuladas,
                'total' => $ventasConfirmadas + $ventasAnuladas,
            ],
            'speed' => $speedData,
            'trimestral' => $trimestralData,
            'fichas_recientes' => $fichasRecientes,
        ]);
    }

    /**
     * Listado detallado de clientes (Frecuentes vs Nuevos),
     * gastos acumulados, productos/servicios más comprados y cotizados.
     */
    public function clientes(Request $request): JsonResponse
    {
        $currentUser = $request->user();
        $userLevel = strtolower(trim($currentUser?->level ?? ''));
        $isFreelancer = $userLevel === 'freelancer' || !empty($currentUser?->id_freelancer);
        $isAliado = $userLevel === 'aliado' || !empty($currentUser?->id_aliado);
        $isAsesor = $userLevel === 'asesor';
        $canViewAll = in_array($userLevel, ['admin', 'administrador', 'lider', 'líder', 'operativo', 'administracion', 'administración', 'contabilidad', 'tarifas']);

        $tipo = strtolower(trim((string)$request->input('tipo', 'todos'))); // todos | frecuente | nuevo
        $search = strtolower(trim((string)$request->input('search', '')));
        $sort = strtolower(trim((string)$request->input('sort', 'gasto_desc')));
        $page = max(1, (int)$request->input('page', 1));
        $perPage = min(50, max(5, (int)$request->input('per_page', 10)));

        $whereDate = "";
        $params = [];

        if ($request->filled('fecha_inicio') && $request->filled('fecha_fin')) {
            $startDate = Carbon::parse($request->input('fecha_inicio'))->startOfDay()->toDateTimeString();
            $endDate = Carbon::parse($request->input('fecha_fin'))->endOfDay()->toDateTimeString();
            $whereDate = " AND v.fecha_creacion BETWEEN ? AND ? ";
            $params[] = $startDate;
            $params[] = $endDate;
        }

        $userCondition = "";
        if ($isFreelancer && $currentUser) {
            $userCondition = " AND v.id_user = ? ";
            $params[] = $currentUser->id;
        } elseif ($isAliado && $currentUser) {
            if (!empty($currentUser->id_aliado)) {
                $userCondition = " AND (u.id_aliado = ? OR v.id_user = ?) ";
                $params[] = $currentUser->id_aliado;
                $params[] = $currentUser->id;
            } else {
                $userCondition = " AND v.id_user = ? ";
                $params[] = $currentUser->id;
            }
        } elseif (($isAsesor || !$canViewAll) && $currentUser) {
            $userCondition = " AND v.id_user = ? ";
            $params[] = $currentUser->id;
        }

        // Obtener las relaciones persona_venta -> venta filtradas por rol/fecha
        $rows = DB::select("
            SELECT 
                CONCAT(TRIM(LOWER(p.nombres)), ' ', TRIM(LOWER(COALESCE(p.apellidos, '')))) as nombre_key,
                TRIM(CONCAT(TRIM(p.nombres), ' ', TRIM(COALESCE(p.apellidos, '')))) as nombre_display,
                p.tipo_documento,
                p.documento,
                p.telefono,
                p.correo,
                p.principal,
                v.id as id_venta,
                v.estado,
                v.fecha_creacion,
                h.total_ocurrencias
            FROM persona_venta p
            JOIN ventas v ON p.id_venta = v.id
            LEFT JOIN user u ON v.id_user = u.id
            JOIN (
                SELECT 
                    CONCAT(TRIM(LOWER(nombres)), ' ', TRIM(LOWER(COALESCE(apellidos, '')))) as nombre_key,
                    COUNT(*) as total_ocurrencias
                FROM persona_venta
                WHERE nombres IS NOT NULL AND TRIM(nombres) != ''
                GROUP BY CONCAT(TRIM(LOWER(nombres)), ' ', TRIM(LOWER(COALESCE(apellidos, ''))))
            ) h ON CONCAT(TRIM(LOWER(p.nombres)), ' ', TRIM(LOWER(COALESCE(p.apellidos, '')))) = h.nombre_key
            WHERE p.nombres IS NOT NULL AND TRIM(p.nombres) != ''
            {$whereDate}
            {$userCondition}
        ", $params);

        // Agrupar por nombre_key
        $clientsMap = [];
        $allVentaIds = [];

        foreach ($rows as $r) {
            $key = trim($r->nombre_key);
            if ($key === '') continue;

            if (!isset($clientsMap[$key])) {
                $isFrecuente = ((int)$r->total_ocurrencias) > 1;
                $clientsMap[$key] = [
                    'key' => $key,
                    'nombre' => $r->nombre_display,
                    'tipo_cliente' => $isFrecuente ? 'frecuente' : 'nuevo',
                    'ocurrencias' => (int)$r->total_ocurrencias,
                    'documento' => '',
                    'telefono' => '',
                    'correo' => '',
                    'venta_ids' => [],
                    'ventas_confirmadas' => 0,
                    'cotizaciones' => 0,
                    'ultima_fecha' => null,
                ];
            }

            if (empty($clientsMap[$key]['documento']) && !empty($r->documento)) {
                $doc = trim((string)$r->documento);
                $tdoc = trim((string)($r->tipo_documento ?? ''));
                $clientsMap[$key]['documento'] = $tdoc !== '' ? "{$tdoc}-{$doc}" : $doc;
            }
            if (empty($clientsMap[$key]['telefono']) && !empty($r->telefono)) {
                $clientsMap[$key]['telefono'] = trim((string)$r->telefono);
            }
            if (empty($clientsMap[$key]['correo']) && !empty($r->correo)) {
                $clientsMap[$key]['correo'] = trim((string)$r->correo);
            }

            $vId = (int)$r->id_venta;
            if (!isset($clientsMap[$key]['venta_ids'][$vId])) {
                $clientsMap[$key]['venta_ids'][$vId] = true;
                $allVentaIds[$vId] = true;

                $est = strtolower(trim((string)$r->estado));
                if ($est === 'venta') {
                    $clientsMap[$key]['ventas_confirmadas']++;
                } elseif (str_contains($est, 'cotiz')) {
                    $clientsMap[$key]['cotizaciones']++;
                }

                if (!empty($r->fecha_creacion)) {
                    if ($clientsMap[$key]['ultima_fecha'] === null || $r->fecha_creacion > $clientsMap[$key]['ultima_fecha']) {
                        $clientsMap[$key]['ultima_fecha'] = $r->fecha_creacion;
                    }
                }
            }
        }

        $ventaIdsList = array_keys($allVentaIds);

        // Precalcular pagos (gastos acumulados) por id_venta
        $pagosPorVenta = [];
        // Precalcular conteo de servicios por id_venta
        $serviciosPorVenta = [];

        if (!empty($ventaIdsList)) {
            $chunks = array_chunk($ventaIdsList, 1000);
            foreach ($chunks as $chunk) {
                $pagoRows = DB::table('pago_venta')
                    ->whereIn('id_venta', $chunk)
                    ->select(
                        'id_venta',
                        DB::raw("ROUND(SUM(
                            CASE 
                                WHEN moneda_pago = 'EUR' THEN COALESCE(monto_original, monto_usd, 0)
                                WHEN moneda_pago = 'USD' THEN COALESCE(monto_original, monto_usd, 0)
                                ELSE COALESCE(monto_usd, 0)
                            END
                        ), 2) as total_usd")
                    )
                    ->groupBy('id_venta')
                    ->get();

                foreach ($pagoRows as $pr) {
                    $pagosPorVenta[(int)$pr->id_venta] = (float)$pr->total_usd;
                }

                $serviceTables = [
                    'Hoteles' => 'hotel_venta',
                    'Vuelos' => 'vuelo_venta',
                    'Traslados' => 'traslado_venta',
                    'Excursiones' => 'excursion_venta',
                    'Paquetes' => 'paquete_venta',
                    'Vehículos' => 'vehiculo_venta',
                    'Ferries' => 'ferry_venta',
                    'Otros' => 'otro_venta',
                ];

                foreach ($serviceTables as $label => $table) {
                    $svcRows = DB::table($table)
                        ->whereIn('id_venta', $chunk)
                        ->select('id_venta', DB::raw('COUNT(*) as cnt'))
                        ->groupBy('id_venta')
                        ->get();

                    foreach ($svcRows as $sr) {
                        $vid = (int)$sr->id_venta;
                        if (!isset($serviciosPorVenta[$vid])) {
                            $serviciosPorVenta[$vid] = [];
                        }
                        $serviciosPorVenta[$vid][$label] = ($serviciosPorVenta[$vid][$label] ?? 0) + (int)$sr->cnt;
                    }
                }
            }
        }

        // Resumen global y armado de registros
        $totalFrecuentes = 0;
        $totalNuevos = 0;
        $totalGastoGlobal = 0.0;
        $globalServicios = [];
        $allClients = [];

        foreach ($clientsMap as $c) {
            if ($c['tipo_cliente'] === 'frecuente') {
                $totalFrecuentes++;
            } else {
                $totalNuevos++;
            }

            $gastoAcumulado = 0.0;
            $clientServicios = [];
            foreach (array_keys($c['venta_ids']) as $vid) {
                $gastoAcumulado += ($pagosPorVenta[$vid] ?? 0.0);
                if (!empty($serviciosPorVenta[$vid])) {
                    foreach ($serviciosPorVenta[$vid] as $sName => $sCnt) {
                        $clientServicios[$sName] = ($clientServicios[$sName] ?? 0) + $sCnt;
                        $globalServicios[$sName] = ($globalServicios[$sName] ?? 0) + $sCnt;
                    }
                }
            }

            $totalGastoGlobal += $gastoAcumulado;

            arsort($clientServicios);
            $topSvcName = !empty($clientServicios) ? array_key_first($clientServicios) : null;
            $topSvcCount = $topSvcName ? $clientServicios[$topSvcName] : 0;

            $allClients[] = [
                'nombre' => $c['nombre'],
                'tipo_cliente' => $c['tipo_cliente'],
                'ocurrencias' => $c['ocurrencias'],
                'documento' => $c['documento'],
                'telefono' => $c['telefono'],
                'correo' => $c['correo'],
                'total_fichas' => count($c['venta_ids']),
                'ventas_confirmadas' => $c['ventas_confirmadas'],
                'cotizaciones' => $c['cotizaciones'],
                'gasto_acumulado' => round($gastoAcumulado, 2),
                'ultima_fecha' => $c['ultima_fecha'] ? Carbon::parse($c['ultima_fecha'])->format('d/m/Y') : '',
                'ultima_fecha_raw' => $c['ultima_fecha'] ?? '',
                'producto_top' => $topSvcName,
                'producto_top_count' => $topSvcCount,
                'servicios' => $clientServicios,
            ];
        }

        // Filtrado por tipo y búsqueda
        $filtered = array_values(array_filter($allClients, function ($item) use ($tipo, $search) {
            if ($tipo === 'frecuente' && $item['tipo_cliente'] !== 'frecuente') return false;
            if ($tipo === 'nuevo' && $item['tipo_cliente'] !== 'nuevo') return false;

            if ($search !== '') {
                $haystack = strtolower(
                    $item['nombre'] . ' ' .
                    $item['documento'] . ' ' .
                    $item['telefono'] . ' ' .
                    $item['correo'] . ' ' .
                    ($item['producto_top'] ?? '')
                );
                if (!str_contains($haystack, $search)) return false;
            }
            return true;
        }));

        // Ordenamiento
        usort($filtered, function ($a, $b) use ($sort) {
            return match ($sort) {
                'fichas_desc' => $b['total_fichas'] <=> $a['total_fichas'] ?: $b['gasto_acumulado'] <=> $a['gasto_acumulado'],
                'reciente_desc' => strcmp($b['ultima_fecha_raw'], $a['ultima_fecha_raw']),
                'nombre_asc' => strcasecmp($a['nombre'], $b['nombre']),
                default => $b['gasto_acumulado'] <=> $a['gasto_acumulado'] ?: $b['total_fichas'] <=> $a['total_fichas'],
            };
        });

        $totalFiltered = count($filtered);
        $lastPage = max(1, (int)ceil($totalFiltered / $perPage));
        $safePage = min($page, $lastPage);
        $offset = ($safePage - 1) * $perPage;
        $paginated = array_slice($filtered, $offset, $perPage);

        arsort($globalServicios);
        $topServiciosList = [];
        $totalServiciosCount = array_sum($globalServicios);
        foreach ($globalServicios as $sName => $sCnt) {
            $topServiciosList[] = [
                'nombre' => $sName,
                'cantidad' => $sCnt,
                'porcentaje' => $totalServiciosCount > 0 ? round(($sCnt / $totalServiciosCount) * 100, 1) : 0,
            ];
        }

        return response()->json([
            'success' => true,
            'summary' => [
                'total_clientes' => $totalFrecuentes + $totalNuevos,
                'frecuentes' => $totalFrecuentes,
                'nuevos' => $totalNuevos,
                'gasto_acumulado_total' => round($totalGastoGlobal, 2),
                'top_servicios' => $topServiciosList,
            ],
            'data' => $paginated,
            'meta' => [
                'current_page' => $safePage,
                'per_page' => $perPage,
                'total' => $totalFiltered,
                'last_page' => $lastPage,
            ],
        ]);
    }
}
