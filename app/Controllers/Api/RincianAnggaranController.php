<?php

namespace App\Controllers\Api;

use App\Models\KegiatanModel;
use App\Models\RincianAnggaranModel;
use App\Models\OffBudgetSumberModel;
use CodeIgniter\HTTP\ResponseInterface;

/**
 * RincianAnggaranController
 *
 * Mengelola komponen biaya (rincian anggaran) per kegiatan.
 * Hak akses: direktur + perencana_anggaran (write), semua role (read).
 *
 * Setiap kali rincian berubah, pagu_anggaran kegiatan di-sync otomatis
 * ke SUM(subtotal) seluruh rincian.
 */
class RincianAnggaranController extends BaseApiController
{
    private RincianAnggaranModel $model;
    private KegiatanModel        $kegiatanModel;

    public function __construct()
    {
        $this->model         = new RincianAnggaranModel();
        $this->kegiatanModel = new KegiatanModel();
    }

    // ----------------------------------------------------------------
    // GET /api/v1/kegiatan/:id/rincian
    // ----------------------------------------------------------------
    public function index(int $kegiatanId): ResponseInterface
    {
        $kegiatan = $this->kegiatanModel->find($kegiatanId);
        if (! $kegiatan) return $this->fail('Kegiatan tidak ditemukan.', 404);

        $rows  = $this->model->getByKegiatan($kegiatanId);
        $total = $this->model->getTotalByKegiatan($kegiatanId);

        return $this->success([
            'rows'  => $rows,
            'total' => $total,
        ]);
    }

    // ----------------------------------------------------------------
    // GET /api/v1/kegiatan/:id/rincian/sisa
    // Kembalikan setiap komponen beserta sisa volume & nominal sisa.
    // Digunakan oleh form Input Realisasi (on-budget) agar user bisa
    // memilih komponen & sistem otomatis split ke komponen berikutnya.
    // ----------------------------------------------------------------
    public function sisa(int $kegiatanId): ResponseInterface
    {
        $kegiatan = $this->kegiatanModel->find($kegiatanId);
        if (! $kegiatan) return $this->fail('Kegiatan tidak ditemukan.', 404);

        $rows = $this->model->getSisaByKegiatan($kegiatanId);
        return $this->success(['rows' => $rows]);
    }

    // ----------------------------------------------------------------
    // POST /api/v1/kegiatan/:id/rincian
    // ----------------------------------------------------------------
    public function create(int $kegiatanId): ResponseInterface
    {
        $this->requireRole(['direktur', 'perencana_anggaran']);

        $kegiatan = $this->kegiatanModel->find($kegiatanId);
        if (! $kegiatan) return $this->fail('Kegiatan tidak ditemukan.', 404);

        $data = $this->request->getJSON(true) ?? $this->request->getPost();

        $rules = [
            'komponen'     => 'required|max_length[300]',
            'qty'          => 'required|numeric',
            'volume'       => 'required|numeric',
            'harga_satuan' => 'required|numeric',
        ];
        if (! $this->validate($rules)) {
            return $this->fail(implode(' ', $this->validator->getErrors()), 422);
        }

        $qty      = (float) $data['qty'];
        $volume   = (float) $data['volume'];
        $harga    = (float) $data['harga_satuan'];
        $subtotal = RincianAnggaranModel::hitungSubtotal($qty, $volume, $harga);

        $insert = [
            'kegiatan_id'  => $kegiatanId,
            'urutan'       => $this->model->getNextUrutan($kegiatanId),
            'komponen'     => trim($data['komponen']),
            'uraian'       => isset($data['uraian']) ? trim($data['uraian']) : null,
            'qty'          => $qty,
            'satuan_qty'   => $data['satuan_qty'] ?? null,
            'volume'       => $volume,
            'satuan_vol'   => $data['satuan_vol'] ?? null,
            'harga_satuan' => $harga,
            'subtotal'     => $subtotal,
            'created_by'   => $this->userId(),
        ];

        $this->model->insert($insert);
        $newId = $this->model->insertID();

        $this->syncPagu($kegiatanId);
        $this->auditLog("Tambah rincian anggaran: {$insert['komponen']}", 'rincian_anggaran', $newId, null, $insert);

        return $this->success(['id' => $newId, 'subtotal' => $subtotal], 'Rincian berhasil ditambahkan.', 201);
    }

