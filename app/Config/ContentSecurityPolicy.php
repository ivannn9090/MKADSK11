<?php

namespace Config;

use CodeIgniter\Config\BaseConfig;

/**
 * Stores the default settings for the ContentSecurityPolicy, if you
 * choose to use it. The values here will be read in and set as defaults
 * for the site. If needed, they can be overridden on a page-by-page basis.
 *
 * Suggested reference for explanations:
 *
 * @see https://www.html5rocks.com/en/tutorials/security/content-security-policy/
 */
class ContentSecurityPolicy extends BaseConfig
{
    // -------------------------------------------------------------------------
    // Broadbrush CSP management
    // -------------------------------------------------------------------------

    /**
     * Default CSP report context
     */
    public bool $reportOnly = false;

    /**
     * Specifies a URL where a browser will send reports
     * when a content security policy is violated.
     */
    public ?string $reportURI = null;

    /**
     * Specifies a reporting endpoint to which violation reports ought to be sent.
     */
    public ?string $reportTo = null;

    /**
     * Instructs user agents to rewrite URL schemes, changing
     * HTTP to HTTPS. This directive is for websites with
     * large numbers of old URLs that need to be rewritten.
     *
     * Disabled in development — localhost has no HTTPS, so this directive
     * causes browsers to fail loading all resources (CSS, JS, API calls).
     * Re-enable in production via .env: app.CSPUpgradeInsecureRequests = true
     */
    public bool $upgradeInsecureRequests = ENVIRONMENT !== 'development';

    // -------------------------------------------------------------------------
    // CSP DIRECTIVES SETTINGS
    // NOTE: once you set a policy to 'none', it cannot be further restricted
    // -------------------------------------------------------------------------

    /**
     * Will default to `'self'` if not overridden
     *
     * @var list<string>|string|null
     */
    public $defaultSrc;

    /**
     * Lists allowed scripts' URLs.
     *
     * @var list<string>|string
     */
    // 'unsafe-inline' required: scripts use CI4 nonce (autoNonce=true).
    // The nonce is injected per-request so inline scripts are still controlled.
    public $scriptSrc = ['self'];

    /**
     * Specifies valid sources for JavaScript <script> elements.
     *
     * @var list<string>|string
     */
    public array|string $scriptSrcElem = ['self'];

    /**
     * Inline event handlers (onclick=, onload=, …) are blocked.
     * Views use addEventListener() instead — no inline JS attributes needed.
     *
     * @var list<string>|string
     */
    public array|string $scriptSrcAttr = 'none';

    /**
     * 'unsafe-inline' required: all views use inline <style> blocks.
     *
     * NOTE: Set as a STRING (not array) intentionally.
     * CI4 framework calls getStyleNonce() internally (Kint debug renderer),
     * which calls addStyleSrc() appending a nonce. Per CSP spec, once a nonce
     * exists in style-src, browsers IGNORE 'unsafe-inline' — breaking all styles.
     *
     * By keeping styleSrcElem empty ([]), the nonce is NOT added to style-src-elem,
     * and browsers fall back to the style-src directive which has 'unsafe-inline'.
     * The nonce in style-src itself is harmless if style-src-elem overrides it.
     *
     * @var list<string>|string
     */
    public $styleSrc = ['self', 'unsafe-inline'];

    /**
     * Empty array — prevents CI4 from injecting style nonce into this directive.
     * Browsers use style-src as fallback when style-src-elem is not set, but
     * we set it explicitly to 'unsafe-inline' to allow all inline <link> sheets.
     *
     * @var list<string>|string
     */
    public array|string $styleSrcElem = [];

    /**
     * Inline style attributes (style="…") are present throughout views.
     *
     * @var list<string>|string
     */
    public array|string $styleSrcAttr = 'unsafe-inline';

    /**
     * Defines the origins from which images can be loaded.
     *
     * @var list<string>|string
     */
    public $imageSrc = ['self', 'data:'];

    /**
     * Restricts the URLs that can appear in a page's `<base>` element.
     *
     * Explicitly set to 'self' to prevent base-tag hijacking attacks.
     * This satisfies the pentest finding: "CSP attribute base-uri is missing".
     *
     * @var list<string>|string|null
     */
    public $baseURI = 'self';

    /**
     * Lists the URLs for workers and embedded frame contents
     *
     * @var list<string>|string
     */
    public $childSrc = 'none';

    /**
     * Limits the origins that you can connect to (via XHR,
     * WebSockets, and EventSource).
     *
     * @var list<string>|string
     */
    public $connectSrc = ['self'];

    /**
     * Specifies the origins that can serve web fonts.
     *
     * @var list<string>|string
     */
    public $fontSrc;

    /**
     * Lists valid endpoints for submission from `<form>` tags.
     *
     * @var list<string>|string
     */
    public $formAction = 'self';

    /**
     * Specifies the sources that can embed the current page.
     * This directive applies to `<frame>`, `<iframe>`, `<embed>`,
     * and `<applet>` tags. This directive can't be used in
     * `<meta>` tags and applies only to non-HTML resources.
     *
     * @var list<string>|string|null
     */
    public $frameAncestors = 'none';

    /**
     * The frame-src directive restricts the URLs which may
     * be loaded into nested browsing contexts.
     *
     * @var list<string>|string|null
     */
    public $frameSrc;

    /**
     * Restricts the origins allowed to deliver video and audio.
     *
     * @var list<string>|string|null
     */
    public $mediaSrc;

    /**
     * Allows control over Flash and other plugins.
     *
     * @var list<string>|string
     */
    public $objectSrc = 'none';

    /**
     * @var list<string>|string|null
     */
    public $manifestSrc;

    /**
     * @var list<string>|string
     */
    public array|string $workerSrc = [];

    /**
     * Limits the kinds of plugins a page may invoke.
     *
     * @var list<string>|string|null
     */
    public $pluginTypes;

    /**
     * List of actions allowed.
     *
     * @var list<string>|string|null
     */
    public $sandbox;

    /**
     * Style nonce disabled intentionally.
     *
     * All views use inline <style> blocks with 'unsafe-inline' in style-src.
     * When a style nonce IS generated, browsers ignore 'unsafe-inline' per the
     * CSP spec — causing all inline styles to be blocked. By using an empty
     * placeholder that never appears in HTML, no style nonce is generated and
     * 'unsafe-inline' remains effective.
     *
     * Script nonce still works via {csp-script-nonce} placeholders in views.
     */
    public string $styleNonceTag = '{csp-style-nonce-disabled}';

    /**
     * Nonce placeholder for script tags — used in views as {csp-script-nonce}.
     */
    public string $scriptNonceTag = '{csp-script-nonce}';

    /**
     * Replace nonce tag automatically?
     */
    public bool $autoNonce = true;
}
