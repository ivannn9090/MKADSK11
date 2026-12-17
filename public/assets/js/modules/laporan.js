/* ============================================================
   laporan.js — Laporan page (Progress & Anggaran)
   ============================================================ */
'use strict';

// State aktif: tab & tahun yang sedang dipilih
let _laporanTab   = 'progress';
let _laporanTahun = null;

async function renderLaporan() {
  _laporanTab   = 'progress';
  _laporanTahun = null;
  document.getElementById('mainContent').innerHTML = `
    <div style="display:flex;gap:10px;margin-bottom:20px">
      <button class="btn btn-primary" id="btnLaporanProgress" onclick="loadLaporanProgress()">📊 Progress</button>
      <button class="btn btn-outline" id="btnLaporanAnggaran" onclick="loadLaporanAnggaran()">💰 Anggaran</button>
    </div>
    <div id="laporanContent"></div>
  `;
  loadLaporanProgress();
}

/** Render dropdown filter tahun; on-change memanggil ulang tab yang aktif */
function _laporanTahunFilter(tahun, tahunList) {
  const opts = (tahunList && tahunList.length)
    ? tahunList.map(y => `<option value="${y}" ${y == tahun ? 'selected' : ''}>${y}</option>`).join('')
    : `<option value="${tahun}" selected>${tahun}</option>`;
  return `
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:16px">
      <label style="font-size:13px;font-weight:600;color:var(--gray-600,#4b5563);white-space:nowrap">📅 Tahun:</label>
      <select id="laporanTahunFilter"
        style="padding:5px 12px;border:1px solid var(--gray-300,#d1d5db);border-radius:6px;
               font-size:13.5px;font-weight:600;background:#fff;cursor:pointer;color:var(--gray-700,#374151)"
        onchange="_laporanChangeTahun(this.value)">
        ${opts}
      </select>
    </div>`;
}

function _laporanChangeTahun(tahun) {
  _laporanTahun = tahun;
  if (_laporanTab === 'progress') loadLaporanProgress(tahun);
  else loadLaporanAnggaran(tahun);
}

async function loadLaporanProgress(tahun = null) {
  _laporanTab = 'progress';
  if (tahun !== null) _laporanTahun = tahun;
  document.getElementById('btnLaporanProgress').className = 'btn btn-primary';
  document.getElementById('btnLaporanAnggaran').className = 'btn btn-outline';
  document.getElementById('laporanContent').innerHTML = '<div class="loading-page"><div class="spinner-lg"></div></div>';

  const query = _laporanTahun ? `laporan/progress?tahun=${_laporanTahun}` : 'laporan/progress';
  const res = await apiGet(query);
  if (!res || !res.status) { showError('Gagal memuat laporan'); return; }
  const { tahun: tahunAktif, tahun_list, rows } = res.data;
  _laporanTahun = tahunAktif;

  document.getElementById('laporanContent').innerHTML = `
    ${_laporanTahunFilter(tahunAktif, tahun_list)}
    <div class="section-header">
      <div class="section-title">Laporan Progress Kegiatan <span style="font-size:13px;font-weight:400;color:#64748b">Tahun ${tahunAktif}</span></div>
      <button class="btn btn-outline btn-sm" onclick="exportTableToCSV('tblProgress','laporan_progress_${tahunAktif}')">⬇️ Export CSV</button>
    </div>
    <div class="table-wrap">
      <table id="tblProgress">
        <thead>
          <tr>
            <th>No</th><th>Nama Kegiatan</th><th>Ketua Tim</th>
            <th>Progress</th><th>Task Selesai</th><th>Task Total</th><th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((r, i) => `
            <tr>
              <td>${i+1}</td>
              <td>${esc(r.nama_kegiatan)}</td>
              <td>${esc(r.ketua_tim_nama || '—')}</td>
              <td>
                <div class="progress-bar" style="max-width:120px;display:inline-block;vertical-align:middle;margin-right:6px">
                  <div class="progress-fill progress-${progressColor(r.progress)}" style="width:${r.progress}%"></div>
                </div>
                ${r.progress}%
              </td>
              <td>${r.tasks_selesai}</td>
              <td>${r.total_tasks}</td>
              <td><span class="status-badge status-${r.status}">${statusLabel(r.status)}</span></td>
            </tr>
          `).join('') || '<tr><td colspan="7" style="text-align:center;padding:24px;color:#94a3b8">Tidak ada data</td></tr>'}
        </tbody>
      </table>
    </div>
  `;
}