    // ----------------------------------------------------------------
    // PUT /api/v1/kegiatan/:id/rincian/:rid
    // ----------------------------------------------------------------
    public function update(int $kegiatanId, int $rid): ResponseInterface
    {
        $this->requireRole(['direktur', 'perencana_anggaran']);

        $row = $this->model->find($rid);
        if (! $row || (int) $row['kegiatan_id'] !== $kegiatanId) {
            return $this->fail('Rincian tidak ditemukan.', 404);
        }

        $data    = $this->request->getJSON(true) ?? [];
        $allowed = ['komponen', 'uraian', 'qty', 'satuan_qty', 'volume', 'satuan_vol', 'harga_satuan', 'urutan'];
        $update  = array_intersect_key($data, array_flip($allowed));
        if (empty($update)) return $this->fail('Tidak ada data yang diubah.', 422);

        // Recalculate subtotal jika salah satu komponen perhitungan berubah
        $qty   = isset($update['qty'])          ? (float) $update['qty']          : (float) $row['qty'];
        $vol   = isset($update['volume'])       ? (float) $update['volume']       : (float) $row['volume'];
        $harga = isset($update['harga_satuan']) ? (float) $update['harga_satuan'] : (float) $row['harga_satuan'];
        $update['subtotal'] = RincianAnggaranModel::hitungSubtotal($qty, $vol, $harga);

        if (isset($update['komponen']))    $update['komponen'] = trim($update['komponen']);
        if (isset($update['uraian']))      $update['uraian']   = trim($update['uraian']) ?: null;

        $this->model->update($rid, $update);
        $this->syncPagu($kegiatanId);
        $this->auditLog("Update rincian anggaran #{$rid}", 'rincian_anggaran', $rid, $row, $update);

        return $this->success(['subtotal' => $update['subtotal']], 'Rincian berhasil diperbarui.');
    }

    // ----------------------------------------------------------------
    // DELETE /api/v1/kegiatan/:id/rincian/:rid
    // ----------------------------------------------------------------
    public function delete(int $kegiatanId, int $rid): ResponseInterface
    {
        $this->requireRole(['direktur', 'perencana_anggaran']);

        $row = $this->model->find($rid);
        if (! $row || (int) $row['kegiatan_id'] !== $kegiatanId) {
            return $this->fail('Rincian tidak ditemukan.', 404);
        }

        $this->model->delete($rid);
        $this->syncPagu($kegiatanId);
        $this->auditLog("Hapus rincian anggaran: {$row['komponen']}", 'rincian_anggaran', $rid, $row, null);

        return $this->success(null, 'Rincian berhasil dihapus.');
    }

    // ----------------------------------------------------------------
    // GET /api/v1/kegiatan/:id/sumber-dialihkan
    // Daftar seluruh alokasi yang diambil dari kegiatan on-budget ini
    // ke kegiatan off-budget (atau on-budget) lain.
    // ----------------------------------------------------------------
    public function sumberDialihkan(int $kegiatanId): ResponseInterface
    {
        $kegiatan = $this->kegiatanModel->find($kegiatanId);
        if (! $kegiatan) return $this->fail('Kegiatan tidak ditemukan.', 404);

        $sumberModel = new OffBudgetSumberModel();
        $rows        = $sumberModel->getAlokasiDariSumber($kegiatanId);

        return $this->success(['rows' => $rows]);
    }

    // ----------------------------------------------------------------
    // GET  /api/v1/kegiatan/:id/sumber
    // List sumber yang di-ambil oleh kegiatan on-budget ini dari
    // kegiatan on-budget lain (sama persis model off-budget sumber,
    // bedanya off_budget_id = id kegiatan on-budget ini).
    // ----------------------------------------------------------------
    public function sumberIndex(int $kegiatanId): ResponseInterface
    {
        $kegiatan = $this->kegiatanModel->find($kegiatanId);
        if (! $kegiatan) return $this->fail('Kegiatan tidak ditemukan.', 404);

        $sumberModel = new OffBudgetSumberModel();
        $rows        = $sumberModel->getSumberByOffBudget($kegiatanId);
        return $this->success($rows);
    }

