<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Tables in plandv-erp that receive a nullable indexed legacy_id column
     * to decouple primary keys from plandv-cotizador during incremental sync.
     */
    protected array $trackedTables = [
        'ubicacion',
        'aerolinea',
        'user',
        'freelancer',
        'hotel',
        'habitacion_hotel',
        'tarifa_habitacion',
        'excursion',
        'paquete',
        'traslado',
        'vehiculo_agencia',
        'vehiculo',
        'vehiculo_tarifa',
        'metodo_pago',
        'ventas',
        'pago_venta',
        'gastos',
        'cotizaciones_rapidas',
    ];

    public function up(): void
    {
        if (!Schema::hasTable('legacy_sync_logs')) {
            Schema::create('legacy_sync_logs', function (Blueprint $table) {
                $table->id();
                $table->string('entity')->unique();
                $table->unsignedBigInteger('last_legacy_id')->default(0);
                $table->timestamp('last_synced_at')->nullable();
                $table->unsignedInteger('records_processed')->default(0);
                $table->timestamps();
            });
        }

        foreach ($this->trackedTables as $tableName) {
            if (Schema::hasTable($tableName) && !Schema::hasColumn($tableName, 'legacy_id')) {
                Schema::table($tableName, function (Blueprint $table) {
                    $table->unsignedBigInteger('legacy_id')->nullable()->after('id')->index();
                });
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('legacy_sync_logs');

        foreach ($this->trackedTables as $tableName) {
            if (Schema::hasTable($tableName) && Schema::hasColumn($tableName, 'legacy_id')) {
                Schema::table($tableName, function (Blueprint $table) {
                    $table->dropIndex([$tableName . '_legacy_id_index']);
                    $table->dropColumn('legacy_id');
                });
            }
        }
    }
};
