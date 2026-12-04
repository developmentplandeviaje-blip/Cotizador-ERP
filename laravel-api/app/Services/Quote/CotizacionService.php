<?php

namespace App\Services\Quote;

use App\Models\Catalog\Aerolinea;
use App\Models\Catalog\Excursion;
use App\Models\Catalog\Hotel;
use App\Models\Catalog\Paquete;
use App\Models\Catalog\Traslado;
use App\Models\Catalog\Ubicacion;
use App\Models\Catalog\Vehiculo;
use App\Models\Catalog\VehiculoAgencia;
use App\Models\Quote\CotizacionRapida;
use App\Models\Quote\ExcursionVenta;
use App\Models\Quote\FerryVenta;
use App\Models\Quote\HotelVenta;
use App\Models\Quote\OtroVenta;
use App\Models\Quote\PaqueteVenta;
use App\Models\Quote\PersonaVenta;
use App\Models\Quote\Referido;
use App\Models\Quote\TrasladoVenta;
use App\Models\Quote\VehiculoVenta;
use App\Models\Quote\Venta;
use App\Models\Quote\VueloVenta;
use App\Models\SiteSetting;
use App\Models\User;
use App\Services\Catalog\PricingEngine;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CotizacionService
{
    public function __construct(private readonly PricingEngine $pricingEngine) {}

    /**
     * Obtiene los catálogos de productos para el cotizador,
     * aplicando enmascaramiento de costos netos si el usuario es Freelancer (US-03).
     */
    public function getCatalogos(User $user): array
    {
        $isFreelancer = ($user->level === 'Freelancer' || !empty($user->id_freelancer));

        $ubicaciones = Ubicacion::orderBy('ubicacion')->get();
        $hoteles = Hotel::with(['habitaciones.tarifas'])
            ->where('status', true)
            ->orderBy('nombre')
            ->get();
        $aerolineas = Aerolinea::orderByRaw("CASE tipo WHEN 'nacional' THEN 0 WHEN 'internacional' THEN 1 ELSE 2 END")
            ->orderBy('nombre')
            ->get();
        $excursiones = Excursion::orderBy('tipo_excursion')->get();
        $paquetes = Paquete::orderBy('paquete')->get();

        $traslados = Traslado::orderByDesc('destacado')->orderBy('ruta_origen')->get();
        $vehiculos = Vehiculo::with(['tarifas', 'agencia.ubicacion'])->orderBy('marca')->get();
        $vehiculoAgencias = VehiculoAgencia::with('ubicacion')->orderBy('agencia')->get();


        if ($isFreelancer) {
            $hoteles->each(function ($hotel) {
                if ($hotel->habitaciones) {
                    $hotel->habitaciones->each(function ($hab) {
                        if ($hab->tarifas) {
                            $hab->tarifas->makeHidden([
                                'costo_noche_adulto',
                                'costo_noche_adolescente',
                                'costo_noche_nino',
                            ]);
                        }
                    });
                }
            });

            $excursiones->makeHidden(['costo_adulto', 'costo_nino']);
            $paquetes->makeHidden(['costo_adulto', 'costo_nino']);
            $traslados->makeHidden(['costo_adulto', 'costo_nino', 'costo']);
            $vehiculos->each(function ($vehiculo) {
                if ($vehiculo->tarifas) {
                    $vehiculo->tarifas->makeHidden(['costo']);
                }
            });
        }

        return [
            'ubicaciones' => $ubicaciones,
            'hoteles' => $hoteles,
            'aerolineas' => $aerolineas,
            'excursiones' => $excursiones,
            'paquetes' => $paquetes,
            'traslados' => $traslados,
            'vehiculos' => $vehiculos,
            'vehiculo_agencias' => $vehiculoAgencias,
            'is_freelancer' => $isFreelancer,
            'configuracion_cierre' => $this->getConfiguracionCierre(),
        ];
    }

    /**
     * Obtiene la configuración global de horario de cierre y limpieza de pestañas.
     */
    public function getConfiguracionCierre(): array
    {
        $raw = SiteSetting::get('cotizacion_horario_cierre', null);
        if ($raw) {
            $decoded = json_decode($raw, true);
            if (is_array($decoded)) {
                return array_merge([
                    'activo' => false,
                    'hora' => '18:00',
                    'dias' => 'todos',
                    'manual_timestamp' => null,
                ], $decoded);
            }
        }
        return [
            'activo' => false,
            'hora' => '18:00',
            'dias' => 'todos',
            'manual_timestamp' => null,
        ];
    }

    /**
     * Guarda la configuración global de horario de cierre y limpieza de pestañas (Admin/Gerente).
     */
    public function guardarConfiguracionCierre(array $data): array
    {
        $current = $this->getConfiguracionCierre();
        $updated = [
            'activo' => isset($data['activo']) ? (bool) $data['activo'] : $current['activo'],
            'hora' => !empty($data['hora']) ? trim($data['hora']) : $current['hora'],
            'dias' => in_array($data['dias'] ?? '', ['todos', 'laborales']) ? $data['dias'] : $current['dias'],
            'manual_timestamp' => !empty($data['forzar_limpieza_ahora'])
                ? round(microtime(true) * 1000)
                : ($current['manual_timestamp'] ?? null),
            'updated_at' => now()->toIso8601String(),
        ];

        SiteSetting::set('cotizacion_horario_cierre', json_encode($updated));
        return $updated;
    }

    /**
     * Valida código de referido en modo pasivo ($0.00 descuento) según US-01.
     */
    public function validarReferido(string $codigo): array
    {
        $referido = Referido::where('codigo', trim($codigo))->first();

        if (!$referido) {
            throw ValidationException::withMessages([
                'codigo' => ['El código de referido no existe o se encuentra inactivo.'],
            ]);
        }

        return [
            'valido' => true,
            'data' => [
                'id' => $referido->id,
                'codigo' => $referido->codigo,
                'nombre' => $referido->nombre,
            ],
            'descuento_aplicado' => 0.00,
        ];
    }

    /**
     * Busca información de un pasajero por documento para autocompletado (US-04).
     */
    public function buscarCliente(string $documento): ?PersonaVenta
    {
        return PersonaVenta::where('documento', trim($documento))
            ->latest('id')
            ->first();
    }

    protected function normalizarDatetimeParaDb(?string $raw, ?string $fallback = null): ?string
    {
        if (empty($raw) || !is_string($raw)) {
            return $fallback;
        }
        $clean = str_replace('T', ' ', trim($raw));
        $datePart = substr($clean, 0, 10);
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $datePart)) {
            return $fallback;
        }
        $timePart = strlen($clean) >= 16 ? substr($clean, 11, 5) : '00:00';
        if (!preg_match('/^\d{2}:\d{2}$/', $timePart)) {
            $timePart = '00:00';
        }
        return "{$datePart} {$timePart}:00";
    }

    /**
     * Guarda una cotización formal atómicamente con todos sus productos asociados.
     */
    public function crearCotizacion(User $user, array $data): Venta
    {
        return DB::transaction(function () use ($user, $data) {
            $venta = Venta::create([
                'id_user' => $user->id,
                'id_referidos' => $data['id_referidos'] ?? null,
                'numero_ficha' => 'PENDING',
                'localizador' => 'PENDING',
                'estado' => 'Cotizacion',
                'tipo_pago' => $data['tipo_pago'] ?? 'Total',
                'checkin' => $data['checkin'] ?? null,
                'checkout' => $data['checkout'] ?? null,
                'fecha_limite_hotel' => $data['fecha_limite_hotel'] ?? now()->addDays(3)->toDateTimeString(),
                'fecha_limite_cliente' => $data['fecha_limite_cliente'] ?? now()->addDays(2)->toDateTimeString(),
                'descuento_porcentaje' => $data['descuento_porcentaje'] ?? null,
                'descuento_monto' => $data['descuento_monto'] ?? 0.00,
                'descuento_referidos_monto' => $data['descuento_referidos_monto'] ?? 0.00,
                'observacion' => $data['observacion'] ?? null,
                'fecha_creacion' => now(),
            ]);
            $numeroFicha = Venta::formatearNumeroFicha($user, $venta->id);
            $venta->update([
                'numero_ficha' => $numeroFicha,
                'localizador' => $numeroFicha,
            ]);
            $localizador = $numeroFicha;

            // Cliente principal
            if (!empty($data['cliente'])) {
                $cliente = $data['cliente'];
                PersonaVenta::create([
                    'id_venta' => $venta->id,
                    'nombres' => $cliente['nombres'] ?? '',
                    'apellidos' => $cliente['apellidos'] ?? '',
                    'tipo_documento' => $cliente['tipo_documento'] ?? 'V',
                    'documento' => $cliente['documento'] ?? '',
                    'edad' => $cliente['edad'] ?? 0,
                    'telefono' => $cliente['telefono'] ?? '',
                    'correo' => $cliente['correo'] ?? '',
                    'principal' => 1,
                ]);
            }

            // Pasajeros adicionales
            if (!empty($data['pasajeros']) && is_array($data['pasajeros'])) {
                foreach ($data['pasajeros'] as $pasajero) {
                    PersonaVenta::create([
                        'id_venta' => $venta->id,
                        'nombres' => $pasajero['nombres'] ?? '',
                        'apellidos' => $pasajero['apellidos'] ?? '',
                        'tipo_documento' => $pasajero['tipo_documento'] ?? 'V',
                        'documento' => $pasajero['documento'] ?? '',
                        'edad' => $pasajero['edad'] ?? 0,
                        'telefono' => $pasajero['telefono'] ?? '',
                        'correo' => $pasajero['correo'] ?? '',
                        'principal' => 0,
                    ]);
                }
            }

            // Guardar Ítems: Hoteles
            if (!empty($data['hoteles']) && is_array($data['hoteles'])) {
                foreach ($data['hoteles'] as $h) {
                    $hotel = Hotel::find($h['id_hotel']);
                    $hotelData = $this->pricingEngine->normalizeHotelAdolescentPassengers(
                        $h,
                        $hotel?->edad_adolescentes,
                        $user->level === 'Freelancer' || !empty($user->id_freelancer)
                    );
                    HotelVenta::create([
                        'id_venta' => $venta->id,
                        'id_hotel' => $hotelData['id_hotel'],
                        'id_habitacion' => $hotelData['id_habitacion'] ?? 0,
                        'tipo' => $hotelData['tipo'] ?? 'Habitacion',
                        'moneda' => $hotelData['moneda'] ?? $h['moneda'] ?? 'USD',
                        'noches' => $hotelData['noches'] ?? 1,
                        'adultos' => $hotelData['adultos'] ?? 0,
                        'adolescente' => $hotelData['adolescente'] ?? 0,
                        'ninos' => $hotelData['ninos'] ?? 0,
                        'infantes' => $hotelData['infantes'] ?? 0,
                        'costo_noche_adulto' => $hotelData['costo_noche_adulto'] ?? 0,
                        'costo_noche_adolescente' => $hotelData['costo_noche_adolescente'] ?? 0,
                        'costo_noche_nino' => $hotelData['costo_noche_nino'] ?? 0,
                        'precio_noche_adulto' => $hotelData['precio_noche_adulto'] ?? 0,
                        'precio_noche_adolescente' => $hotelData['precio_noche_adolescente'] ?? 0,
                        'precio_noche_nino' => $hotelData['precio_noche_nino'] ?? 0,
                        'localizador' => $hotelData['localizador'] ?? $localizador,
                        'fecha_checkin' => $hotelData['fecha_checkin'] ?? $venta->checkin,
                        'fecha_checkout' => $hotelData['fecha_checkout'] ?? $venta->checkout,
                        'estado' => 'Pendiente',
                        'fecha_limite' => $hotelData['fecha_limite'] ?? now()->addDays(2)->toDateTimeString(),
                        'precio_noche_adulto_descuento' => $hotelData['precio_noche_adulto_descuento'] ?? 0,

                        'precio_noche_adolescente_descuento' => $hotelData['precio_noche_adolescente_descuento'] ?? 0,
                        'precio_noche_nino_descuento' => $hotelData['precio_noche_nino_descuento'] ?? 0,
                        'total_descuento' => $hotelData['total_descuento'] ?? 0,
                        'ninos_gratis' => max(0, (int)($hotelData['ninos_gratis'] ?? 0)),
                        'noches_gratis' => max(0, (int)($hotelData['noches_gratis'] ?? 0)),
                        'promocion' => !empty($hotelData['promocion']) ? 1 : 0,
                    ]);
                }
            }

            // Guardar Ítems: Vuelos
            if (!empty($data['vuelos']) && is_array($data['vuelos'])) {
                foreach ($data['vuelos'] as $v) {
                    $idAerolinea = !empty($v['id_aerolinea']) ? (int)$v['id_aerolinea'] : 0;
                    if ($idAerolinea <= 0) continue;
                    VueloVenta::create([
                        'id_venta' => $venta->id,
                        'id_aerolinea' => $idAerolinea,
                        'itinerario' => $v['itinerario'] ?? '',
                        'localizador' => $v['localizador'] ?? $localizador,
                        'adultos' => $v['adultos'] ?? 0,
                        'ninos' => $v['ninos'] ?? 0,
                        'infantes' => $v['infantes'] ?? 0,
                        'costo_adulto' => $v['costo_adulto'] ?? 0,
                        'costo_nino' => $v['costo_nino'] ?? 0,
                        'costo_infante' => $v['costo_infante'] ?? 0,
                        'precio_adulto' => $v['precio_adulto'] ?? 0,
                        'precio_nino' => $v['precio_nino'] ?? 0,
                        'precio_infante' => $v['precio_infante'] ?? 0,
                        'fecha_vuelo' => $this->normalizarDatetimeParaDb($v['fecha_vuelo'] ?? null, now()->format('Y-m-d') . ' 00:00:00'),
                        'fecha_retorno' => $this->normalizarDatetimeParaDb($v['fecha_retorno'] ?? null, null),
                        'boleto_internacional' => $v['boleto_internacional'] ?? 0,
                        'comision_internacional' => $v['comision_internacional'] ?? 0,
                    ]);
                }
            }

            // Guardar Ítems: Excursiones
            if (!empty($data['excursiones']) && is_array($data['excursiones'])) {
                foreach ($data['excursiones'] as $e) {
                    $idExcursion = !empty($e['id_excursion']) ? (int)$e['id_excursion'] : 0;
                    if ($idExcursion <= 0) continue;
                    ExcursionVenta::create([
                        'id_venta' => $venta->id,
                        'id_excursion' => $idExcursion,
                        'fecha' => $e['fecha'] ?? '',
                        'adultos' => $e['adultos'] ?? 0,
                        'ninos' => $e['ninos'] ?? 0,
                        'infantes' => $e['infantes'] ?? 0,
                        'costo_adulto' => $e['costo_adulto'] ?? 0,
                        'costo_nino' => $e['costo_nino'] ?? 0,
                        'precio_adulto' => $e['precio_adulto'] ?? 0,
                        'precio_nino' => $e['precio_nino'] ?? 0,
                        'total_descuento' => $e['total_descuento'] ?? 0,
                        'estado' => 'Pendiente',
                    ]);
                }
            }

            // Guardar Ítems: Paquetes
            if (!empty($data['paquetes']) && is_array($data['paquetes'])) {
                foreach ($data['paquetes'] as $p) {
                    $idPaquete = !empty($p['id_paquete']) ? (int)$p['id_paquete'] : 0;
                    if ($idPaquete <= 0) continue;
                    PaqueteVenta::create([
                        'id_venta' => $venta->id,
                        'id_paquete' => $idPaquete,
                        'fecha' => $p['fecha'] ?? '',
                        'adultos' => $p['adultos'] ?? 0,
                        'ninos' => $p['ninos'] ?? 0,
                        'infantes' => $p['infantes'] ?? 0,
                        'costo_adulto' => $p['costo_adulto'] ?? 0,
                        'costo_nino' => $p['costo_nino'] ?? 0,
                        'precio_adulto' => $p['precio_adulto'] ?? 0,
                        'precio_nino' => $p['precio_nino'] ?? 0,
                        'total_descuento' => $p['total_descuento'] ?? 0,
                    ]);
                }
            }

            // Guardar Ítems: Traslados
            if (!empty($data['traslados']) && is_array($data['traslados'])) {
                foreach ($data['traslados'] as $t) {
                    $idTraslado = !empty($t['id_traslado']) ? (int)$t['id_traslado'] : 0;
                    if ($idTraslado <= 0) continue;
                    TrasladoVenta::create([
                        'id_venta' => $venta->id,
                        'id_traslado' => $idTraslado,
                        'id_chofer' => $t['id_chofer'] ?? null,
                        'id_vuelo' => $t['id_vuelo'] ?? null,
                        'fecha_traslado' => $this->normalizarDatetimeParaDb($t['fecha_traslado'] ?? null, now()->format('Y-m-d') . ' 00:00:00'),
                        'fecha_retorno' => $this->normalizarDatetimeParaDb($t['fecha_retorno'] ?? null, null),
                        'adultos' => $t['adultos'] ?? 0,
                        'ninos' => $t['ninos'] ?? 0,
                        'infantes' => $t['infantes'] ?? 0,
                        'costo_historico' => $t['costo_historico'] ?? 0,
                        'precio_historico' => $t['precio_historico'] ?? 0,
                        'total_descuento' => $t['total_descuento'] ?? 0,
                        'observacion' => $t['observacion'] ?? null,
                    ]);
                }
            }

            // Guardar Ítems: Vehículos
            if (!empty($data['vehiculos']) && is_array($data['vehiculos'])) {
                foreach ($data['vehiculos'] as $veh) {
                    $idVehiculo = !empty($veh['id_vehiculo']) ? (int)$veh['id_vehiculo'] : 0;
                    if ($idVehiculo <= 0) continue;
                    VehiculoVenta::create([
                        'id_venta' => $venta->id,
                        'id_vehiculo' => $idVehiculo,
                        'desde' => $veh['desde'] ?? now()->toDateTimeString(),
                        'hasta' => $veh['hasta'] ?? now()->addDays(1)->toDateTimeString(),
                        'dias' => $veh['dias'] ?? 1,
                        'costo' => $veh['costo'] ?? 0,
                        'precio_unitario' => $veh['precio_unitario'] ?? 0,
                        'observacion' => $veh['observacion'] ?? null,
                    ]);
                }
            }

            // Guardar Ítems: Ferries
            if (!empty($data['ferries']) && is_array($data['ferries'])) {
                foreach ($data['ferries'] as $f) {
                    FerryVenta::create([
                        'id_venta' => $venta->id,
                        'ruta' => $f['ruta'] ?? '',
                        'clase' => $f['clase'] ?? '',
                        'adultos' => $f['adultos'] ?? 0,
                        'ninos' => $f['ninos'] ?? 0,
                        'infantes' => $f['infantes'] ?? 0,
                        'vehiculos' => $f['vehiculos'] ?? 0,
                        'itinerario' => $f['itinerario'] ?? '',
                        'fecha_salida' => $this->normalizarDatetimeParaDb($f['fecha_salida'] ?? null, null),
                        'fecha_retorno' => $this->normalizarDatetimeParaDb($f['fecha_retorno'] ?? null, null),
                        'costo_adulto' => $f['costo_adulto'] ?? 0,
                        'costo_nino' => $f['costo_nino'] ?? 0,
                        'costo_infante' => $f['costo_infante'] ?? 0,
                        'costo_vehiculo' => $f['costo_vehiculo'] ?? 0,
                        'precio_adulto' => $f['precio_adulto'] ?? 0,
                        'precio_nino' => $f['precio_nino'] ?? 0,
                        'precio_infante' => $f['precio_infante'] ?? 0,
                        'precio_vehiculo' => $f['precio_vehiculo'] ?? 0,
                    ]);
                }
            }

            // Guardar Ítems: Otros
            if (!empty($data['otros']) && is_array($data['otros'])) {
                foreach ($data['otros'] as $o) {
                    OtroVenta::create([
                        'id_venta' => $venta->id,
                        'fecha' => $o['fecha'] ?? '',
                        'descripcion' => $o['descripcion'] ?? '',
                        'adultos' => $o['adultos'] ?? 0,
                        'ninos' => $o['ninos'] ?? 0,
                        'infantes' => $o['infantes'] ?? 0,
                        'costo' => $o['costo'] ?? 0,
                        'precio' => $o['precio'] ?? 0,
                        'estado' => 'Pendiente',
                    ]);
                }
            }

            return $venta->load([
                'user',
                'clientePrincipal',
                'personas',
                'hoteles.hotel',
                'hoteles.habitacion.tarifas',
                'vuelos.aerolinea',
                'excursiones.excursion',
                'paquetes.paquete',
                'traslados.traslado',
                'vehiculos.vehiculo',
                'ferries',
                'otros',
                'referido',
            ]);
        });
    }

    /**
     * Guarda una cotización rápida express en formato serializado.
     */
    public function crearCotizacionRapida(User $user, array $data): CotizacionRapida
    {
        $payload = isset($data['data']) && is_string($data['data'])
            ? $data['data']
            : json_encode($data);

        $rapida = CotizacionRapida::create([
            'id_asesor' => $user->id,
            'fecha' => now(),
            'data' => $payload,
        ]);

        return $rapida->load('asesor');
    }

    /**
     * Lista todas las cotizaciones guardadas (formales y rápidas) normalizadas para el registro de guardado.
     */
    public function listarCotizaciones(User $user, array $filters = []): array
    {
        @ini_set('memory_limit', '512M');
        @set_time_limit(120);

        $isAdmin = in_array(strtolower($user->level ?? ''), ['admin', 'administrador', 'lider', 'operativo', 'administracion', 'contabilidad']);
        $search = trim((string)($filters['search'] ?? ''));
        $fechaDesdeRaw = trim((string)($filters['fecha_desde'] ?? ''));
        $fechaHastaRaw = trim((string)($filters['fecha_hasta'] ?? ''));
        $fechaDesde = preg_match('/^\d{4}-\d{2}-\d{2}$/', $fechaDesdeRaw) ? $fechaDesdeRaw : '';
        $fechaHasta = preg_match('/^\d{4}-\d{2}-\d{2}$/', $fechaHastaRaw) ? $fechaHastaRaw : '';
        $hasSearch = $search !== '';
        $hasDateRange = $fechaDesde !== '' || $fechaHasta !== '';

        $ventasQuery = Venta::with([
            'user',
            'clientePrincipal',
            'personas',
            'hoteles.hotel',
            'hoteles.habitacion.tarifas',
            'vuelos.aerolinea',
            'excursiones.excursion',
            'paquetes.paquete',
            'traslados.traslado',
            'vehiculos.vehiculo',
            'ferries',
            'otros',
            'referido',
        ])
        ->where(function ($q) {
            $q->whereIn('estado', ['Cotizacion', 'Cotización', 'cotizacion', 'cotización'])
              ->orWhere('estado', 'like', 'Cotizac%');
        })
        ->latest('id')
        ->limit(300);

        $rapidasQuery = CotizacionRapida::with('asesor')
            ->latest('id')
            ->limit(300);

        if (!$isAdmin) {
            $ventasQuery->where('id_user', $user->id);
            $rapidasQuery->where('id_asesor', $user->id);
        }

        // Filtro por rango de fechas o ventana por defecto de últimos 4 meses
        if ($hasDateRange) {
            if ($fechaDesde !== '') {
                $ventasQuery->where('fecha_creacion', '>=', $fechaDesde . ' 00:00:00');
                $rapidasQuery->where('fecha', '>=', $fechaDesde . ' 00:00:00');
            }
            if ($fechaHasta !== '') {
                $ventasQuery->where('fecha_creacion', '<=', $fechaHasta . ' 23:59:59');
                $rapidasQuery->where('fecha', '<=', $fechaHasta . ' 23:59:59');
            }
        } elseif (!$hasSearch) {
            $cutoff = now()->subMonths(4)->startOfDay();
            $ventasQuery->where('fecha_creacion', '>=', $cutoff);
            $rapidasQuery->where('fecha', '>=', $cutoff);
        }

        if ($hasSearch) {
            $numericId = null;
            $isFormattedFicha = false;
            if (ctype_digit($search)) {
                $numericId = (int)$search;
            } elseif (preg_match('/^[A-Za-z]{2}(\d+)$/', $search, $matches)) {
                $numericId = (int)$matches[1];
                $isFormattedFicha = true;
            }

            $ventasQuery->where(function ($q) use ($search, $numericId) {
                $q->where('numero_ficha', 'like', "%{$search}%")
                  ->orWhereHas('clientePrincipal', function ($cq) use ($search) {
                      $cq->where('nombres', 'like', "%{$search}%")
                        ->orWhere('apellidos', 'like', "%{$search}%")
                        ->orWhereRaw("CONCAT(IFNULL(nombres, ''), ' ', IFNULL(apellidos, '')) LIKE ?", ["%{$search}%"])
                        ->orWhere('documento', 'like', "%{$search}%");
                  })
                  ->orWhereHas('user', function ($uq) use ($search) {
                      $uq->where('first_name', 'like', "%{$search}%")
                         ->orWhere('last_name', 'like', "%{$search}%")
                         ->orWhereRaw("CONCAT(IFNULL(first_name, ''), ' ', IFNULL(last_name, '')) LIKE ?", ["%{$search}%"]);
                  });
                if ($numericId !== null) {
                    $q->orWhere('id', $numericId);
                }
            });

            if ($isFormattedFicha && $numericId !== null) {
                // Búsqueda directa por clave primaria cuando se ingresa código de ficha (ej. DQ92765)
                $rapidasQuery->where('id', $numericId);
            } else {
                $rapidasQuery->where(function ($q) use ($search, $numericId) {
                    if ($numericId !== null) {
                        $q->where('id', $numericId)
                          ->orWhere('data', 'like', "%{$search}%");
                    } else {
                        $q->where('data', 'like', "%{$search}%")
                          ->orWhereHas('asesor', function ($aq) use ($search) {
                              $aq->where('first_name', 'like', "%{$search}%")
                                 ->orWhere('last_name', 'like', "%{$search}%")
                                 ->orWhereRaw("CONCAT(IFNULL(first_name, ''), ' ', IFNULL(last_name, '')) LIKE ?", ["%{$search}%"]);
                          });
                    }
                });
            }
        }

        $ventas = $ventasQuery->get();
        $rapidas = $rapidasQuery->get();

        $lista = [];

        // Mapear ventas (Cotizaciones formales)
        foreach ($ventas as $v) {
            $clienteP = $v->clientePrincipal;
            $nombreCliente = trim(($clienteP?->nombres ?? '') . ' ' . ($clienteP?->apellidos ?? ''));
            if (empty($nombreCliente)) {
                $nombreCliente = 'Sin cliente asignado';
            }

            $totalUSD = 0;
            $items = [];

            foreach ($v->hoteles as $h) {
                $hotelData = $this->pricingEngine->normalizeHotelAdolescentPassengers(
                    $h->toArray(),
                    $h->hotel?->edad_adolescentes,
                    $user->level === 'Freelancer' || !empty($user->id_freelancer)
                );
                $moneda = !empty($h->moneda) && $h->moneda !== 'USD' ? $h->moneda : ($h->habitacion?->tarifas?->first()?->moneda ?? $h->moneda ?? 'USD');
                $nochesH = max(1, (int)$hotelData['noches']);
                $ninosH = (int)($hotelData['ninos'] ?? 0);
                $ninosGratisH = max(0, (int)($hotelData['ninos_gratis'] ?? 0));
                $nochesGratisH = max(0, (int)($hotelData['noches_gratis'] ?? 0));
                $ninosCobrablesH = max(0, $ninosH - $ninosGratisH);
                $nochesCobrablesH = max(1, $nochesH - $nochesGratisH);
                $monto = ($hotelData['precio_noche_adulto'] * max(1, (int)$hotelData['adultos'])
                    + $hotelData['precio_noche_adolescente'] * (int)($hotelData['adolescente'] ?? 0)
                    + $hotelData['precio_noche_nino'] * $ninosCobrablesH) * $nochesCobrablesH;
                $totalUSD += $monto;
                $items[] = [
                    'tipo' => 'hotel',
                    'titulo' => 'Hotel: ' . ($h->hotel?->nombre ?? 'Hotel'),
                    'detalle' => "{$hotelData['noches']} noches • Habitación: " . ($h->tipo_habitacion ?? 'Estándar'),
                    'precio' => $monto,
                    'moneda' => $moneda,
                    'data' => array_merge($hotelData, ['moneda' => $moneda]),
                ];
            }

            foreach ($v->vuelos as $vu) {
                $monto = ($vu->precio_adulto * max(1, (int)$vu->adultos)
                    + $vu->precio_nino * (int)($vu->ninos ?? 0)
                    + $vu->precio_infante * (int)($vu->infantes ?? 0));
                $totalUSD += $monto;
                $items[] = [
                    'tipo' => 'vuelo',
                    'titulo' => 'Vuelo: ' . ($vu->aerolinea?->nombre ?? 'Aerolínea'),
                    'detalle' => 'Salida: ' . ($vu->fecha_vuelo ?? 'N/A') . ' • Retorno: ' . ($vu->fecha_retorno ?? 'N/A') . ' • ' . ($vu->itinerario ?? 'Ruta aérea'),
                    'precio' => $monto,
                    'data' => $vu,
                ];
            }

            foreach ($v->traslados as $t) {
                $monto = (float)($t->precio_historico ?? 0);
                $totalUSD += $monto;
                $items[] = [
                    'tipo' => 'traslado',
                    'titulo' => 'Traslado: ' . ($t->traslado?->ruta_origen ?? '') . ' - ' . ($t->traslado?->ruta_destino ?? ''),
                    'detalle' => 'Salida: ' . ($t->fecha_traslado ?? 'N/A') . ' • Retorno: ' . ($t->fecha_retorno ?? 'N/A'),
                    'precio' => $monto,
                    'data' => $t,
                ];
            }

            foreach ($v->excursiones as $e) {
                $monto = ($e->precio_adulto * max(1, (int)$e->adultos)
                    + $e->precio_nino * (int)($e->ninos ?? 0));
                $totalUSD += $monto;
                $items[] = [
                    'tipo' => 'excursion',
                    'titulo' => 'Excursión: ' . ($e->excursion?->tipo_excursion ?? 'Excursión'),
                    'detalle' => 'Fecha: ' . ($e->fecha ?? 'N/A'),
                    'precio' => $monto,
                    'data' => $e,
                ];
            }

            foreach ($v->paquetes as $p) {
                $monto = ($p->precio_adulto * max(1, (int)$p->adultos)
                    + $p->precio_nino * (int)($p->ninos ?? 0));
                $totalUSD += $monto;
                $items[] = [
                    'tipo' => 'paquete',
                    'titulo' => 'Paquete: ' . ($p->paquete?->paquete ?? 'Paquete turístico'),
                    'detalle' => 'Fecha: ' . ($p->fecha ?? 'N/A'),
                    'precio' => $monto,
                    'data' => $p,
                ];
            }

            foreach ($v->vehiculos as $veh) {
                $dias = max(1, (int)($veh->dias ?? 1));
                $monto = (float)($veh->precio_unitario ?? 0) * $dias;
                $totalUSD += $monto;
                $items[] = [
                    'tipo' => 'vehiculo',
                    'titulo' => 'Vehículo: ' . ($veh->vehiculo?->marca ?? '') . ' ' . ($veh->vehiculo?->modelo ?? ''),
                    'detalle' => "{$dias} días",
                    'precio' => $monto,
                    'data' => $veh,
                ];
            }

            foreach ($v->ferries as $f) {
                $monto = ($f->precio_adulto * max(1, (int)$f->adultos)
                    + $f->precio_nino * (int)($f->ninos ?? 0)
                    + $f->precio_vehiculo * (int)($f->vehiculos ?? 0));
                $totalUSD += $monto;
                $items[] = [
                    'tipo' => 'ferry',
                    'titulo' => 'Ferry: ' . ($f->ruta ?? 'Ruta marítima'),
                    'detalle' => 'Salida: ' . ($f->fecha_salida ?? 'N/A') . ' • Retorno: ' . ($f->fecha_retorno ?? 'N/A') . ' • Itinerario: ' . ($f->itinerario ?? ''),
                    'precio' => $monto,
                    'data' => $f,
                ];
            }

            foreach ($v->otros as $o) {
                $monto = (float)($o->precio ?? 0);
                $totalUSD += $monto;
                $items[] = [
                    'tipo' => 'otro',
                    'titulo' => 'Servicio: ' . ($o->descripcion ?? 'Otro'),
                    'detalle' => 'Fecha: ' . ($o->fecha ?? 'N/A'),
                    'precio' => $monto,
                    'data' => $o,
                ];
            }

            $totalUSD = max(0, $totalUSD - (float)($v->descuento_monto ?? 0));
            $totalPax = $v->personas->count();

            $totalesPorMoneda = [];
            foreach ($items as $it) {
                $m = $it['moneda'] ?? 'USD';
                $totalesPorMoneda[$m] = round(($totalesPorMoneda[$m] ?? 0) + (float)($it['precio'] ?? 0), 2);
            }
            $monedaPrincipal = count($totalesPorMoneda) === 1 ? array_key_first($totalesPorMoneda) : (isset($totalesPorMoneda['EUR']) && !isset($totalesPorMoneda['USD']) ? 'EUR' : 'USD');

            $lista[] = [
                'id' => $v->id,
                'uid' => 'venta_' . $v->id,
                'tipo_registro' => 'formal',
                'tipo_label' => 'Cotización Formal',
                'numero_ficha' => $v->numero_ficha,
                'fecha' => $v->fecha_creacion,
                'asesor' => $this->nombreAsesor($v->user),
                'moneda' => $monedaPrincipal,
                'totales_por_moneda' => $totalesPorMoneda,
                'cliente' => [
                    'nombres' => $clienteP?->nombres ?? '',
                    'apellidos' => $clienteP?->apellidos ?? '',
                    'nombre_completo' => $nombreCliente,
                    'tipo_documento' => $clienteP?->tipo_documento ?? 'V',
                    'documento' => $clienteP?->documento ?? '',
                    'telefono' => $clienteP?->telefono ?? '',
                    'correo' => $clienteP?->correo ?? '',
                ],
                'pasajeros' => $v->personas->where('principal', 0)->values(),
                'pax' => [
                    'total' => max(1, $totalPax),
                ],
                'fechas' => [
                    'checkin' => $v->checkin ? date('Y-m-d', strtotime($v->checkin)) : null,
                    'checkout' => $v->checkout ? date('Y-m-d', strtotime($v->checkout)) : null,
                ],
                'items' => $items,
                'total_usd' => $totalUSD,
                'descuento_monto' => (float)$v->descuento_monto,
                'descuento_porcentaje' => $v->descuento_porcentaje,
                'observacion' => $v->observacion,
                'tipo_pago' => $v->tipo_pago,
            ];
        }

        // Mapear cotizaciones rápidas
        foreach ($rapidas as $r) {
            $data = is_array($r->data) ? $r->data : json_decode($r->data, true);
            if (!is_array($data)) {
                $data = [];
            }

            // 1. Extraer cliente
            $nombreCliente = 'Cliente Rápido';
            $clienteDoc = '';
            $clienteTel = '';
            $clienteCor = '';

            if (!empty($data['cliente'])) {
                if (is_string($data['cliente'])) {
                    $nombreCliente = trim($data['cliente']) ?: 'Cliente Rápido';
                } elseif (is_array($data['cliente'])) {
                    $nombreCliente = trim(($data['cliente']['nombre_completo'] ?? '') ?: (($data['cliente']['nombres'] ?? '') . ' ' . ($data['cliente']['apellidos'] ?? ''))) ?: 'Cliente Rápido';
                    $clienteDoc = $data['cliente']['documento'] ?? '';
                    $clienteTel = $data['cliente']['telefono'] ?? '';
                    $clienteCor = $data['cliente']['correo'] ?? '';
                }
            } elseif (!empty($data['venta']) && is_array($data['venta'])) {
                $nv = trim(($data['venta']['nombre'] ?? '') . ' ' . ($data['venta']['apellido'] ?? ''));
                if (!empty($nv) && strtolower($nv) !== 'no no' && strtolower($nv) !== 'no  no') {
                    $nombreCliente = $nv;
                }
            }

            // 2. Extraer pasajeros y totales
            $totalUSD = 0;
            $items = [];
            $adl = 0;
            $chd = 0;
            $inf = 0;

            if (isset($data['total_estimado']) && (float)$data['total_estimado'] > 0) {
                $totalUSD = (float)$data['total_estimado'];
            } elseif (!empty($data['venta']['total_descuento_venta']) || !empty($data['venta']['total'])) {
                $totalUSD = (float)($data['venta']['total_descuento_venta'] ?? $data['venta']['total'] ?? 0);
            }

            if (!empty($data['pax']) && is_array($data['pax'])) {
                $pax = $data['pax'];
                $totalPax = ($pax['adultos'] ?? 1) + ($pax['adolescentes'] ?? 0) + ($pax['ninos'] ?? 0) + ($pax['infantes'] ?? 0);
            } else {
                // Extraer de las filas 'row*'
                $calculatedTotal = 0;
                foreach ($data as $k => $row) {
                    if (str_starts_with((string)$k, 'row') && is_array($row)) {
                        $adl = max($adl, (int)($row['adultos'] ?? 0));
                        $chd = max($chd, (int)($row['ninos'] ?? 0));
                        $inf = max($inf, (int)($row['infantes'] ?? 0));

                        $rowTotal = (float)($row['total_descuento'] ?? $row['total'] ?? $row['precio_original'] ?? 0);
                        $calculatedTotal += $rowTotal;

                        $tipo = strtolower($row['tipo_producto'] ?? 'otro');
                        $titulo = match ($tipo) {
                            'hotel' => 'Hotel: ' . ($row['hotel'] ?? 'Hotel'),
                            'vuelo' => 'Vuelo: ' . ($row['nombre'] ?? 'Aerolínea') . (!empty($row['itinerario']) ? ' (' . $row['itinerario'] . ')' : ''),
                            'traslado' => 'Traslado: ' . ($row['traslado'] ?? 'Traslado'),
                            'excursion' => 'Excursión: ' . ($row['excursion'] ?? $row['tipo_excursion'] ?? 'Excursión'),
                            'paquete' => 'Paquete: ' . ($row['paquete'] ?? 'Paquete'),
                            'vehiculo' => 'Vehículo: ' . ($row['vehiculo'] ?? 'Vehículo'),
                            'ferry' => 'Ferry: ' . ($row['ferry'] ?? 'Ferry'),
                            default => $row['tipo_producto'] ?? 'Servicio',
                        };

                        $items[] = [
                            'tipo' => $tipo,
                            'titulo' => $titulo,
                            'detalle' => $row['habitacion'] ?? $row['itinerario'] ?? $row['tipo'] ?? '',
                            'precio' => $rowTotal,
                            'data' => $row,
                        ];
                    }
                }

                if ($totalUSD <= 0 && $calculatedTotal > 0) {
                    $totalUSD = $calculatedTotal;
                }

                $pax = [
                    'adultos' => max(1, $adl),
                    'ninos' => $chd,
                    'infantes' => $inf,
                    'total' => max(1, $adl) + $chd + $inf,
                ];
                $totalPax = $pax['total'];
            }

            if (!empty($data['items']) && is_array($data['items']) && count($items) === 0) {
                $items = $data['items'];
            }

            // Fechas
            $fechas = $data['fechas'] ?? [];
            if (empty($fechas) && !empty($data['venta']['checkin'])) {
                $fechas = [
                    'checkin' => $data['venta']['checkin'],
                    'checkout' => $data['venta']['checkout'] ?? null,
                ];
            }

            $lista[] = [
                'id' => $r->id,
                'uid' => 'rapida_' . $r->id,
                'tipo_registro' => 'rapida',
                'tipo_label' => 'Cotización Rápida',
                'numero_ficha' => $r->numero_ficha,
                'fecha' => $r->fecha,
                'asesor' => $this->nombreAsesor($r->asesor),
                'cliente' => [
                    'nombre_completo' => $nombreCliente,
                    'documento' => $clienteDoc,
                    'telefono' => $clienteTel,
                    'correo' => $clienteCor,
                ],
                'pax' => $pax,
                'fechas' => $fechas,
                'items' => $items,
                'total_usd' => (float)$totalUSD,
                'descuento_monto' => (float)($data['venta']['descuento'] ?? 0),
                'observacion' => $data['observacion'] ?? null,
                'tipo_pago' => 'Total',
                'data' => $data,
            ];
        }

        // Ordenar por fecha descendente
        usort($lista, function ($a, $b) {
            return strtotime($b['fecha']) <=> strtotime($a['fecha']);
        });

        return $lista;
    }

    private function nombreAsesor(?User $asesor): string
    {
        return trim(($asesor?->first_name ?? '') . ' ' . ($asesor?->last_name ?? '')) ?: 'Asesor';
    }
}