    // ----------------------------------------------------------------
    // POST /api/v1/kegiatan/:id/sumber
    // Tambah sumber dari on-budget lain ke kegiatan on-budget ini.
    // ----------------------------------------------------------------
    public function sumberCreate(int $kegiatanId): ResponseInterface
    {
        $this->requireRole(['direktur', 'perencana_anggaran']);

        $kegiatan = $this->kegiatanModel->find($kegiatanId);
        if (! $kegiatan) return $this->fail('Kegiatan tidak ditemukan.', 404);

        $data = $this->request->getJSON(true) ?? $this->request->getPost();

        if (empty($data['sumber_id'])) return $this->fail("Field 'sumber_id' wajib diisi.", 422);
        if (! isset($data['alokasi'])) return $this->fail("Field 'alokasi' wajib diisi.", 422);

        $sumber = $this->kegiatanModel->find((int) $data['sumber_id']);
        if (! $sumber)                      return $this->fail('Kegiatan sumber tidak ditemukan.', 404);
        if ($sumber['id'] === $kegiatanId)  return $this->fail('Sumber tidak boleh merujuk ke dirinya sendiri.', 422);

        $sumberModel = new OffBudgetSumberModel();
        $rincianId   = ! empty($data['rincian_anggaran_id']) ? (int) $data['rincian_anggaran_id'] : null;

        $existing = $sumberModel->getExisting($kegiatanId, (int) $data['sumber_id'], $rincianId);
        if ($existing) return $this->fail('Sumber + komponen ini sudah ditambahkan sebelumnya.', 422);

        $alokasi = (float) $data['alokasi'];
        if ($alokasi <= 0) return $this->fail('Alokasi harus lebih dari 0.', 422);

        // Validasi sisa komponen / sisa kegiatan sumber
        if ($rincianId !== null) {
            $sisaKomp = $this->_getSisaKomponen($rincianId, null);
            if ($alokasi > $sisaKomp + 1) {
                return $this->fail("Alokasi melebihi sisa komponen (sisa: Rp " . number_format($sisaKomp, 0, ',', '.') . ").", 422);
            }
        } else {
            $ringkasan    = $sumberModel->getSumberRingkasan((int) $data['sumber_id']);
            $sisaSumber   = $ringkasan['sisa_anggaran'] ?? 0;
            if ($alokasi > $sisaSumber + 1) {
                return $this->fail("Alokasi melebihi sisa anggaran sumber (sisa: Rp " . number_format($sisaSumber, 0, ',', '.') . ").", 422);
            }
        }

        $payload = [
            'off_budget_id'       => $kegiatanId,
            'sumber_id'           => (int) $data['sumber_id'],
            'rincian_anggaran_id' => $rincianId,
            'alokasi'             => $alokasi,
            'keterangan'          => $data['keterangan'] ?? null,
            'created_by'          => $this->userId(),
        ];

        $sumberModel->insert($payload);
        $newId = $sumberModel->insertID();

        // Sync pagu on-budget = pagu rincian + total alokasi tambahan dari sumber luar
        $this->_syncPaguDenganSumber($kegiatanId);

        $this->auditLog("Tambah sumber on-budget #{$kegiatanId} dari #{$data['sumber_id']} alokasi Rp{$alokasi}", 'off_budget_sumber', $newId, null, $payload);

        return $this->success(['id' => $newId], 'Sumber anggaran berhasil ditambahkan.', 201);
    }

    // ----------------------------------------------------------------
    // PUT /api/v1/kegiatan/:id/sumber/:rowId
    // ----------------------------------------------------------------
    public function sumberUpdate(int $kegiatanId, int $rowId): ResponseInterface
    {
        $this->requireRole(['direktur', 'perencana_anggaran']);

        $sumberModel = new OffBudgetSumberModel();
        $row         = $sumberModel->find($rowId);
        if (! $row || (int) $row['off_budget_id'] !== $kegiatanId) {
            return $this->fail('Data sumber tidak ditemukan.', 404);
        }

        $data    = $this->request->getJSON(true) ?? [];
        $allowed = ['alokasi', 'keterangan'];
        $update  = array_intersect_key($data, array_flip($allowed));
        if (empty($update)) return $this->fail('Tidak ada field yang diubah.', 422);

        if (isset($update['alokasi'])) {
            $rincianId    = ! empty($row['rincian_anggaran_id']) ? (int) $row['rincian_anggaran_id'] : null;
            if ($rincianId !== null) {
                $sisaKomp     = $this->_getSisaKomponen($rincianId, $rowId);
                $sisaTersedia = $sisaKomp + (float) $row['alokasi'];
                if ((float) $update['alokasi'] > $sisaTersedia + 1) {
                    return $this->fail("Alokasi melebihi sisa komponen (tersedia: Rp " . number_format($sisaTersedia, 0, ',', '.') . ").", 422);
                }
            } else {
                $ringkasan    = $sumberModel->getSumberRingkasan((int) $row['sumber_id']);
                $sisaTersedia = ($ringkasan['sisa_anggaran'] ?? 0) + (float) $row['alokasi'];
                if ((float) $update['alokasi'] > $sisaTersedia + 1) {
                    return $this->fail("Alokasi melebihi sisa anggaran sumber (tersedia: Rp " . number_format($sisaTersedia, 0, ',', '.') . ").", 422);
                }
            }
        }

        $sumberModel->update($rowId, $update);
        $this->_syncPaguDenganSumber($kegiatanId);
        $this->auditLog("Update sumber on-budget #{$rowId}", 'off_budget_sumber', $rowId, $row, $update);

        return $this->success(null, 'Sumber anggaran diperbarui.');
    }

