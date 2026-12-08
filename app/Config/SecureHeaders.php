<?php

namespace Config;

use CodeIgniter\Config\BaseConfig;

/**
 * SecureHeaders Configuration
 *
 * Configures HTTP security response headers sent by the
 * CodeIgniter SecureHeaders filter on every response.
 *
 * @see https://codeigniter.com/user_guide/libraries/security.html#secureheaders
 */
class SecureHeaders extends BaseConfig
{
    /**
     * HTTP Strict Transport Security (HSTS)
     *
     * Forces browsers to only communicate over HTTPS for the given max-age.
     * - max-age=31536000 → 1 year
     * - includeSubDomains → applies to all subdomains
     * - preload → eligible for HSTS preload list submission
     *
     * NOTE: Only enable in production where HTTPS is fully configured.
     * Enabling on HTTP-only environments will break site access.
     */
    public array $strictTransportSecurity = [
        'max-age'           => 31536000,
        'includeSubDomains' => true,
        'preload'           => false, // set true only after HSTS preload submission
    ];

    /**
     * X-Content-Type-Options
     *
     * Prevents browsers from MIME-sniffing a response away from the
     * declared content-type.
     */
    public string $xContentTypeOptions = 'nosniff';

    /**
     * X-Frame-Options
     *
     * Protects against clickjacking by restricting page framing.
     * Use 'DENY' to block all framing, or 'SAMEORIGIN' to allow self.
     */
    public string $xFrameOptions = 'DENY';

    /**
     * X-XSS-Protection (legacy — modern browsers rely on CSP)
     *
     * Enables the XSS filter built into older browsers.
     * '1; mode=block' tells the browser to block the response rather than sanitise.
     */
    public string $xXSSProtection = '1; mode=block';

    /**
     * Referrer-Policy
     *
     * Controls how much referrer information is included with requests.
     * 'strict-origin-when-cross-origin' sends origin-only on cross-origin,
     * and full URL on same-origin.
     */
    public string $referrerPolicy = 'strict-origin-when-cross-origin';
}
