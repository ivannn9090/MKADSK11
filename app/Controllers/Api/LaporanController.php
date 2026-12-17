<?php

namespace App\Controllers\Api;

use CodeIgniter\HTTP\ResponseInterface;

class LaporanController extends BaseApiController
{
    /** Ambil daftar tahun yang tersedia dari tabel kegiatan */
    private function getTahunList($db): array
    {
        $tahunList = array_unique(array_merge(
            array_column($db->query("SELECT DISTINCT YEAR(tanggal_mulai) AS y FROM kegiatan WHERE tanggal_mulai IS NOT NULL")->getResultArray(), 'y'),
            array_column($db->query("SELECT DISTINCT YEAR(tanggal_selesai) AS y FROM kegiatan WHERE tanggal_selesai IS NOT NULL")->getResultArray(), 'y')
        ));
        rsort($tahunList);
        return array_values(array_filter($tahunList, fn($y) => $y >= 2000));
    }

    /** Parse & validasi parameter ?tahun= dari query string */
    private function parseTahun(): int
    {
        $p = $this->request->getGet('tahun');
        return ($p && ctype_digit((string)$p) && (int)$p >= 2000) ? (int)$p : (int) date('Y');
    }

    public function progress(): ResponseInterface
    {
        $db    = \Config\Database::connect();
        $tahun = $this->parseTahun();

        $joinTim  = '';
        $whereTim = '';

        // Filter per-tim hanya berlaku untuk role 'klien'
        if ($this->userRole() === 'klien') {
            $joinTim = 'JOIN team_members tm2 ON tm2.team_id = k.team_id AND tm2.user_id = ' . $this->userId();
        }

        $rows = $db->query("
            SELECT k.id, k.nama_kegiatan, k.status, k.tanggal_mulai, k.tanggal_selesai,
                   t.nama_tim, u.nama AS ketua_tim_nama,
                   COUNT(tk.id) AS total_tasks,
                   SUM(tk.status='selesai') AS tasks_selesai,
                   SUM(tk.status='sedang_berjalan') AS tasks_berjalan,
                   SUM(tk.status='belum_dimulai') AS tasks_belum
            FROM kegiatan k
            LEFT JOIN teams t ON t.id = k.team_id
            LEFT JOIN users u ON u.id = t.ketua_tim_id
            LEFT JOIN tasks tk ON tk.kegiatan_id = k.id
            {$joinTim}
            WHERE YEAR(k.tanggal_mulai) = {$tahun} OR YEAR(k.tanggal_selesai) = {$tahun}
            GROUP BY k.id
            ORDER BY k.nama_kegiatan
        ")->getResultArray();

        foreach ($rows as &$row) {
            $row['tasks_berjalan'] = $row['tasks_berjalan'] ?? 0;
            $row['progress']       = $row['total_tasks'] > 0
                ? round((($row['tasks_selesai'] + $row['tasks_berjalan'] * 0.5) / $row['total_tasks']) * 100, 2) : 0;
        }

        return $this->success([
            'tahun'      => $tahun,
            'tahun_list' => $this->getTahunList($db),
            'rows'       => $rows,
        ]);
    }

    public function anggaran(): ResponseInterface
    {
        $db    = \Config\Database::connect();
        $tahun = $this->parseTahun();

        $joinTim = '';

        // Filter per-tim hanya berlaku untuk role 'klien'
        if ($this->userRole() === 'klien') {
            $joinTim = 'JOIN team_members tm2 ON tm2.team_id = k.team_id AND tm2.user_id = ' . $this->userId();
        }

        $rows = $db->query("
            SELECT k.id, k.nama_kegiatan, k.pagu_anggaran, k.status,
                   t.nama_tim, u.nama AS ketua_tim_nama,
                   k.tanggal_mulai, k.tanggal_selesai,
                   COALESCE(SUM(r.nominal), 0) AS total_realisasi
            FROM kegiatan k
            LEFT JOIN teams t ON t.id = k.team_id
            LEFT JOIN users u ON u.id = t.ketua_tim_id
            LEFT JOIN realisasi_anggaran r ON r.kegiatan_id = k.id
            {$joinTim}
            WHERE YEAR(k.tanggal_mulai) = {$tahun} OR YEAR(k.tanggal_selesai) = {$tahun}
            GROUP BY k.id
            ORDER BY k.nama_kegiatan
        ")->getResultArray();

        foreach ($rows as &$row) {
            $row['sisa_anggaran']      = $row['pagu_anggaran'] - $row['total_realisasi'];
            $row['persentase_serapan'] = $row['pagu_anggaran'] > 0
                ? round(($row['total_realisasi'] / $row['pagu_anggaran']) * 100, 2) : 0;
        }

        $totals = [
            'total_pagu'         => array_sum(array_column($rows, 'pagu_anggaran')),
            'total_realisasi'    => array_sum(array_column($rows, 'total_realisasi')),
            'total_sisa'         => array_sum(array_column($rows, 'sisa_anggaran')),
            'persentase_serapan' => 0,
        ];
        if ($totals['total_pagu'] > 0) {
            $totals['persentase_serapan'] = round(($totals['total_realisasi'] / $totals['total_pagu']) * 100, 2);
        }

        return $this->success([
            'tahun'      => $tahun,
            'tahun_list' => $this->getTahunList($db),
            'rows'       => $rows,
            'totals'     => $totals,
        ]);
    }

    // -------------------------------------------------------------------------
    // GET api/v1/laporan/anggaran/:id/rincian
    // Dropdown rincian anggaran per kegiatan — setiap komponen + realisasi terpakai
    // -------------------------------------------------------------------------
    public function anggaranRincian(int $kegiatanId): ResponseInterface
    {
        $db = \Config\Database::connect();

        // Pastikan kegiatan ada (dan klien hanya boleh lihat tim-nya)
        $kBuilder = $db->table('kegiatan k')
                       ->select('k.id, k.nama_kegiatan, k.pagu_anggaran, k.status, t.nama_tim')
                       ->join('teams t', 't.id = k.team_id', 'left')
                       ->where('k.id', $kegiatanId);

        if ($this->userRole() === 'klien') {
            $kBuilder->join('team_members tm2', 'tm2.team_id = k.team_id AND tm2.user_id = ' . $this->userId());
        }

        $kegiatan = $kBuilder->get()->getRowArray();
        if (!$kegiatan) {
            return $this->fail('Kegiatan tidak ditemukan atau akses ditolak.', 404);
        }

        // Rincian anggaran per komponen + realisasi yang sudah terpakai
        $rincian = $db->query("
            SELECT
                ra.id,
                ra.urutan,
                ra.komponen,
                ra.uraian,
                ra.qty,
                ra.satuan_qty,
                ra.volume,
                ra.satuan_vol,
                ra.harga_satuan,
                ra.subtotal,
                COALESCE(SUM(rl.nominal), 0)                                   AS total_realisasi,
                ra.subtotal - COALESCE(SUM(rl.nominal), 0)                     AS sisa,
                CASE WHEN ra.subtotal > 0
                     THEN ROUND(COALESCE(SUM(rl.nominal), 0) / ra.subtotal * 100, 2)
                     ELSE 0 END                                                 AS persentase_serapan
            FROM rincian_anggaran ra
            LEFT JOIN realisasi_anggaran rl ON rl.rincian_anggaran_id = ra.id
            WHERE ra.kegiatan_id = {$kegiatanId}
            GROUP BY ra.id
            ORDER BY ra.urutan ASC, ra.id ASC
        ")->getResultArray();

        // Angka total rincian
        $totalSubtotal    = array_sum(array_column($rincian, 'subtotal'));
        $totalRealisasi   = array_sum(array_column($rincian, 'total_realisasi'));
        $totalSisa        = $totalSubtotal - $totalRealisasi;
        $persentaseTotal  = $totalSubtotal > 0
            ? round($totalRealisasi / $totalSubtotal * 100, 2) : 0;

        return $this->success([
            'kegiatan' => $kegiatan,
            'rincian'  => $rincian,
            'totals'   => [
                'total_subtotal'      => $totalSubtotal,
                'total_realisasi'     => $totalRealisasi,
                'total_sisa'          => $totalSisa,
                'persentase_serapan'  => $persentaseTotal,
            ],
        ]);
    }
}