    // ----------------------------------------------------------------
    // DELETE /api/v1/kegiatan/:id/sumber/:rowId
    // ----------------------------------------------------------------
    public function sumberDelete(int $kegiatanId, int $rowId): ResponseInterface
    {
        $this->requireRole(['direktur', 'perencana_anggaran']);

        $sumberModel = new OffBudgetSumberModel();
        $row         = $sumberModel->find($rowId);
        if (! $row || (int) $row['off_budget_id'] !== $kegiatanId) {
            return $this->fail('Data sumber tidak ditemukan.', 404);
        }

        $sumberModel->delete($rowId);
        $this->_syncPaguDenganSumber($kegiatanId);
        $this->auditLog("Hapus sumber on-budget #{$rowId} dari #{$kegiatanId}", 'off_budget_sumber', $rowId, $row);

        return $this->success(null, 'Sumber anggaran dihapus.');
    }

    // ----------------------------------------------------------------
    // Sync pagu_anggaran kegiatan = SUM(subtotal) semua rincian
    // ----------------------------------------------------------------
    private function syncPagu(int $kegiatanId): void
    {
        $total = $this->model->getTotalByKegiatan($kegiatanId);
        $this->kegiatanModel->update($kegiatanId, ['pagu_anggaran' => $total]);
    }

    /**
     * Sync pagu on-budget yang mengambil dari sumber luar:
     * pagu = SUM(rincian.subtotal) + SUM(off_budget_sumber.alokasi)
     */
    private function _syncPaguDenganSumber(int $kegiatanId): void
    {
        $rincianTotal = $this->model->getTotalByKegiatan($kegiatanId);
        $db           = \Config\Database::connect();
        $sumberTotal  = (float) ($db->query(
            "SELECT COALESCE(SUM(alokasi),0) AS t FROM off_budget_sumber WHERE off_budget_id = {$kegiatanId}"
        )->getFirstRow('array')['t'] ?? 0);
        $this->kegiatanModel->update($kegiatanId, ['pagu_anggaran' => $rincianTotal + $sumberTotal]);
    }

    /**
     * Hitung sisa komponen rincian (subtotal - alokasi_ob - realisasi_on).
     * Jika excludeRowId diisi, baris itu tidak dihitung (untuk kasus update).
     */
    private function _getSisaKomponen(int $rincianId, ?int $excludeRowId): float
    {
        $db      = \Config\Database::connect();
        $rincian = $db->query("SELECT subtotal FROM rincian_anggaran WHERE id = {$rincianId}")->getFirstRow('array');
        if (! $rincian) return 0.0;

        $subtotal   = (float) $rincian['subtotal'];
        $excludeSql = $excludeRowId ? "AND id != {$excludeRowId}" : '';

        $alokasiOb = (float) ($db->query("
            SELECT COALESCE(SUM(alokasi),0) AS total
            FROM off_budget_sumber
            WHERE rincian_anggaran_id = {$rincianId} {$excludeSql}
        ")->getFirstRow('array')['total'] ?? 0);

        $realisasi = (float) ($db->query("
            SELECT COALESCE(SUM(nominal),0) AS total
            FROM realisasi_anggaran
            WHERE rincian_anggaran_id = {$rincianId}
        ")->getFirstRow('array')['total'] ?? 0);

        return max(0.0, $subtotal - $alokasiOb - $realisasi);
    }
}
