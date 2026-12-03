<?php

namespace App\Services\Legacy;

use App\Models\Catalog\Aerolinea;
use App\Models\Catalog\Chofer;
use App\Models\Catalog\Excursion;
use App\Models\Catalog\HabitacionHotel;
use App\Models\Catalog\Hotel;
use App\Models\Catalog\Paquete;
use App\Models\Catalog\Traslado;
use App\Models\Catalog\Ubicacion;
use App\Models\Catalog\Vehiculo;
use App\Models\Finance\MetodoPago;
use App\Models\Finance\PagoVenta;
use App\Models\Finance\PagoVentaDetalle;
use App\Models\Freelancer;
use App\Models\Quote\ComisionVenta;
use App\Models\Quote\CotizacionRapida;
use App\Models\Quote\Referido;
use App\Models\Quote\Venta;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class LegacySaleSyncService
{
    /**
     * Legacy ID threshold from which plandv-cotizador started storing numero_ficha
     * inside child tables' id_venta column instead of ventas.id.
     */
    protected const LEGACY_FICHA_DIVERGENCE_ID = 16108;

    protected $src;

    public function __construct()
    {
        $this->src = DB::connection('cotizador_legacy');
    }

    /**
     * Synchronizes master catalogs from plandv-cotizador to plandv-erp using legacy_id.
     */
    public function syncMasterCatalogs(): array
    {
        $stats = [
            'ubicaciones' => 0,
            'aerolineas' => 0,
            'users' => 0,
            'hoteles' => 0,
            'habitaciones' => 0,
            'excursiones' => 0,
            'paquetes' => 0,
            'traslados' => 0,
            'vehiculos' => 0,
            'metodos_pago' => 0,
        ];

        // 1. Ubicaciones
        foreach ($this->src->table('ubicacion')->orderBy('id')->cursor() as $row) {
            Ubicacion::updateOrCreate(
                ['legacy_id' => $row->id],
                ['ubicacion' => $this->utf8($row->ubicacion)]
            );
            $stats['ubicaciones']++;
        }

        // 2. Aerolíneas
        foreach ($this->src->table('aerolinea')->orderBy('id')->cursor() as $row) {
            Aerolinea::updateOrCreate(
                ['legacy_id' => $row->id],
                [
                    'nombre' => $this->utf8($row->nombre),
                    'tipo' => 'nacional',
                ]
            );
            $stats['aerolineas']++;
        }

        // 3. Usuarios y Freelancers
        foreach ($this->src->table('user')->orderBy('id')->cursor() as $u) {
            $idFreelancer = null;
            $nombreAgencia = trim((string) $this->utf8($u->nombre_agencia ?? ''));
            if ($nombreAgencia !== '') {
                $rif = trim((string) $this->utf8($u->rif ?? '')) ?: 'AG-' . $u->id;
                $freelancer = Freelancer::updateOrCreate(
                    ['rif' => mb_substr($rif, 0, 50)],
                    [
                        'legacy_id' => $u->id,
                        'nombre' => mb_substr($nombreAgencia, 0, 100),
                        'correo' => $u->correo_agencia ?: $u->email,
                        'telefono_1' => mb_substr((string) ($u->telefono_1 ?? $u->telefono_agencia ?? 'N/A'), 0, 20),
                        'direccion' => mb_substr((string) $this->utf8($u->direccion ?? $u->direccion_agencia ?? 'Venezuela'), 0, 255),
                        'color_primario' => $u->color_agencia ?: '#1e3a8a',
                        'logo_url' => $u->logo_agencia ?: '',
                        'hoja_membrete_config' => $this->utf8($u->hoja_agencia ?: '{}'),
                    ]
                );
                $idFreelancer = $freelancer->id;
            }

            $email = trim((string) ($u->email ?: "legacy_user_{$u->id}@plandeviaje.local"));
            $existingByLegacy = User::where('legacy_id', $u->id)->first();
            $existingByEmail = User::where('email', $email)->first();

            if ($existingByEmail && (!$existingByLegacy || $existingByEmail->id !== $existingByLegacy->id)) {
                $email = "legacy_{$u->id}_{$email}";
            }

            User::updateOrCreate(
                ['legacy_id' => $u->id],
                [
                    'first_name' => mb_substr($this->utf8($u->first_name ?: 'Asesor'), 0, 50),
                    'last_name' => mb_substr($this->utf8($u->last_name ?: ''), 0, 50),
                    'email' => mb_substr($email, 0, 100),
                    'password' => $existingByLegacy?->password ?: ($u->password ?: Hash::make('Plandeviaje2026!')),
                    'id_freelancer' => $idFreelancer,
                    'level' => $this->mapUserLevel($u->level ?? 'Asesor'),
                    'status' => (bool) ($u->status ?? true),
                ]
            );
            $stats['users']++;
        }

        $defaultUbicacionId = Ubicacion::value('id') ?? 1;

        // 4. Hoteles y Habitaciones
        foreach ($this->src->table('hotel')->orderBy('id')->cursor() as $h) {
            $ubicacionId = Ubicacion::where('legacy_id', $h->id_ubicacion)->value('id') ?? $defaultUbicacionId;
            Hotel::updateOrCreate(
                ['legacy_id' => $h->id],
                [
                    'id_ubicacion' => $ubicacionId,
                    'nombre' => mb_substr($this->utf8($h->nombre), 0, 255),
                    'tipo' => $this->utf8($h->tipo ?? 'Hotel'),
                    'edad_adolescentes' => (int) ($h->edad_adolescentes ?? 0),
                    'edad_ninos' => (int) ($h->edad_ninos ?? 12),
                    'edad_infantes' => (int) ($h->edad_infantes ?? 2),
                    'nota' => $this->utf8($h->nota ?? ''),
                    'status' => (bool) ($h->status ?? true),
                ]
            );
            $stats['hoteles']++;
        }

        foreach ($this->src->table('habitacion_hotel')->orderBy('id')->cursor() as $hab) {
            $hotelId = Hotel::where('legacy_id', $hab->id_hotel)->value('id');
            if (!$hotelId) {
                continue;
            }
            HabitacionHotel::updateOrCreate(
                ['legacy_id' => $hab->id],
                [
                    'id_hotel' => $hotelId,
                    'habitacion' => mb_substr($this->utf8($hab->habitacion ?: 'Estándar'), 0, 255),
                    'cantidad_personas' => (int) ($hab->cantidad_personas ?? 2),
                    'minimo_noches' => (int) ($hab->minimo_noches ?? 1),
                    'posicion' => (int) ($hab->posicion ?? 1),
                    'por_defecto' => (bool) ($hab->por_defecto ?? false),
                    'nota' => $this->utf8($hab->nota ?? ''),
                ]
            );
            $stats['habitaciones']++;
        }

        // 5. Excursiones (con cálculo automático de margen si falta)
        foreach ($this->src->table('excursion')->orderBy('id')->cursor() as $e) {
            $ubicacionId = Ubicacion::where('legacy_id', $e->id_ubicacion)->value('id') ?? $defaultUbicacionId;
            $costoAdl = (float) ($e->costo_adulto ?? 0);
            $precioAdl = (float) ($e->precio_adulto ?? 0);
            $costoChd = (float) ($e->costo_nino ?? 0);
            $precioChd = (float) ($e->precio_nino ?? 0);

            $pctAdl = (float) ($e->porcentaje_adulto ?? 0);
            if ($pctAdl <= 0 && $costoAdl > 0 && $precioAdl > 0) {
                $pctAdl = round((($precioAdl - $costoAdl) / $costoAdl) * 100, 2);
            }
            $pctChd = (float) ($e->porcentaje_nino ?? 0);
            if ($pctChd <= 0 && $costoChd > 0 && $precioChd > 0) {
                $pctChd = round((($precioChd - $costoChd) / $costoChd) * 100, 2);
            }

            Excursion::updateOrCreate(
                ['legacy_id' => $e->id],
                [
                    'id_ubicacion' => $ubicacionId,
                    'tipo_excursion' => mb_substr($this->utf8($e->tipo_excursion ?: 'Excursión'), 0, 255),
                    'costo_adulto' => $costoAdl,
                    'costo_nino' => $costoChd,
                    'precio_adulto' => $precioAdl,
                    'precio_nino' => $precioChd,
                    'porcentaje_adulto' => $pctAdl,
                    'porcentaje_nino' => $pctChd,
                ]
            );
            $stats['excursiones']++;
        }

        // 6. Paquetes (con cálculo automático de margen)
        foreach ($this->src->table('paquete')->orderBy('id')->cursor() as $p) {
            $ubicacionId = Ubicacion::where('legacy_id', $p->id_ubicacion)->value('id') ?? $defaultUbicacionId;
            $costoAdl = (float) ($p->costo_adulto ?? 0);
            $precioAdl = (float) ($p->precio_adulto ?? 0);
            $costoChd = (float) ($p->costo_nino ?? 0);
            $precioChd = (float) ($p->precio_nino ?? 0);

            $pctAdl = $costoAdl > 0 ? round((($precioAdl - $costoAdl) / $costoAdl) * 100, 2) : 0;
            $pctChd = $costoChd > 0 ? round((($precioChd - $costoChd) / $costoChd) * 100, 2) : 0;

            Paquete::updateOrCreate(
                ['legacy_id' => $p->id],
                [
                    'id_ubicacion' => $ubicacionId,
                    'paquete' => mb_substr($this->utf8($p->paquete ?: 'Paquete'), 0, 255),
                    'costo_adulto' => $costoAdl,
                    'costo_nino' => $costoChd,
                    'precio_adulto' => $precioAdl,
                    'precio_nino' => $precioChd,
                    'porcentaje_adulto' => $pctAdl,
                    'porcentaje_nino' => $pctChd,
                ]
            );
            $stats['paquetes']++;
        }

        // 7. Traslados
        foreach ($this->src->table('traslado')->orderBy('id')->cursor() as $t) {
            $ubicacionId = Ubicacion::where('legacy_id', $t->id_ubicacion)->value('id') ?? $defaultUbicacionId;
            Traslado::updateOrCreate(
                ['legacy_id' => $t->id],
                [
                    'id_ubicacion' => $ubicacionId,
                    'ruta_origen' => mb_substr($this->utf8($t->ruta_origen ?? $t->traslado ?? 'Traslado'), 0, 255),
                    'ruta_destino' => !empty($t->ruta_destino) ? mb_substr($this->utf8($t->ruta_destino), 0, 255) : null,
                    'costo' => (float) ($t->costo ?? 0),
                    'precio_publico' => (float) ($t->precio_publico ?? $t->precio ?? 0),
                    'tipo_servicio' => $this->utf8($t->tipo_servicio ?? 'Solo Ida'),
                ]
            );
            $stats['traslados']++;
        }

        // 8. Vehículos y Agencias de Vehículos
        foreach ($this->src->table('vehiculo_agencia')->orderBy('id')->cursor() as $va) {
            $ubicacionId = Ubicacion::where('legacy_id', $va->id_ubicacion)->value('id') ?? $defaultUbicacionId;
            $exists = DB::table('vehiculo_agencia')->where('legacy_id', $va->id)->exists();
            $payload = [
                'legacy_id' => $va->id,
                'id_ubicacion' => $ubicacionId,
                'agencia' => mb_substr($this->utf8($va->agencia ?? 'Agencia'), 0, 255),
                'nota' => $this->utf8($va->nota ?? ''),
                'date_creation' => $this->validDate($va->date_creation ?? null, now()),
            ];
            if ($exists) {
                DB::table('vehiculo_agencia')->where('legacy_id', $va->id)->update($payload);
            } else {
                DB::table('vehiculo_agencia')->insert($payload);
            }
        }

        $defaultAgenciaId = DB::table('vehiculo_agencia')->value('id');
        if (!$defaultAgenciaId) {
            $defaultAgenciaId = DB::table('vehiculo_agencia')->insertGetId([
                'id_ubicacion' => $defaultUbicacionId,
                'agencia' => 'Agencia Histórica',
                'nota' => '',
                'date_creation' => now(),
            ]);
        }

        foreach ($this->src->table('vehiculo')->orderBy('id')->cursor() as $v) {
            $agenciaId = DB::table('vehiculo_agencia')->where('legacy_id', $v->id_vehiculo_agencia)->value('id') ?? $defaultAgenciaId;
            Vehiculo::updateOrCreate(
                ['legacy_id' => $v->id],
                [
                    'id_vehiculo_agencia' => $agenciaId,
                    'marca' => mb_substr($this->utf8($v->marca ?? $v->vehiculo ?? 'Vehículo'), 0, 255),
                    'vehiculo' => mb_substr($this->utf8($v->vehiculo ?? 'Vehículo'), 0, 255),
                    'ano' => mb_substr((string) ($v->ano ?? 'N/A'), 0, 20),
                    'tipo_vehiculo' => $this->utf8($v->tipo_vehiculo ?? 'Estándar'),
                    'tipo_transmision' => $this->utf8($v->tipo_transmision ?? 'Automática'),
                    'nota' => $this->utf8($v->nota ?? ''),
                ]
            );
            $stats['vehiculos']++;
        }

        // 9. Métodos de pago
        foreach ($this->src->table('metodo_pago')->orderBy('id')->cursor() as $mp) {
            MetodoPago::updateOrCreate(
                ['legacy_id' => $mp->id],
                [
                    'nombre' => mb_substr($this->utf8($mp->nombre ?? 'Método'), 0, 100),
                    'nombre_publico' => mb_substr($this->utf8($mp->nombre_publico ?? $mp->nombre ?? 'Método'), 0, 200),
                    'tipo' => in_array($mp->tipo ?? '', ['banco', 'digital', 'efectivo']) ? $mp->tipo : 'digital',
                    'status' => (bool) ($mp->status ?? true),
                ]
            );
            $stats['metodos_pago']++;
        }

        return $stats;
    }

    /**
     * Synchronizes a single legacy sale (header, passengers, services, commissions, and payments)
     * inside an Eloquent database transaction.
     */
    public function syncVenta(object $legacyVenta): Venta
    {
        return DB::transaction(function () use ($legacyVenta) {
            $user = User::where('legacy_id', $legacyVenta->id_user)->first()
                ?? User::find($legacyVenta->id_user)
                ?? User::firstOrFail();

            $referidoId = null;
            if (!empty(trim((string) ($legacyVenta->embajador_codigo ?? '')))) {
                $referido = Referido::firstOrCreate(
                    ['codigo' => trim((string) $legacyVenta->embajador_codigo)],
                    [
                        'id_externo' => $legacyVenta->embajador_id_externo ?? null,
                        'nombre' => $this->utf8($legacyVenta->embajador_nombre ?: $legacyVenta->embajador_codigo),
                        'fecha_registro' => now(),
                    ]
                );
                $referidoId = $referido->id;
            }

            $obs = trim((string) $this->utf8($legacyVenta->observacion ?? ''));
            if ((int) ($legacyVenta->cuotas ?? 0) === 1 || (float) ($legacyVenta->total_credito ?? 0) > 0) {
                $finInfo = "Financiamiento: Inicial {$legacyVenta->monto_inicial} | {$legacyVenta->cantidad_cuotas} cuotas | Crédito {$legacyVenta->total_credito}";
                if (!str_contains($obs, $finInfo)) {
                    $obs = trim($obs . ($obs ? ' | ' : '') . $finInfo);
                }
            }

            // 1. Crear o actualizar Venta principal
            $venta = Venta::updateOrCreate(
                ['legacy_id' => $legacyVenta->id],
                [
                    'id_user' => $user->id,
                    'id_referidos' => $referidoId,
                    'numero_ficha' => (string) $legacyVenta->numero_ficha,
                    'localizador' => $this->utf8($legacyVenta->localizador ?: (string) $legacyVenta->numero_ficha),
                    'estado' => $this->utf8($legacyVenta->estado ?: 'Cotizacion'),
                    'tipo_pago' => $this->utf8($legacyVenta->tipo_pago ?: 'Total'),
                    'checkin' => $this->validDate($legacyVenta->checkin, now()),
                    'checkout' => $this->validDate($legacyVenta->checkout, now()),
                    'fecha_limite_hotel' => $this->validDate($legacyVenta->fecha_limite_hotel, '1970-01-01 04:00:01'),
                    'fecha_limite_cliente' => $this->validDate($legacyVenta->fecha_limite_cliente, '1970-01-01 04:00:01'),
                    'descuento_porcentaje' => $legacyVenta->descuento_tipo ?: null,
                    'descuento_monto' => (float) ($legacyVenta->descuento_monto ?? 0),
                    'descuento_referidos_monto' => (float) ($legacyVenta->descuento_embajador_monto ?? 0),
                    'observacion' => $obs ?: null,
                    'fecha_creacion' => $this->validDate($legacyVenta->fecha_creacion, now()),
                    'fecha_confirmacion' => $this->validDate($legacyVenta->fecha_confirmacion, null),
                ]
            );

            // Reconstruir detalles para garantizar idempotencia
            $venta->personas()->delete();
            $venta->hoteles()->delete();
            $venta->vuelos()->delete();
            $venta->excursiones()->delete();
            $venta->paquetes()->delete();
            $venta->traslados()->delete();
            $venta->vehiculos()->delete();
            $venta->ferries()->delete();
            $venta->otros()->delete();
            $venta->comisiones()->delete();

            // 2. Pasajeros (resolviendo bug legacy id_venta = numero_ficha)
            $personas = $this->resolveChildRows('persona_venta', $legacyVenta);
            $hasPrincipal = false;
            $createdPersonas = [];

            foreach ($personas as $p) {
                $ced = preg_replace('/[^A-Za-z0-9]/', '', (string) $this->utf8($p->cedula ?? ''));
                $tipoDoc = 'V';
                $numDoc = $ced;
                if (preg_match('/^([VEJP])(\d+)$/i', $ced, $m)) {
                    $tipoDoc = strtoupper($m[1]);
                    $numDoc = $m[2];
                }

                $esPrincipal = (int) ($p->principal ?? 0);
                if ($esPrincipal === 1) {
                    $hasPrincipal = true;
                }

                $createdPersonas[] = $venta->personas()->create([
                    'nombres' => mb_substr(trim((string) $this->utf8($p->nombres ?? '')), 0, 30),
                    'apellidos' => mb_substr(trim((string) $this->utf8($p->apellidos ?? '')), 0, 30),
                    'tipo_documento' => $tipoDoc,
                    'documento' => mb_substr($numDoc, 0, 20),
                    'edad' => (int) ($p->edad ?? 0),
                    'telefono' => mb_substr(trim((string) $this->utf8($p->celular ?? '')), 0, 20),
                    'correo' => mb_substr(trim((string) $this->utf8($p->correo ?? '')), 0, 70),
                    'principal' => $esPrincipal,
                ]);
            }

            if (!$hasPrincipal && count($createdPersonas) > 0) {
                $createdPersonas[0]->update(['principal' => 1]);
            }

            $defaultUbicacionId = Ubicacion::value('id') ?? 1;

            // 3. Hoteles
            foreach ($this->resolveChildRows('hotel_venta', $legacyVenta) as $hv) {
                $hotelId = Hotel::where('legacy_id', $hv->id_hotel)->value('id')
                    ?? Hotel::where('id', $hv->id_hotel)->value('id');
                if (!$hotelId) {
                    continue;
                }

                $nombreHab = trim((string) $this->utf8($hv->habitacion ?: 'Estándar'));
                $habitacion = HabitacionHotel::firstOrCreate(
                    ['id_hotel' => $hotelId, 'habitacion' => mb_substr($nombreHab, 0, 255)],
                    ['cantidad_personas' => 2, 'minimo_noches' => 1, 'posicion' => 99, 'por_defecto' => 0]
                );

                $venta->hoteles()->create([
                    'id_hotel' => $hotelId,
                    'id_habitacion' => $habitacion->id,
                    'tipo' => $this->utf8($hv->tipo ?: 'Habitacion'),
                    'noches' => (int) $hv->noches,
                    'adultos' => (int) $hv->adultos,
                    'adolescente' => 0,
                    'ninos' => (int) $hv->ninos,
                    'infantes' => (int) $hv->infantes,
                    'costo_noche_adulto' => $hv->costo_noche_adulto,
                    'costo_noche_adolescente' => 0,
                    'costo_noche_nino' => $hv->costo_noche_nino,
                    'precio_noche_adolescente' => 0,
                    'precio_noche_adulto' => $hv->precio_noche_adulto,
                    'precio_noche_nino' => $hv->precio_noche_nino,
                    'localizador' => $this->utf8($hv->localizador ?? ''),
                    'fecha_checkin' => $this->validDate($hv->fecha_checkin, $venta->checkin),
                    'fecha_checkout' => $this->validDate($hv->fecha_checkout, $venta->checkout),
                    'estado' => $this->utf8($hv->estado ?: 'Pendiente'),
                    'fecha_limite' => $this->validDate($hv->fecha_limite, now()),
                    'precio_noche_adulto_descuento' => $hv->precio_noche_adulto_descuento,
                    'precio_noche_adolescente_descuento' => 0,
                    'precio_noche_nino_descuento' => $hv->precio_noche_nino_descuento,
                    'total_descuento' => $hv->total_descuento,
                    'ninos_gratis' => (int) ($hv->ninos_gratis ?? 0),
                    'noches_gratis' => (int) ($hv->noches_gratis ?? 0),
                    'promocion' => (int) ($hv->promocion ?? 0),
                ]);
            }

            // 4. Vuelos
            foreach ($this->resolveChildRows('vuelo_venta', $legacyVenta) as $vv) {
                $aeroId = Aerolinea::where('legacy_id', $vv->id_aerolinea)->value('id')
                    ?? Aerolinea::where('id', $vv->id_aerolinea)->value('id')
                    ?? Aerolinea::value('id');
                if (!$aeroId) {
                    continue;
                }

                $venta->vuelos()->create([
                    'id_aerolinea' => $aeroId,
                    'itinerario' => $this->utf8($vv->itinerario ?? ''),
                    'localizador' => $this->utf8($vv->localizador ?? ''),
                    'adultos' => (int) $vv->adultos,
                    'ninos' => (int) $vv->ninos,
                    'infantes' => (int) $vv->infantes,
                    'costo_adulto' => $vv->costo_adulto,
                    'costo_nino' => $vv->costo_nino,
                    'costo_infante' => $vv->costo_infante,
                    'precio_adulto' => $vv->precio_adulto,
                    'precio_nino' => $vv->precio_nino,
                    'precio_infante' => $vv->precio_infante,
                    'fecha_vuelo' => $this->validDate($vv->fecha_vuelo, $venta->checkin),
                    'boleto_internacional' => (int) ($vv->boleto_internacional ?? 0),
                    'comision_internacional' => $vv->comision_internacional ?? 0,
                ]);
            }

            // 5. Excursiones (con cálculo de margen si se crea dinámicamente)
            foreach ($this->resolveChildRows('excursion_venta', $legacyVenta) as $ev) {
                $nombreExc = trim((string) $this->utf8($ev->tipo_excursion ?: 'Excursión Histórica'));
                $costoAdl = (float) ($ev->costo_adulto ?? 0);
                $precioAdl = (float) ($ev->precio_adulto ?? 0);
                $costoChd = (float) ($ev->costo_nino ?? 0);
                $precioChd = (float) ($ev->precio_nino ?? 0);

                $exc = Excursion::firstOrCreate(
                    ['tipo_excursion' => mb_substr($nombreExc, 0, 255)],
                    [
                        'id_ubicacion' => $defaultUbicacionId,
                        'costo_adulto' => $costoAdl,
                        'costo_nino' => $costoChd,
                        'precio_adulto' => $precioAdl,
                        'precio_nino' => $precioChd,
                        'porcentaje_adulto' => $costoAdl > 0 && $precioAdl > 0 ? round((($precioAdl - $costoAdl) / $costoAdl) * 100, 2) : 0,
                        'porcentaje_nino' => $costoChd > 0 && $precioChd > 0 ? round((($precioChd - $costoChd) / $costoChd) * 100, 2) : 0,
                    ]
                );

                $venta->excursiones()->create([
                    'id_excursion' => $exc->id,
                    'fecha' => $ev->fecha ?: '',
                    'adultos' => (int) $ev->adultos,
                    'ninos' => (int) $ev->ninos,
                    'infantes' => (int) $ev->infantes,
                    'costo_adulto' => $costoAdl,
                    'costo_nino' => $costoChd,
                    'precio_adulto' => $precioAdl,
                    'precio_nino' => $precioChd,
                    'total_descuento' => $ev->total_descuento ?? 0,
                    'estado' => $this->utf8($ev->estado ?: 'Pendiente'),
                ]);
            }

            // 6. Paquetes (con cálculo de margen si se crea dinámicamente)
            foreach ($this->resolveChildRows('paquete_venta', $legacyVenta) as $pv) {
                $nombrePaq = trim((string) $this->utf8($pv->paquete ?: 'Paquete Histórico'));
                $costoAdl = (float) ($pv->costo_adulto ?? 0);
                $precioAdl = (float) ($pv->precio_adulto ?? 0);
                $costoChd = (float) ($pv->costo_nino ?? 0);
                $precioChd = (float) ($pv->precio_nino ?? 0);

                $paq = Paquete::firstOrCreate(
                    ['paquete' => mb_substr($nombrePaq, 0, 255)],
                    [
                        'id_ubicacion' => $defaultUbicacionId,
                        'costo_adulto' => $costoAdl,
                        'costo_nino' => $costoChd,
                        'precio_adulto' => $precioAdl,
                        'precio_nino' => $precioChd,
                        'porcentaje_adulto' => $costoAdl > 0 ? round((($precioAdl - $costoAdl) / $costoAdl) * 100, 2) : 0,
                        'porcentaje_nino' => $costoChd > 0 ? round((($precioChd - $costoChd) / $costoChd) * 100, 2) : 0,
                    ]
                );

                $venta->paquetes()->create([
                    'id_paquete' => $paq->id,
                    'fecha' => $pv->fecha ?: '',
                    'adultos' => (int) $pv->adultos,
                    'ninos' => (int) $pv->ninos,
                    'infantes' => (int) $pv->infantes,
                    'costo_adulto' => $costoAdl,
                    'costo_nino' => $costoChd,
                    'precio_adulto' => $precioAdl,
                    'precio_nino' => $precioChd,
                    'total_descuento' => $pv->total_descuento ?? 0,
                ]);
            }

            // 7. Traslados y Choferes
            foreach ($this->resolveChildRows('traslado_venta', $legacyVenta) as $tv) {
                $ruta = trim((string) $this->utf8($tv->traslado ?: 'Traslado Histórico'));
                $traslado = Traslado::firstOrCreate(
                    ['ruta_origen' => mb_substr($ruta, 0, 255)],
                    [
                        'id_ubicacion' => $defaultUbicacionId,
                        'ruta_destino' => !empty($tv->hasta) ? mb_substr((string) $this->utf8($tv->hasta), 0, 255) : null,
                        'costo' => $tv->costo,
                        'precio_publico' => $tv->precio_adulto ?: $tv->total,
                        'tipo_servicio' => ((int) ($tv->tipo ?? 1) === 2) ? 'Ida y Vuelta' : 'Solo Ida',
                    ]
                );

                $choferId = null;
                $placa = mb_substr(trim((string) $this->utf8($tv->chofer_placa ?? '')), 0, 200);
                if ($placa !== '') {
                    $chofer = Chofer::firstOrCreate(
                        ['vehiculo_placa' => $placa],
                        [
                            'nombre' => mb_substr((string) $this->utf8($tv->chofer_nombre ?: 'Chofer Histórico'), 0, 200),
                            'telefono' => mb_substr((string) $this->utf8($tv->chofer_telefono ?: 'N/A'), 0, 200),
                            'vehiculo_modelo' => mb_substr((string) $this->utf8($tv->chofer_vehiculo ?: 'N/A'), 0, 200),
                            'status' => 0,
                        ]
                    );
                    $choferId = $chofer->id;
                }

                $venta->traslados()->create([
                    'id_traslado' => $traslado->id,
                    'id_chofer' => $choferId,
                    'fecha_traslado' => $this->validDate($tv->fecha_traslado, $venta->checkin),
                    'adultos' => (int) $tv->adultos,
                    'ninos' => (int) $tv->ninos,
                    'infantes' => (int) $tv->infantes,
                    'costo_historico' => $tv->costo,
                    'precio_historico' => $tv->precio_adulto ?: $tv->total,
                    'total_descuento' => $tv->total_descuento ?? 0,
                    'observacion' => $this->utf8($tv->observacion ?? ''),
                ]);
            }

            // 8. Vehículos, Ferry y Otros
            $defaultAgenciaId = DB::table('vehiculo_agencia')->value('id');
            foreach ($this->resolveChildRows('vehiculo_venta', $legacyVenta) as $vv) {
                $modelo = trim((string) $this->utf8($vv->modelo ?: 'Vehículo Histórico'));
                $veh = Vehiculo::firstOrCreate(
                    ['vehiculo' => mb_substr($modelo, 0, 255)],
                    [
                        'id_vehiculo_agencia' => $defaultAgenciaId,
                        'marca' => mb_substr($modelo, 0, 255),
                        'ano' => $vv->ano ?: 'N/A',
                        'tipo_vehiculo' => $this->utf8($vv->tipo_vehiculo ?: 'Estándar'),
                        'tipo_transmision' => $this->utf8($vv->tipo_transmision ?: 'Automática'),
                    ]
                );

                $dias = max(1, (int) $vv->dias);
                $venta->vehiculos()->create([
                    'id_vehiculo' => $veh->id,
                    'desde' => $this->validDate($vv->desde, $venta->checkin),
                    'hasta' => $this->validDate($vv->hasta, $venta->checkout),
                    'dias' => $dias,
                    'costo' => $vv->costo,
                    'precio_unitario' => round((float) $vv->total / $dias, 2),
                    'observacion' => $this->utf8($vv->observacion ?? ''),
                ]);
            }

            foreach ($this->resolveChildRows('ferry_venta', $legacyVenta) as $fv) {
                $venta->ferries()->create([
                    'ruta' => $this->utf8($fv->ruta ?? ''),
                    'clase' => $this->utf8($fv->clase ?? ''),
                    'adultos' => (int) $fv->adultos,
                    'ninos' => (int) $fv->ninos,
                    'infantes' => (int) $fv->infantes,
                    'vehiculos' => (int) ($fv->vehiculos ?? 0),
                    'itinerario' => $this->utf8($fv->itinerario ?? ''),
                    'costo_adulto' => $fv->costo_adulto,
                    'costo_nino' => $fv->costo_nino,
                    'costo_infante' => $fv->costo_infante,
                    'costo_vehiculo' => $fv->costo_vehiculo,
                    'precio_adulto' => $fv->precio_adulto,
                    'precio_nino' => $fv->precio_nino,
                    'precio_infante' => $fv->precio_infante,
                    'precio_vehiculo' => $fv->precio_vehiculo,
                ]);
            }

            foreach ($this->resolveChildRows('otro_venta', $legacyVenta) as $ov) {
                $venta->otros()->create([
                    'fecha' => $ov->fecha ?: '',
                    'descripcion' => $this->utf8($ov->descripcion ?? ''),
                    'adultos' => (int) $ov->adultos,
                    'ninos' => (int) $ov->ninos,
                    'infantes' => (int) $ov->infantes,
                    'costo' => $ov->costo,
                    'precio' => $ov->total,
                    'estado' => $this->utf8($ov->estado ?: 'Pendiente'),
                ]);
            }

            // 9. Comisiones de Venta
            $comisionesMap = [
                'hotel' => $legacyVenta->comision_hotel ?? 0,
                'ferry' => $legacyVenta->comision_ferry ?? 0,
                'vuelo' => $legacyVenta->comision_vuelo ?? 0,
                'excursion' => $legacyVenta->comision_excursion ?? 0,
                'vehiculo' => $legacyVenta->comision_vehiculo ?? 0,
                'traslado' => $legacyVenta->comision_traslado ?? 0,
                'paquete' => $legacyVenta->comision_paquete ?? 0,
                'otro' => $legacyVenta->comision_otro ?? 0,
            ];

            foreach ($comisionesMap as $servicio => $monto) {
                if ((float) $monto > 0) {
                    ComisionVenta::create([
                        'id_venta' => $venta->id,
                        'tipo_servicio' => $servicio,
                        'monto_comision' => (float) $monto,
                    ]);
                }
            }

            // 10. Pagos y Desglose real de productos (en legacy pago_venta siempre usa ventas.id)
            $pagos = $this->src->table('pago_venta')->where('id_venta', $legacyVenta->id)->get();
            foreach ($pagos as $pv) {
                $nombreMetodo = trim((string) $this->utf8($pv->metodo_pago ?: 'Método Histórico'));
                $metodo = MetodoPago::firstOrCreate(
                    ['nombre' => mb_substr($nombreMetodo, 0, 100)],
                    [
                        'nombre_publico' => mb_substr($nombreMetodo, 0, 200),
                        'tipo' => 'digital',
                        'status' => 0,
                    ]
                );

                $moneda = mb_substr(strtoupper(trim((string) ($pv->moneda ?: 'USD'))), 0, 10);
                $montoOrig = match ($moneda) {
                    'VES', 'BS' => (float) ($pv->total_ves ?: $pv->total),
                    'COP' => (float) ($pv->total_cop ?: $pv->total),
                    default => (float) $pv->total,
                };

                $numTrans = trim((string) $this->utf8($pv->numero_transaccion ?: 'N/A'));
                $obsPago = trim((string) $this->utf8($pv->observacion ?? ''));
                if (mb_strlen($numTrans) > 100) {
                    $obsPago = trim("Ref. original: {$numTrans}" . ($obsPago !== '' ? " | {$obsPago}" : ''));
                    $numTrans = mb_substr($numTrans, 0, 97) . '...';
                }

                $tasaCambio = max(0.0001, (float) ($pv->tasa_pago ?: $pv->tasa ?: 1));
                if ($tasaCambio > 999999.9999) {
                    $tasaCalculada = ((float) $pv->total > 0 && $montoOrig > 0)
                        ? round($montoOrig / (float) $pv->total, 4)
                        : 1;
                    $tasaCambio = ($tasaCalculada > 0 && $tasaCalculada <= 999999.9999)
                        ? $tasaCalculada
                        : 999999.9999;
                }

                $pago = PagoVenta::updateOrCreate(
                    ['legacy_id' => (int) $pv->id],
                    [
                        'id_venta' => $venta->id,
                        'id_metodo' => $metodo->id,
                        'numero_transaccion' => $numTrans ?: 'N/A',
                        'tipo_pago' => 'pago_total',
                        'moneda_pago' => $moneda,
                        'monto_original' => min(9999999999.99, max(0, $montoOrig)),
                        'tasa_cambio' => $tasaCambio,
                        'monto_usd' => min(99999999.99, max(0, (float) $pv->total)),
                        'comision_bancaria' => min(99999999.99, max(0, (float) ($pv->comision_bancaria ?? 0))),
                        'quien_envia' => mb_substr(trim((string) $this->utf8($pv->quien_envia ?: 'Cliente')), 0, 200),
                        'observacion' => $obsPago !== '' ? $obsPago : null,
                        'id_credito' => !empty($pv->id_credito) ? $pv->id_credito : null,
                        'fecha_pago' => $this->validDate($pv->fecha, now()),
                    ]
                );

                $pago->detalles()->delete();
                $serviciosAsignados = $this->parseServiciosPago($pv->productos ?? null, $venta);
                $montoPorServicio = round((float) $pv->total / count($serviciosAsignados), 2);

                foreach ($serviciosAsignados as $index => $tipoServicio) {
                    $monto = ($index === count($serviciosAsignados) - 1)
                        ? round((float) $pv->total - ($montoPorServicio * (count($serviciosAsignados) - 1)), 2)
                        : $montoPorServicio;

                    PagoVentaDetalle::create([
                        'id_pago' => $pago->id,
                        'tipo_servicio' => $tipoServicio,
                        'monto_asignado_usd' => $monto,
                    ]);
                }
            }

            return $venta;
        });
    }

    /**
     * Synchronizes a single legacy cotizacion_rapida record.
     */
    public function syncCotizacionRapida(object $legacyRapida): CotizacionRapida
    {
        $userId = User::where('legacy_id', $legacyRapida->id_asesor)->value('id')
            ?? User::where('id', $legacyRapida->id_asesor)->value('id')
            ?? User::value('id');

        return CotizacionRapida::updateOrCreate(
            ['legacy_id' => $legacyRapida->id],
            [
                'id_asesor' => $userId,
                'fecha' => $this->validDate($legacyRapida->fecha, now()),
                'data' => $this->utf8($legacyRapida->data ?? '{}'),
            ]
        );
    }

    /**
     * Synchronizes a single legacy gasto record.
     */
    public function syncGasto(object $legacyGasto): void
    {
        $exists = DB::table('gastos')->where('legacy_id', $legacyGasto->id)->exists();
        $payload = [
            'legacy_id' => $legacyGasto->id,
            'gasto' => mb_substr((string) $this->utf8($legacyGasto->gasto ?? 'Gasto'), 0, 255),
            'agencia' => mb_substr((string) $this->utf8($legacyGasto->agencia ?? ''), 0, 255),
            'total' => (float) ($legacyGasto->total ?? 0),
            'total_moneda' => (float) ($legacyGasto->total_moneda ?? $legacyGasto->total ?? 0),
            'tasa' => (float) ($legacyGasto->tasa ?? 1),
            'moneda' => mb_substr((string) ($legacyGasto->moneda ?? 'USD'), 0, 20),
            'imagen_recibo' => $legacyGasto->imagen_recibo ?? null,
            'fecha_gasto' => $this->validDate($legacyGasto->fecha_gasto ?? null, now()),
        ];

        if ($exists) {
            DB::table('gastos')->where('legacy_id', $legacyGasto->id)->update($payload);
        } else {
            DB::table('gastos')->insert($payload);
        }
    }

    /**
     * Safely resolves child rows from plandv-cotizador, handling the legacy bug
     * where recent sales (>= 16108) stored numero_ficha in id_venta instead of ventas.id.
     */
    protected function resolveChildRows(string $table, object $legacyVenta): Collection
    {
        $ventaId = (int) $legacyVenta->id;
        $ficha = is_numeric($legacyVenta->numero_ficha) ? (int) $legacyVenta->numero_ficha : null;

        // If this legacyVenta is an older sale whose id matches a newer sale's numero_ficha,
        // avoid claiming rows that actually belong to the newer sale.
        if ($ventaId < self::LEGACY_FICHA_DIVERGENCE_ID) {
            $claimedByNewerSale = $this->src->table('ventas')
                ->where('id', '>=', self::LEGACY_FICHA_DIVERGENCE_ID)
                ->where('numero_ficha', (string) $ventaId)
                ->exists();

            if ($claimedByNewerSale) {
                return collect();
            }
        }

        $rows = $this->src->table($table)->where('id_venta', $ventaId)->get();
        if ($rows->isNotEmpty()) {
            return $rows;
        }

        if ($ficha !== null && $ficha !== $ventaId && $ventaId >= self::LEGACY_FICHA_DIVERGENCE_ID) {
            return $this->src->table($table)->where('id_venta', $ficha)->get();
        }

        return collect();
    }

    protected function parseServiciosPago(?string $productosRaw, Venta $venta): array
    {
        $validos = ['hotel', 'ferry', 'vuelo', 'excursion', 'vehiculo', 'traslado', 'paquete', 'otro'];
        $encontrados = [];

        if (!empty($productosRaw)) {
            $texto = mb_strtolower($this->utf8($productosRaw));
            foreach ($validos as $srv) {
                if (str_contains($texto, $srv)) {
                    $encontrados[] = $srv;
                }
            }
        }

        if (!empty($encontrados)) {
            return array_values(array_unique($encontrados));
        }

        if ($venta->hoteles()->exists()) return ['hotel'];
        if ($venta->vuelos()->exists()) return ['vuelo'];
        if ($venta->paquetes()->exists()) return ['paquete'];
        if ($venta->excursiones()->exists()) return ['excursion'];
        if ($venta->traslados()->exists()) return ['traslado'];
        if ($venta->vehiculos()->exists()) return ['vehiculo'];
        if ($venta->ferries()->exists()) return ['ferry'];

        return ['otro'];
    }

    protected function mapUserLevel(?string $level): string
    {
        $clean = trim((string) $level);
        return match (mb_strtolower($clean)) {
            'sub_gerente', 'sub-gerente' => 'Administracion',
            default => $clean ?: 'Asesor',
        };
    }

    protected function utf8(?string $text): ?string
    {
        if ($text === null) {
            return null;
        }

        $converted = mb_check_encoding($text, 'UTF-8')
            ? $text
            : mb_convert_encoding($text, 'UTF-8', 'Windows-1252');

        return iconv('UTF-8', 'UTF-8//IGNORE', $converted) ?: '';
    }

    protected function validDate($date, $fallback)
    {
        if (empty($date) || str_starts_with((string) $date, '0000-00-00')) {
            return $fallback;
        }

        return $date;
    }
}
