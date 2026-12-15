<?php

namespace App\Services;

use chillerlan\QRCode\QRCode;
use chillerlan\QRCode\QROptions;
use chillerlan\QRCode\Common\EccLevel;
use chillerlan\QRCode\Output\QRGdImagePNG;
use chillerlan\QRCode\Output\QRMarkupSVG;

/**
 * Service pembungkus chillerlan/php-qrcode.
 * Output: PNG via GD (kompatibel semua QR scanner), fallback ke SVG jika GD tidak tersedia.
 * Menghasilkan file ke public/uploads/qrcodes/ dan mengembalikan path relatif-publik-nya.
 */
class QrCodeService
{
    /** Direktori simpan file QR (relatif terhadap FCPATH) */
    private string $storageDir;

    /** Base URL publik untuk direktori tersebut */
    private string $publicDir;

    public function __construct()
    {
        $this->storageDir = FCPATH . 'uploads/qrcodes/';
        $this->publicDir  = 'uploads/qrcodes/';

        if (!is_dir($this->storageDir)) {
            mkdir($this->storageDir, 0755, true);
        }
    }

    /**
     * Generate QR Code untuk $content dan simpan ke disk.
     * Menggunakan PNG (via GD) agar bisa dibaca semua QR scanner.
     * Fallback ke SVG jika GD tidak tersedia di server.
     *
     * @param  string $content  Teks/URL yang di-encode ke QR
     * @param  string $filename Nama file tanpa ekstensi (default: random)
     * @return string           Path relatif-publik (misalnya uploads/qrcodes/abc123.png)
     */
    public function generate(string $content, string $filename = ''): string
    {
        if ($filename === '') {
            $filename = bin2hex(random_bytes(8));
        }

        // Hapus ekstensi lama jika sudah disertakan
        $filename = pathinfo($filename, PATHINFO_FILENAME);

        // Pilih output: PNG jika GD tersedia, fallback SVG
        if (extension_loaded('gd')) {
            $ext      = 'png';
            $filePath = $this->storageDir . $filename . '.png';
            $options  = new QROptions([
                'outputInterface' => QRGdImagePNG::class,
                'eccLevel'        => EccLevel::M,
                'scale'           => 10,
                'outputBase64'    => false,
                'imageTransparent' => false,
            ]);
        } else {
            $ext      = 'svg';
            $filePath = $this->storageDir . $filename . '.svg';
            $options  = new QROptions([
                'outputInterface' => QRMarkupSVG::class,
                'eccLevel'        => EccLevel::M,
                'scale'           => 10,
                'outputBase64'    => false,
            ]);
        }

        $qrcode = new QRCode($options);
        $qrcode->render($content, $filePath);

        return $this->publicDir . $filename . '.' . $ext;
    }

    /**
     * Hapus file QR dari disk jika ada.
     */
    public function delete(string $relativePath): void
    {
        if (!$relativePath) return;
        $abs = FCPATH . ltrim($relativePath, '/');
        if (is_file($abs)) {
            unlink($abs);
        }
    }

    /**
     * Kembalikan URL penuh yang bisa diakses browser.
     */
    public function publicUrl(string $relativePath): string
    {
        return base_url($relativePath);
    }
}
