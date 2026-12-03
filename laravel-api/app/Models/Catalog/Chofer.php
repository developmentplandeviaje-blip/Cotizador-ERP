<?php

namespace App\Models\Catalog;

use Illuminate\Database\Eloquent\Model;

class Chofer extends Model
{
    protected $table = 'chofer';
    public $timestamps = false;

    protected $fillable = [
        'nombre',
        'telefono',
        'vehiculo_modelo',
        'vehiculo_placa',
        'status',
        'date_creation',
    ];

    protected $casts = [
        'status' => 'boolean',
        'date_creation' => 'datetime',
    ];
}