async function loadLaporanAnggaran(tahun = null) {
  _laporanTab = 'anggaran';
  if (tahun !== null) _laporanTahun = tahun;
  document.getElementById('btnLaporanProgress').className = 'btn btn-outline';
  document.getElementById('btnLaporanAnggaran').className = 'btn btn-primary';
  document.getElementById('laporanContent').innerHTML = '<div class="loading-page"><div class="spinner-lg"></div></div>';

  const query = _laporanTahun ? `laporan/anggaran?tahun=${_laporanTahun}` : 'laporan/anggaran';
  const res = await apiGet(query);
  if (!res || !res.status) { showError('Gagal memuat laporan'); return; }
  const { tahun: tahunAktif, tahun_list, rows, totals } = res.data;
  _laporanTahun = tahunAktif;

  document.getElementById('laporanContent').innerHTML = `
    ${_laporanTahunFilter(tahunAktif, tahun_list)}
    <div class="section-header">
      <div class="section-title">Laporan Anggaran Kegiatan <span style="font-size:13px;font-weight:400;color:#64748b">Tahun ${tahunAktif}</span></div>
      <button class="btn btn-outline btn-sm" onclick="exportTableToCSV('tblAnggaran','laporan_anggaran_${tahunAktif}')">⬇️ Export CSV</button>
    </div>
    <div class="stats-grid" style="margin-bottom:16px">
      <div class="stat-card blue"><div class="stat-label">Total Pagu</div><div class="stat-value" style="font-size:18px">${rupiah(totals.total_pagu)}</div></div>
      <div class="stat-card green"><div class="stat-label">Total Realisasi</div><div class="stat-value" style="font-size:18px">${rupiah(totals.total_realisasi)}</div></div>
      <div class="stat-card yellow"><div class="stat-label">Total Sisa</div><div class="stat-value" style="font-size:18px">${rupiah(totals.total_sisa)}</div></div>
      <div class="stat-card blue"><div class="stat-label">Serapan</div><div class="stat-value">${totals.persentase_serapan}%</div></div>
    </div>
    <div class="table-wrap">
      <table id="tblAnggaran">
        <thead>
          <tr>
            <th style="width:36px"></th>
            <th>No</th><th>Nama Kegiatan</th><th>Tim</th>
            <th>Pagu Anggaran</th><th>Realisasi</th><th>Sisa</th><th>Serapan</th><th>Status</th>
          </tr>
        </thead>
        <tbody id="tbodyAnggaran">
          ${rows.length === 0
            ? '<tr><td colspan="9" style="text-align:center;padding:24px;color:#94a3b8">Tidak ada data</td></tr>'
            : rows.map((r, i) => `
              <tr class="ang-row-parent" data-id="${r.id}" onclick="toggleAnggaranRincian(${r.id}, this)" style="cursor:pointer">
                <td class="ang-expand-cell"><span class="ang-expand-icon" id="ang-icon-${r.id}">▶</span></td>
                <td>${i+1}</td>
                <td><strong>${esc(r.nama_kegiatan)}</strong></td>
                <td>${esc(r.nama_tim || '—')}</td>
                <td>${rupiah(r.pagu_anggaran)}</td>
                <td>${rupiah(r.total_realisasi)}</td>
                <td class="${+r.sisa_anggaran < 0 ? 'text-danger' : ''}">${rupiah(r.sisa_anggaran)}</td>
                <td>
                  <div class="ang-serapan-wrap">
                    <div class="ang-serapan-bar"><div class="ang-serapan-fill" style="width:${Math.min(r.persentase_serapan,100)}%;background:${serapanColor(r.persentase_serapan)}"></div></div>
                    <span>${r.persentase_serapan}%</span>
                  </div>
                </td>
                <td><span class="status-badge status-${r.status}">${statusLabel(r.status)}</span></td>
              </tr>
              <tr class="ang-row-detail" id="ang-detail-${r.id}" style="display:none">
                <td colspan="9" style="padding:0">
                  <div class="ang-detail-inner" id="ang-detail-inner-${r.id}">
                    <div class="loading-inline"><div class="spinner"></div> Memuat rincian…</div>
                  </div>
                </td>
              </tr>
            `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

/** Toggle expand/collapse baris rincian anggaran per kegiatan */
async function toggleAnggaranRincian(id, parentRow) {
  const detailRow  = document.getElementById(`ang-detail-${id}`);
  const icon       = document.getElementById(`ang-icon-${id}`);
  const innerWrap  = document.getElementById(`ang-detail-inner-${id}`);
  const isOpen     = detailRow.style.display !== 'none';

  if (isOpen) {
    detailRow.style.display = 'none';
    icon.textContent = '▶';
    icon.classList.remove('ang-icon-open');
    return;
  }

  // Buka dulu (tampilkan spinner)
  detailRow.style.display = '';
  icon.textContent = '▼';
  icon.classList.add('ang-icon-open');

  // Kalau sudah pernah di-load (ada tabel), langsung tampil ulang
  if (innerWrap.dataset.loaded === '1') return;

  const res = await apiGet(`laporan/anggaran/${id}/rincian`);
  if (!res || !res.status) {
    innerWrap.innerHTML = '<div style="padding:16px;color:#ef4444">Gagal memuat rincian.</div>';
    return;
  }

  const { rincian, totals: rt } = res.data;
  innerWrap.dataset.loaded = '1';

  if (!rincian || rincian.length === 0) {
    innerWrap.innerHTML = '<div style="padding:16px;color:#94a3b8;font-size:13px">Belum ada rincian anggaran untuk kegiatan ini.</div>';
    return;
  }

  innerWrap.innerHTML = `
    <div class="ang-rincian-wrap">
      <table class="ang-rincian-table">
        <thead>
          <tr>
            <th>No</th>
            <th>Komponen</th>
            <th>Uraian</th>
            <th style="text-align:right">Qty</th>
            <th style="text-align:right">Vol</th>
            <th style="text-align:right">Harga Satuan</th>
            <th style="text-align:right">Subtotal</th>
            <th style="text-align:right">Realisasi</th>
            <th style="text-align:right">Sisa</th>
            <th>Serapan</th>
          </tr>
        </thead>
        <tbody>
          ${rincian.map((rc, i) => `
            <tr>
              <td>${i+1}</td>
              <td><strong>${esc(rc.komponen)}</strong></td>
              <td>${esc(rc.uraian || '—')}</td>
              <td style="text-align:right">${rc.qty} ${esc(rc.satuan_qty || '')}</td>
              <td style="text-align:right">${rc.volume} ${esc(rc.satuan_vol || '')}</td>
              <td style="text-align:right">${rupiah(rc.harga_satuan)}</td>
              <td style="text-align:right"><strong>${rupiah(rc.subtotal)}</strong></td>
              <td style="text-align:right">${rupiah(rc.total_realisasi)}</td>
              <td style="text-align:right" class="${+rc.sisa < 0 ? 'text-danger' : ''}">${rupiah(rc.sisa)}</td>
              <td>
                <div class="ang-serapan-wrap" style="min-width:80px">
                  <div class="ang-serapan-bar"><div class="ang-serapan-fill" style="width:${Math.min(rc.persentase_serapan,100)}%;background:${serapanColor(rc.persentase_serapan)}"></div></div>
                  <span>${rc.persentase_serapan}%</span>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
        <tfoot>
          <tr class="ang-rincian-foot">
            <td colspan="6" style="text-align:right;font-weight:700">Total Rincian</td>
            <td style="text-align:right;font-weight:700">${rupiah(rt.total_subtotal)}</td>
            <td style="text-align:right;font-weight:700">${rupiah(rt.total_realisasi)}</td>
            <td style="text-align:right;font-weight:700" class="${+rt.total_sisa < 0 ? 'text-danger' : ''}">${rupiah(rt.total_sisa)}</td>
            <td style="font-weight:700">${rt.persentase_serapan}%</td>
          </tr>
        </tfoot>
      </table>
    </div>
  `;
}

/** Warna progress bar serapan anggaran */
function serapanColor(pct) {
  if (pct >= 90) return '#22c55e';
  if (pct >= 60) return '#3b82f6';
  if (pct >= 30) return '#f59e0b';
  return '#ef4444';
}
