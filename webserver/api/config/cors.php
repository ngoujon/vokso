<?php

// Origines autorisées : liste blanche ALLOWED_ORIGINS (séparées par des virgules),
// plus les deux origines fixes des applications mobiles (mobile/, Capacitor) :
// leur interface est embarquée dans l'app et appelle l'API depuis
// capacitor://localhost (iOS) ou https://localhost (Android). Sans risque :
// l'API n'utilise aucun cookie (supports_credentials à false, jeton Bearer).
return [
    'paths' => ['*'],
    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    'allowed_origins' => array_values(array_unique(array_merge(
        array_filter(array_map('trim', explode(',', (string) env('ALLOWED_ORIGINS', 'http://localhost:3000')))),
        ['capacitor://localhost', 'https://localhost'],
    ))),
    'allowed_origins_patterns' => [],
    'allowed_headers' => ['Content-Type', 'Authorization', 'X-Requested-With'],
    'exposed_headers' => [],
    'max_age' => 86400,
    'supports_credentials' => false,
];
