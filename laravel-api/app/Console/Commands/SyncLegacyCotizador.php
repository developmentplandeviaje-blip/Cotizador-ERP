<?php

namespace App\Console\Commands;

use App\Jobs\SyncLegacyVentaBatchJob;
use App\Models\LegacySyncLog;
use App\Services\Legacy\LegacySaleSyncService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class SyncLegacyCotizador extends Command
{
    protected $signature = 'sync:legacy-cotizador
                            {--fresh : Vacía las tablas de negocio de plandv-erp antes de sincronizar}
                            {--incremental : Sincroniza únicamente registros nuevos o modificados desde la última corrida}
                            {--sync : Ejecuta los lotes de forma síncrona en lugar de despacharlos a la cola}
                            {--chunk=100 : Cantidad de ventas por lote}';

    protected $description = 'Sincronización incremental por lotes con trazabilidad legacy_id desde plandv-cotizador hacia plandv-erp';

    public function handle(LegacySaleSyncService $syncService): int
    {
        @ini_set('memory_limit', '1024M');
        @set_time_limit(0);

        $incremental = (bool) $this->option('incremental');
        $runSync = (bool) $this->option('sync');
        $chunkSize = max(10, (int) $this->option('chunk'));
        $src = DB::connection('cotizador_legacy');
        $src->disableQueryLog();
        DB::connection('mysql')->disableQueryLog();

        if ($this->option('fresh')) {
            $this->truncateErpTables();
        }

        $this->info('1/4 Sincronizando catálogos maestros (ubicaciones, aerolíneas, usuarios, hoteles, tarifas y métodos de pago)...');
        $catalogStats = $syncService->syncMasterCatalogs();
        $this->line('Catálogos actualizados: ' . json_encode($catalogStats));

        // 2. Determinar ventas pendientes
        $this->info('2/4 Buscando ventas ' . ($incremental ? 'nuevas/modificadas' : 'históricas completas') . '...');
        $ventasLog = LegacySyncLog::firstOrCreate(
            ['entity' => 'ventas'],
            ['last_legacy_id' => 0, 'records_processed' => 0]
        );
        $pagosLog = LegacySyncLog::firstOrCreate(
            ['entity' => 'pago_venta'],
            ['last_legacy_id' => 0, 'records_processed' => 0]
        );

        $ventaIdsQuery = $src->table('ventas')->select('id')->orderBy('id');

        if ($incremental) {
            $lastVentaId = (int) $ventasLog->last_legacy_id;
            $lastSyncedAt = $ventasLog->last_synced_at?->format('Y-m-d H:i:s');
            $lastPagoId = (int) $pagosLog->last_legacy_id;

            $ventaIdsFromPayments = $src->table('pago_venta')
                ->where('id', '>', $lastPagoId)
                ->pluck('id_venta')
                ->filter()
                ->unique()
                ->values()
                ->all();

            $ventaIdsQuery->where(function ($q) use ($lastVentaId, $lastSyncedAt, $ventaIdsFromPayments) {
                $q->where('id', '>', $lastVentaId);
                if ($lastSyncedAt) {
                    $q->orWhere('fecha_creacion', '>=', $lastSyncedAt)
                      ->orWhere('fecha_confirmacion', '>=', $lastSyncedAt);
                }
                if (!empty($ventaIdsFromPayments)) {
                    $q->orWhereIn('id', $ventaIdsFromPayments);
                }
            });
        }

        $ventaIds = $ventaIdsQuery->pluck('id')->all();
        $totalVentas = count($ventaIds);
        $this->info("Se encontraron {$totalVentas} ventas para sincronizar.");

        if ($totalVentas > 0) {
            $chunks = array_chunk($ventaIds, $chunkSize);
            foreach ($chunks as $index => $batchIds) {
                if ($runSync) {
                    (new SyncLegacyVentaBatchJob($batchIds))->handle($syncService);
                    $this->line('  Lote ' . ($index + 1) . '/' . count($chunks) . ' procesado síncronamente (' . count($batchIds) . ' ventas).');
                } else {
                    SyncLegacyVentaBatchJob::dispatch($batchIds);
                }
            }

            $maxVentaId = max($ventaIds);
            $maxPagoId = (int) ($src->table('pago_venta')->max('id') ?? $pagosLog->last_legacy_id);

            $ventasLog->update([
                'last_legacy_id' => max((int) $ventasLog->last_legacy_id, $maxVentaId),
                'last_synced_at' => now(),
                'records_processed' => $ventasLog->records_processed + $totalVentas,
            ]);
            $pagosLog->update([
                'last_legacy_id' => max((int) $pagosLog->last_legacy_id, $maxPagoId),
                'last_synced_at' => now(),
            ]);
        }

        // 3. Sincronizar Gastos
        $this->info('3/4 Sincronizando gastos...');
        $gastosLog = LegacySyncLog::firstOrCreate(
            ['entity' => 'gastos'],
            ['last_legacy_id' => 0, 'records_processed' => 0]
        );
        $gastosQuery = $src->table('gastos')->orderBy('id');
        if ($incremental) {
            $gastosQuery->where('id', '>', (int) $gastosLog->last_legacy_id);
        }
        $gastosCount = 0;
        $maxGastoId = (int) $gastosLog->last_legacy_id;
        foreach ($gastosQuery->cursor() as $gasto) {
            $syncService->syncGasto($gasto);
            $gastosCount++;
            $maxGastoId = max($maxGastoId, (int) $gasto->id);
        }
        if ($gastosCount > 0) {
            $gastosLog->update([
                'last_legacy_id' => $maxGastoId,
                'last_synced_at' => now(),
                'records_processed' => $gastosLog->records_processed + $gastosCount,
            ]);
        }

        // 4. Sincronizar Cotizaciones Rápidas por bloques para no saturar RAM
        $this->info('4/4 Sincronizando cotizaciones rápidas...');
        $rapidasLog = LegacySyncLog::firstOrCreate(
            ['entity' => 'cotizaciones_rapidas'],
            ['last_legacy_id' => 0, 'records_processed' => 0]
        );
        $rapidasQuery = $src->table('cotizaciones_rapidas')->orderBy('id');
        if ($incremental) {
            $rapidasQuery->where('id', '>', (int) $rapidasLog->last_legacy_id);
        }
        $rapidasCount = 0;
        $maxRapidaId = (int) $rapidasLog->last_legacy_id;
        $rapidasQuery->chunkById(1000, function ($rows) use ($syncService, &$rapidasCount, &$maxRapidaId, $rapidasLog) {
            foreach ($rows as $rapida) {
                $syncService->syncCotizacionRapida($rapida);
                $rapidasCount++;
                $maxRapidaId = max($maxRapidaId, (int) $rapida->id);
            }
            $rapidasLog->update([
                'last_legacy_id' => $maxRapidaId,
                'last_synced_at' => now(),
                'records_processed' => $rapidasLog->records_processed + count($rows),
            ]);
            $this->line("  Cotizaciones rápidas sincronizadas: {$rapidasCount} (hasta ID {$maxRapidaId})");
        });

        $this->info("Sincronización finalizada: {$totalVentas} ventas " . ($runSync ? 'procesadas' : 'encoladas') . ", {$gastosCount} gastos, {$rapidasCount} cotizaciones rápidas.");

        return self::SUCCESS;
    }

    protected function truncateErpTables(): void
    {
        $this->warn('Vaciando tablas de negocio en plandv-erp...');
        $dst = DB::connection('mysql');
        $dst->statement('SET FOREIGN_KEY_CHECKS=0;');

        $tables = [
            'legacy_sync_logs',
            'pago_venta_detalle', 'pago_venta', 'comisiones_venta',
            'hotel_venta', 'vuelo_venta', 'excursion_venta', 'paquete_venta',
            'traslado_venta', 'vehiculo_venta', 'ferry_venta', 'otro_venta',
            'persona_venta', 'ventas', 'cotizaciones_rapidas',
            'tarifa_habitacion', 'habitacion_hotel', 'hotel_regla_comercial', 'hotel',
            'vehiculo_tarifa', 'vehiculo', 'vehiculo_agencia',
            'excursion', 'paquete', 'traslado', 'chofer', 'aerolinea', 'ubicacion',
            'metodo_pago_asesor', 'metodo_pago_banco', 'metodo_pago_digital', 'metodo_pago_logo', 'metodo_pago',
            'user_comision_config', 'login_logs', 'token_device', 'personal_access_tokens',
            'user', 'freelancer', 'referidos', 'gastos',
        ];

        foreach ($tables as $table) {
            if (Schema::hasTable($table)) {
                $dst->table($table)->truncate();
            }
        }

        $dst->statement('SET FOREIGN_KEY_CHECKS=1;');
        $this->info('Base de datos plandv-erp vaciada correctamente.');
    }
}
