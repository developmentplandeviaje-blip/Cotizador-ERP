<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\v1\AuthController;
use App\Http\Controllers\Api\v1\Catalog\HotelController;
use App\Http\Controllers\Api\v1\Catalog\HabitacionController;
use App\Http\Controllers\Api\v1\Catalog\TarifaController;
use App\Http\Controllers\Api\v1\Catalog\UbicacionController;
use App\Http\Controllers\Api\v1\Catalog\ExcursionController;
use App\Http\Controllers\Api\v1\Catalog\PaqueteController;
use App\Http\Controllers\Api\v1\Catalog\VehiculoController;
use App\Http\Controllers\Api\v1\Catalog\VehiculoAgenciaController;
use App\Http\Controllers\Api\v1\Catalog\VehiculoTarifaController;
use App\Http\Controllers\Api\v1\Catalog\TrasladoController;
use App\Http\Controllers\Api\v1\Catalog\AerolineaController;
use App\Http\Controllers\Api\v1\User\UserAgenciaController;
use App\Http\Controllers\Api\v1\User\UserFreelancerController;
use App\Http\Controllers\Api\v1\Finance\MetodoPagoController;

// Public routes
Route::post('/v1/auth/login', [AuthController::class, 'login']);
Route::get('/v1/public/metodos-pago/{user}/{tipo?}', [MetodoPagoController::class, 'publicMetodosByAsesor'])
    ->where('tipo', '.*');

Route::get('/test', function () {
    return response()->json(['message' => '¡Conexión exitosa desde Laravel!']);
});

