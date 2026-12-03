<?php

namespace App\Jobs;

use App\Services\Legacy\LegacySaleSyncService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;

class SyncLegacyVentaBatchJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;
    public int $timeout = 300;

    public function __construct(
        public array $legacyVentaIds
    ) {}

    public function handle(LegacySaleSyncService $syncService): void
    {
        $ventas = DB::connection('cotizador_legacy')
            ->table('ventas')
            ->whereIn('id', $this->legacyVentaIds)
            ->orderBy('id')
            ->get();

        foreach ($ventas as $legacyVenta) {
            $syncService->syncVenta($legacyVenta);
        }
    }
}
