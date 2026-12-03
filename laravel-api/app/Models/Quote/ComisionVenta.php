<?php

namespace App\Models\Quote;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ComisionVenta extends Model
{
    protected $table = 'comisiones_venta';
    public $timestamps = false;

    protected $fillable = [
        'id_venta',
        'tipo_servicio',
        'monto_comision',
    ];

    protected $casts = [
        'monto_comision' => 'decimal:2',
    ];

    public function venta(): BelongsTo
    {
        return $this->belongsTo(Venta::class, 'id_venta');
    }
}