// Protected routes (Sanctum)
Route::middleware('auth:sanctum')->group(function () {
    // Auth profile & logout & session switching
    Route::get('/v1/auth/profile', [AuthController::class, 'profile']);
    Route::post('/v1/auth/logout', [AuthController::class, 'logout']);
    Route::get('/v1/auth/associated-accounts', [AuthController::class, 'getAssociatedAccounts']);
    Route::post('/v1/auth/switch-account', [AuthController::class, 'switchAccount']);

    // Catalog: Ubicaciones
    Route::apiResource('/v1/catalog/ubicaciones', UbicacionController::class)->parameters([
        'ubicaciones' => 'ubicacion'
    ]);

    // Catalog: Excursiones
    Route::apiResource('/v1/catalog/excursiones', ExcursionController::class)->parameters([
        'excursiones' => 'excursion'
    ]);

    // Catalog: Paquetes
    Route::apiResource('/v1/catalog/paquetes', PaqueteController::class)->parameters([
        'paquetes' => 'paquete'
    ]);

    // Catalog: Vehículos & Agencias
    Route::apiResource('/v1/catalog/vehiculos', VehiculoController::class)->parameters([
        'vehiculos' => 'vehiculo'
    ]);
    Route::apiResource('/v1/catalog/vehiculo-agencias', VehiculoAgenciaController::class)->parameters([
        'vehiculo-agencias' => 'agencia'
    ]);
    Route::get('/v1/catalog/vehiculos/{vehiculo}/tarifas', [VehiculoTarifaController::class, 'index']);
    Route::post('/v1/catalog/vehiculos/{vehiculo}/tarifas', [VehiculoTarifaController::class, 'store']);
    Route::delete('/v1/catalog/tarifas-vehiculo/{tarifa}', [VehiculoTarifaController::class, 'destroy']);

    // Catalog: Traslados
    Route::patch('/v1/catalog/traslados/{traslado}/toggle-destacado', [TrasladoController::class, 'toggleDestacado']);
    Route::apiResource('/v1/catalog/traslados', TrasladoController::class)->parameters([
        'traslados' => 'traslado'
    ]);

    // Catalog: Aerolíneas
    Route::apiResource('/v1/catalog/aerolineas', AerolineaController::class)->parameters([
        'aerolineas' => 'aerolinea'
    ]);

    // Catalog: Hoteles
    Route::get('/v1/catalog/hoteles/tipos', [HotelController::class, 'tipos']);
    Route::post('/v1/catalog/hoteles/tipos', [HotelController::class, 'storeTipo']);
    Route::delete('/v1/catalog/hoteles/tipos/{hotelTipo}', [HotelController::class, 'destroyTipo']);
    Route::apiResource('/v1/catalog/hoteles', HotelController::class)->parameters([
        'hoteles' => 'hotel'
    ]);
    Route::post('/v1/catalog/hoteles/descuento-masivo', [HotelController::class, 'descuentoMasivo']);
    Route::patch('/v1/catalog/hoteles/{hotel}/toggle-status', [HotelController::class, 'toggleStatus']);

    // Catalog: Habitaciones
    Route::get('/v1/catalog/hoteles/{hotel}/habitaciones', [HabitacionController::class, 'index']);
    Route::post('/v1/catalog/habitaciones', [HabitacionController::class, 'store']);
    Route::get('/v1/catalog/habitaciones/{habitacion}', [HabitacionController::class, 'show']);
    Route::delete('/v1/catalog/habitaciones/{habitacion}', [HabitacionController::class, 'destroy']);

    // Catalog: Tarifas
    Route::get('/v1/catalog/habitaciones/{habitacion}/tarifas', [TarifaController::class, 'index']);
    Route::post('/v1/catalog/tarifas', [TarifaController::class, 'store']);
    Route::get('/v1/catalog/tarifas/{tarifa}', [TarifaController::class, 'show']);
    Route::delete('/v1/catalog/tarifas/{tarifa}', [TarifaController::class, 'destroy']);

    // Users: Agencia
    Route::apiResource('/v1/users/agencia', UserAgenciaController::class)->parameters([
        'agencia' => 'user'
    ]);
    Route::patch('/v1/users/agencia/{user}/toggle-status', [UserAgenciaController::class, 'toggleStatus']);
    Route::post('/v1/users/agencia/{user}/metodos-pago', [UserAgenciaController::class, 'assignMetodosPago']);

    // Users: Freelancer
    Route::post('/v1/users/freelancer/verificar-codigo', [UserAgenciaController::class, 'verificarCodigo']);
    Route::apiResource('/v1/users/freelancer', UserFreelancerController::class)->parameters([
        'freelancer' => 'freelancer'
    ]);
    Route::patch('/v1/users/freelancer/{freelancer}/toggle-status', [UserFreelancerController::class, 'toggleStatus']);
    Route::post('/v1/users/freelancer/{freelancer}/metodos-pago', [UserFreelancerController::class, 'assignMetodosPago']);

    // Users: Aliados
    Route::apiResource('/v1/users/aliados', \App\Http\Controllers\Api\v1\User\UserAliadoController::class)->parameters([
        'aliados' => 'aliado'
    ]);
    Route::patch('/v1/users/aliados/{aliado}/toggle-status', [\App\Http\Controllers\Api\v1\User\UserAliadoController::class, 'toggleStatus']);
    
    // Users: Aliados - Vendedores
    Route::get('/v1/users/aliados/{aliado}/vendedores', [\App\Http\Controllers\Api\v1\User\UserAliadoController::class, 'indexVendedores']);
    Route::post('/v1/users/aliados/{aliado}/vendedores', [\App\Http\Controllers\Api\v1\User\UserAliadoController::class, 'storeVendedor']);
    Route::put('/v1/users/aliados/{aliado}/vendedores/{user}', [\App\Http\Controllers\Api\v1\User\UserAliadoController::class, 'updateVendedor']);
    Route::patch('/v1/users/aliados/{aliado}/vendedores/{user}/toggle-status', [\App\Http\Controllers\Api\v1\User\UserAliadoController::class, 'toggleStatusVendedor']);
    Route::delete('/v1/users/aliados/{aliado}/vendedores/{user}', [\App\Http\Controllers\Api\v1\User\UserAliadoController::class, 'destroyVendedor']);

    // Finance: Métodos de Pago
    Route::get('/v1/finance/metodos-pago/logos', [MetodoPagoController::class, 'logos']);
    Route::post('/v1/finance/metodos-pago/logos', [MetodoPagoController::class, 'storeLogo']);
    Route::apiResource('/v1/finance/metodos-pago', MetodoPagoController::class)->parameters([
        'metodos-pago' => 'metodoPago'
    ]);
    Route::patch('/v1/finance/metodos-pago/{metodoPago}/toggle-status', [MetodoPagoController::class, 'toggleStatus']);
    Route::post('/v1/finance/metodos-pago/{metodoPago}/asesores', [MetodoPagoController::class, 'assignAsesores']);

    // Quote: Cotizaciones
    Route::get('/v1/cotizaciones', \App\Http\Controllers\Api\v1\Quote\CotizacionController::class . '@index');
    Route::get('/v1/cotizaciones/catalogos', \App\Http\Controllers\Api\v1\Quote\CotizacionController::class . '@catalogos');
    Route::post('/v1/cotizaciones/validar-referido', \App\Http\Controllers\Api\v1\Quote\CotizacionController::class . '@validarReferido');
    Route::get('/v1/cotizaciones/cliente/{documento}', \App\Http\Controllers\Api\v1\Quote\CotizacionController::class . '@buscarCliente');
    Route::post('/v1/cotizaciones', \App\Http\Controllers\Api\v1\Quote\CotizacionController::class . '@store');
    Route::post('/v1/cotizaciones/rapida', \App\Http\Controllers\Api\v1\Quote\CotizacionController::class . '@storeRapida');
    Route::get('/v1/cotizaciones/configuracion-cierre', \App\Http\Controllers\Api\v1\Quote\CotizacionController::class . '@getConfiguracionCierre');
    Route::post('/v1/cotizaciones/configuracion-cierre', \App\Http\Controllers\Api\v1\Quote\CotizacionController::class . '@guardarConfiguracionCierre');

    // OCR Document Scanner (Ephemeral / In-memory)
    Route::post('/v1/ocr/scan-document', [\App\Http\Controllers\Api\v1\Ocr\DocumentOcrController::class, 'scan']);

    // Sales: Ventas (Agencia, Freelancer, Aliados)
    Route::get('/v1/ventas/autorizacion/codigo-diario', [\App\Http\Controllers\Api\v1\Sale\VentaController::class, 'obtenerCodigoDiario']);
    Route::get('/v1/ventas/agencia', [\App\Http\Controllers\Api\v1\Sale\VentaController::class, 'indexAgencia']);
    Route::get('/v1/ventas/freelancer', [\App\Http\Controllers\Api\v1\Sale\VentaController::class, 'indexFreelancer']);
    Route::get('/v1/ventas/aliados', [\App\Http\Controllers\Api\v1\Sale\VentaController::class, 'indexAliados']);
    Route::get('/v1/ventas/{id}', [\App\Http\Controllers\Api\v1\Sale\VentaController::class, 'show']);
    Route::put('/v1/ventas/{id}', [\App\Http\Controllers\Api\v1\Sale\VentaController::class, 'update']);
    Route::patch('/v1/ventas/{id}/confirmar', [\App\Http\Controllers\Api\v1\Sale\VentaController::class, 'confirmar']);
    Route::patch('/v1/ventas/{id}/nota-credito', [\App\Http\Controllers\Api\v1\Sale\VentaController::class, 'convertirNotaCredito']);
    Route::post('/v1/ventas/{id}/desbloquear', [\App\Http\Controllers\Api\v1\Sale\VentaController::class, 'desbloquearEdicion']);
    Route::post('/v1/ventas/{id}/pagos', [\App\Http\Controllers\Api\v1\Sale\VentaController::class, 'registrarPago']);
    Route::put('/v1/ventas/{id}/pagos/{pagoId}', [\App\Http\Controllers\Api\v1\Sale\VentaController::class, 'actualizarPago']);
    Route::delete('/v1/ventas/{id}/pagos/{pagoId}', [\App\Http\Controllers\Api\v1\Sale\VentaController::class, 'eliminarPago']);

    // Reports: Módulo de Reportes Oficiales
    Route::get('/v1/reportes/comisiones', [\App\Http\Controllers\Api\v1\Report\ReporteController::class, 'comisiones']);
    Route::get('/v1/reportes/cuentas-cobrar', [\App\Http\Controllers\Api\v1\Report\ReporteController::class, 'cuentasPorCobrar']);
    Route::get('/v1/reportes/cuentas-pagar', [\App\Http\Controllers\Api\v1\Report\ReporteController::class, 'cuentasPorPagar']);
    Route::get('/v1/reportes/pagos-entrantes', [\App\Http\Controllers\Api\v1\Report\ReporteController::class, 'pagosEntrantes']);
    Route::get('/v1/reportes/checkin', [\App\Http\Controllers\Api\v1\Report\ReporteController::class, 'checkin']);
    Route::get('/v1/reportes/estado-venta', [\App\Http\Controllers\Api\v1\Report\ReporteController::class, 'estadoVenta']);

    // Dashboard
    Route::get('/v1/dashboard/top-ventas', [\App\Http\Controllers\Api\v1\Dashboard\DashboardController::class, 'topVentas']);
    Route::get('/v1/dashboard/clientes', [\App\Http\Controllers\Api\v1\Dashboard\DashboardController::class, 'clientes']);
    Route::get('/v1/dashboard/ventas-resumen', [\App\Http\Controllers\Api\v1\Dashboard\DashboardController::class, 'ventasResumen']);
});
