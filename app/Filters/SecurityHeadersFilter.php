<?php

declare(strict_types=1);

namespace App\Filters;

use CodeIgniter\Filters\SecureHeaders;
use CodeIgniter\HTTP\RequestInterface;
use CodeIgniter\HTTP\ResponseInterface;

/**
 * SecurityHeadersFilter
 *
 * Extends CI4's built-in SecureHeaders filter and manually emits a full
 * Content-Security-Policy header.
 *
 * CI4's built-in CSP system (App::$CSPEnabled) is intentionally DISABLED
 * because CI4 internally calls getStyleNonce() for Kint debug rendering,
 * which injects a nonce into style-src. Per the CSP spec, any nonce in
 * style-src causes browsers to ignore 'unsafe-inline' — breaking all inline
 * <style> blocks. By managing CSP manually here we have full control.
 *
 * Applied globally as an 'after' filter in app/Config/Filters.php.
 */
class SecurityHeadersFilter extends SecureHeaders
{
    /**
     * @var array<string, string>
     */
    protected $headers = [
        'X-Frame-Options'                    => 'DENY',
        'X-Content-Type-Options'             => 'nosniff',
        'X-Download-Options'                 => 'noopen',
        'X-Permitted-Cross-Domain-Policies'  => 'none',
        'Referrer-Policy'                    => 'strict-origin-when-cross-origin',
        'Permissions-Policy'                 => 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
    ];

    /**
     * Content-Security-Policy directives.
     * Sent as a single header value — no CI4 nonce injection involved.
     *
     * Pentest findings addressed:
     *  5.1 — default-src, script-src, object-src, base-uri present
     *  5.2 — Strict-Transport-Security added below
     */
    private const CSP = "default-src 'self'; " .
        "script-src 'self' 'unsafe-inline'; " .   // inline <script> in views + JS-generated onclick handlers
        "style-src 'self' 'unsafe-inline'; " .     // inline <style> blocks in all views
        "style-src-attr 'unsafe-inline'; " .       // inline style="" attributes throughout views
        "img-src 'self' data:; " .                 // data: for QR code SVGs
        "font-src 'self'; " .
        "connect-src 'self'; " .                   // XHR/fetch to same origin only
        "form-action 'self'; " .
        "frame-ancestors 'none'; " .               // prevent clickjacking via iframe
        "object-src 'none'; " .                    // block Flash/plugins
        "base-uri 'self'";                         // prevent base-tag hijacking

    /**
     * @param list<string>|null $arguments
     */
    public function after(RequestInterface $request, ResponseInterface $response, $arguments = null): ResponseInterface
    {
        $response = parent::after($request, $response, $arguments);

        // Strict-Transport-Security — pentest finding 5.2
        $response->setHeader(
            'Strict-Transport-Security',
            'max-age=31536000; includeSubDomains'
        );

        // Full CSP header — manually controlled, no CI4 nonce interference
        $response->setHeader('Content-Security-Policy', self::CSP);

        return $response;
    }
}
