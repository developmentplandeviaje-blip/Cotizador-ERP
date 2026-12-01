<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('vuelo_venta', function (Blueprint $table) {
            $table->dateTime('fecha_vuelo')->nullable()->change();
        });

        Schema::table('traslado_venta', function (Blueprint $table) {
            $table->dateTime('fecha_traslado')->nullable()->change();
        });

        Schema::table('vehiculo_venta', function (Blueprint $table) {
            $table->dateTime('desde')->nullable()->change();
            $table->dateTime('hasta')->nullable()->change();
        });

        Schema::table('otro_venta', function (Blueprint $table) {
            $table->string('fecha', 50)->nullable()->change();
        });

        Schema::table('excursion_venta', function (Blueprint $table) {
            $table->string('fecha', 50)->nullable()->change();
        });

        Schema::table('paquete_venta', function (Blueprint $table) {
            $table->string('fecha', 50)->nullable()->change();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Keep nullable for safety to avoid breaking existing rows with null dates
    }
};
