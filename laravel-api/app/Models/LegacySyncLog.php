<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class LegacySyncLog extends Model
{
    protected $table = 'legacy_sync_logs';

    protected $fillable = [
        'entity',
        'last_legacy_id',
        'last_synced_at',
        'records_processed',
    ];

    protected $casts = [
        'last_legacy_id' => 'integer',
        'last_synced_at' => 'datetime',
        'records_processed' => 'integer',
    ];
}
