/* ============================================================
   rincian-anggaran.js — Komponen biaya penyusun pagu kegiatan
   Hak akses write: direktur + perencana_anggaran
   ============================================================ */
'use strict';

// Satuan yang sering dipakai — user tetap bisa ketik bebas
const SATUAN_QTY_LIST = ['Orang', 'Unit', 'Eksemplar', 'Paket', 'Lembar', 'Buah', 'Set', 'Kali'];
const SATUAN_VOL_LIST = ['Kali', 'Hari', 'Kegiatan', 'Bulan', 'Tahun', 'Jam', 'Sesi'];

// ---------------------------------------------------------------
// Render tab Rincian Anggaran (dipanggil dari kegiatan.js)
// ---------------------------------------------------------------
async function loadRincianAnggaran(kegiatanId, isOffBudget = false) {
  const container = document.getElementById(`tab-rincian-${kegiatanId}`);
  if (!container) return;
  container.innerHTML = '<div style="padding:20px;text-align:center"><div class="spinner-lg"></div></div>';

  // Off-budget: endpoint khusus sumber. On-budget: /rincian/sisa
  const endpoint = isOffBudget
    ? `off-budget/${kegiatanId}/rincian`
    : `kegiatan/${kegiatanId}/rincian/sisa`;

  // On-budget: fetch juga sumber yang diambil + alokasi yang dialihkan
  const fetches = [apiGet(endpoint)];
  if (!isOffBudget) {
    fetches.push(apiGet(`kegiatan/${kegiatanId}/sumber`));
    fetches.push(apiGet(`kegiatan/${kegiatanId}/sumber-dialihkan`));
  }

  const [res, sumberRes, dialihkanRes] = await Promise.all(fetches);

  if (!res || !res.status) {
    container.innerHTML = '<div style="padding:16px;color:#dc2626">Gagal memuat rincian anggaran.</div>';
    return;
  }

  const rows         = res.data.rows  || [];
  const sumberRows   = sumberRes?.data  || [];          // sumber yang diambil (on-budget saja)
  const dialihkanRows = dialihkanRes?.data?.rows || []; // alokasi ke kegiatan lain
  const total        = rows.reduce((s, r) => s + parseFloat(r.subtotal || 0), 0)
                     + sumberRows.reduce((s, r) => s + parseFloat(r.alokasi || 0), 0);
  const canEdit      = !isOffBudget && hasPermission('anggaran.input');

  container.innerHTML = `
    ${canEdit ? `
      <div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap">
        <button class="btn btn-primary btn-sm" onclick="showFormTambahRincian(${kegiatanId})">
          + Tambah Komponen Biaya
        </button>
        <button class="btn btn-outline btn-sm" onclick="showOnBudgetSumberManager(${kegiatanId})">
          ⚙ Kelola Sumber Anggaran
        </button>
      </div>
    ` : ''}

    ${isOffBudget && rows.length > 0 ? `
      <div style="background:#f5f3ff;border:1px solid #c4b5fd;border-radius:7px;padding:9px 14px;
                  margin-bottom:12px;font-size:12px;color:#5b21b6;display:flex;align-items:center;gap:8px">
        <svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16"><path d="M13 9h-2V7h2m0 10h-2v-6h2m-1-9A10 10 0 0 0 2 12a10 10 0 0 0 10 10 10 10 0 0 0 10-10A10 10 0 0 0 12 2z"/></svg>
        Rincian anggaran ini otomatis berasal dari sumber yang dialokasikan. Untuk mengubah, kelola melalui <strong>⚙ Kelola Sumber</strong>.
      </div>
    ` : ''}

    <div id="rincianList-${kegiatanId}">
      ${renderRincianTable(rows, kegiatanId, canEdit, isOffBudget)}
    </div>

    ${!isOffBudget && sumberRows.length > 0 ? `
      <div style="margin-top:16px">
        <div style="font-weight:700;font-size:13px;color:#5b21b6;margin-bottom:8px">
          📥 Sumber Anggaran Tambahan (dari Kegiatan Lain)
        </div>
        <div class="rincian-table-wrap">
          <table class="rincian-table">
            <thead>
              <tr>
                <th>#</th><th>Kegiatan Sumber</th><th>Komponen</th>
                <th style="text-align:right">Alokasi</th><th>Keterangan</th>
              </tr>
            </thead>
            <tbody>
              ${sumberRows.map((s, i) => `
                <tr>
                  <td style="color:#94a3b8;text-align:center">${i+1}</td>
                  <td style="font-weight:600">${esc(s.sumber_nama)}</td>
                  <td>${s.rincian_komponen
                    ? `<span style="background:#eff6ff;color:#1e40af;padding:1px 7px;border-radius:6px;font-size:11px;font-weight:600">📋 ${esc(s.rincian_komponen)}</span>`
                    : `<span style="color:#94a3b8;font-size:11px">— seluruh kegiatan —</span>`}
                  </td>
                  <td style="text-align:right;font-weight:700;color:#5b21b6">${rupiah(s.alokasi)}</td>
                  <td style="font-size:12px;color:#64748b">${esc(s.keterangan || '—')}</td>
                </tr>
              `).join('')}
            </tbody>
            <tfoot>
              <tr style="background:#f3f0ff;font-weight:700">
                <td colspan="3" style="text-align:right;padding:8px;color:#5b21b6">Total Sumber Tambahan</td>
                <td style="text-align:right;padding:8px;color:#5b21b6">${rupiah(sumberRows.reduce((s,r)=>s+parseFloat(r.alokasi||0),0))}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    ` : ''}

    ${!isOffBudget && dialihkanRows.length > 0 ? `
      <div style="margin-top:16px">
        <div style="font-weight:700;font-size:13px;color:#d97706;margin-bottom:8px">
          📤 Dialihkan ke Kegiatan Lain
        </div>
        <div class="rincian-table-wrap">
          <table class="rincian-table">
            <thead>
              <tr>
                <th>#</th><th>Kegiatan Penerima</th><th>Komponen yang Dialihkan</th>
                <th style="text-align:right">Alokasi</th><th>Keterangan</th>
              </tr>
            </thead>
            <tbody>
              ${dialihkanRows.map((d, i) => `
                <tr>
                  <td style="color:#94a3b8;text-align:center">${i+1}</td>
                  <td style="font-weight:600">${esc(d.penerima_nama)}</td>
                  <td>${d.komponen_sumber
                    ? `<span style="background:#fefce8;color:#a16207;padding:1px 7px;border-radius:6px;font-size:11px;font-weight:600">📋 ${esc(d.komponen_sumber)}</span>`
                    : `<span style="color:#94a3b8;font-size:11px">— seluruh kegiatan —</span>`}
                  </td>
                  <td style="text-align:right;font-weight:700;color:#d97706">${rupiah(d.alokasi)}</td>
                  <td style="font-size:12px;color:#64748b">${esc(d.keterangan || '—')}</td>
                </tr>
              `).join('')}
            </tbody>
            <tfoot>
              <tr style="background:#fffbeb;font-weight:700">
                <td colspan="3" style="text-align:right;padding:8px;color:#d97706">Total Dialihkan</td>
                <td style="text-align:right;padding:8px;color:#d97706">${rupiah(dialihkanRows.reduce((s,r)=>s+parseFloat(r.alokasi||0),0))}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    ` : ''}

    <div class="rincian-total-bar" id="rincianTotalBar-${kegiatanId}">
      <span>${isOffBudget ? 'Total Alokasi Off Budget' : 'Total Pagu Anggaran (rincian + sumber tambahan)'}</span>
      <span class="rincian-total-val" id="rincianTotal-${kegiatanId}">${rupiah(total)}</span>
    </div>

    ${rows.length > 0 && canEdit ? `
      <div style="margin-top:10px;font-size:11.5px;color:#64748b">
        💡 Pagu anggaran kegiatan otomatis diperbarui setiap kali rincian atau sumber berubah.
      </div>
    ` : ''}
  `;
}

// ---------------------------------------------------------------
// Kelola Sumber Anggaran — On-Budget
// Reuse logika showSumberManager dari off-budget.js, bedanya
// endpoint mengacu ke kegiatan/:id/sumber
// ---------------------------------------------------------------
async function showOnBudgetSumberManager(kegiatanId) {
  openModal('Memuat...', '<div class="loading-page"><div class="spinner-lg"></div></div>', [], 'modal-lg');
  await _refreshOnBudgetSumberContent(kegiatanId);
}

async function _refreshOnBudgetSumberContent(kegiatanId) {
  const [sumberRes, allKegRes] = await Promise.all([
    apiGet(`kegiatan/${kegiatanId}/sumber`),
    apiGet('kegiatan/on-budget'),
  ]);

  const rows     = sumberRes?.data || [];
  // Semua on-budget kecuali dirinya sendiri sebagai pilihan sumber
  const onBudget = (allKegRes?.data || []).filter(k => k.id != kegiatanId);

  document.getElementById('modalTitle').textContent = '⚙ Kelola Sumber Anggaran On Budget';

  const sumberOptions = onBudget.map(k =>
    `<option value="${k.id}">${esc(k.nama_kegiatan)} (Pagu: ${rupiahSingkat(k.pagu_anggaran)})</option>`
  ).join('');

  document.getElementById('modalBody').innerHTML = `
    <div style="margin-bottom:20px">
      <div style="font-size:13px;font-weight:700;color:#1e293b;margin-bottom:10px">
        Daftar Sumber yang Diambil (${rows.length})
      </div>
      ${rows.length === 0
        ? `<div style="color:#9ca3af;font-size:12px;font-style:italic;padding:12px 0">Belum ada sumber tambahan. Tambahkan di bawah.</div>`
        : `<div class="table-wrap" style="margin:0">
            <table style="font-size:12px">
              <thead>
                <tr>
                  <th>Kegiatan Sumber</th><th>Komponen</th>
                  <th>Alokasi</th><th>Keterangan</th>
                  <th style="width:80px">Aksi</th>
                </tr>
              </thead>
              <tbody>
                ${rows.map(s => `
                  <tr id="obs-row-${s.id}">
                    <td style="font-weight:600">${esc(s.sumber_nama)}</td>
                    <td>${s.rincian_komponen
                      ? `<span style="background:#eff6ff;color:#1e40af;padding:1px 7px;border-radius:6px;font-size:11px;font-weight:600">📋 ${esc(s.rincian_komponen)}</span>`
                      : `<span style="color:#94a3b8;font-size:11px">— seluruh kegiatan —</span>`}
                    </td>
                    <td>
                      <input type="number" id="obs_alokasi_${s.id}" value="${s.alokasi}"
                        style="width:120px;padding:4px 8px;border:1px solid #d1d5db;border-radius:4px;font-size:12px">
                    </td>
                    <td>
                      <input type="text" id="obs_ket_${s.id}" value="${esc(s.keterangan||'')}"
                        placeholder="Keterangan..."
                        style="width:120px;padding:4px 8px;border:1px solid #d1d5db;border-radius:4px;font-size:12px">
                    </td>
                    <td style="white-space:nowrap">
                      <button class="btn btn-sm" style="background:#1d4ed8;color:#fff;font-size:11px;margin-right:4px"
                        onclick="_saveOnBudgetSumber(${kegiatanId}, ${s.id})">💾</button>
                      <button class="btn btn-sm btn-danger" style="font-size:11px"
                        onclick="_deleteOnBudgetSumber(${kegiatanId}, ${s.id}, '${esc(s.sumber_nama)}')">🗑</button>
                    </td>
                  </tr>`
                ).join('')}
              </tbody>
            </table>
          </div>`
      }
    </div>

    <div style="background:#f8fafc;border:1px solid #e5e7eb;border-radius:8px;padding:16px">
      <div style="font-size:13px;font-weight:700;color:#1e293b;margin-bottom:12px">+ Tambah Sumber Baru</div>
      ${onBudget.length === 0
        ? `<div style="color:#9ca3af;font-size:12px;font-style:italic">Tidak ada kegiatan on-budget lain tersedia.</div>`
        : `<div class="form-row form-row-2">
            <div class="form-group">
              <label>Kegiatan Sumber *</label>
              <select id="obs_new_sumber" onchange="_obLoadKomponenOnBudget(${kegiatanId})">
                <option value="">— Pilih Kegiatan —</option>
                ${sumberOptions}
              </select>
            </div>
            <div class="form-group">
              <label>Komponen Biaya <span style="font-weight:400;color:#94a3b8;font-size:11px">(opsional)</span></label>
              <select id="obs_new_rincian" disabled>
                <option value="">— pilih kegiatan dulu —</option>
              </select>
            </div>
          </div>
          <div class="form-group">
            <label>Alokasi (Rp) *
              <span id="obs_new_sisa_label" style="font-weight:400;color:#94a3b8;font-size:11px"></span>
            </label>
            <input type="number" id="obs_new_alokasi" placeholder="0">
          </div>
          <div class="form-group">
            <label>Keterangan</label>
            <input type="text" id="obs_new_ket" placeholder="Opsional">
          </div>
          <button class="btn btn-primary btn-sm" onclick="_addOnBudgetSumber(${kegiatanId})">+ Tambahkan Sumber</button>`
      }
    </div>
  `;

  document.getElementById('modalFooter').innerHTML =
    `<button class="btn btn-outline" onclick="closeModal()">Tutup</button>`;
}

async function _obLoadKomponenOnBudget(kegiatanId) {
  const sumberId    = document.getElementById('obs_new_sumber')?.value;
  const rincianSel  = document.getElementById('obs_new_rincian');
  const alokasiEl   = document.getElementById('obs_new_alokasi');
  const sisaLabelEl = document.getElementById('obs_new_sisa_label');

  if (!sumberId) {
    rincianSel.innerHTML = '<option value="">— pilih kegiatan dulu —</option>';
    rincianSel.disabled = true;
    if (sisaLabelEl) sisaLabelEl.textContent = '';
    return;
  }

  rincianSel.innerHTML = '<option value="">Memuat...</option>';
  rincianSel.disabled = true;

  const res = await apiGet(`kegiatan/${sumberId}/rincian/sisa`);
  const komponenRows = (res?.data?.rows || []).filter(r => parseFloat(r.nominal_sisa) > 0);

  if (komponenRows.length === 0) {
    rincianSel.innerHTML = '<option value="">— tidak ada komponen tersedia —</option>';
    if (sisaLabelEl) sisaLabelEl.textContent = '';
    return;
  }

  rincianSel.innerHTML = `
    <option value="">— semua komponen (tanpa pilih) —</option>
    ${komponenRows.map(r =>
      `<option value="${r.id}" data-sisa="${r.nominal_sisa}">${esc(r.komponen)} — sisa ${rupiah(parseFloat(r.nominal_sisa))}</option>`
    ).join('')}
  `;
  rincianSel.disabled = false;

  rincianSel.onchange = () => {
    const opt  = rincianSel.options[rincianSel.selectedIndex];
    const sisa = opt?.dataset?.sisa ? parseFloat(opt.dataset.sisa) : null;
    if (sisaLabelEl) sisaLabelEl.textContent = sisa != null ? `(maks ${rupiah(sisa)})` : '';
    if (alokasiEl && sisa != null && !alokasiEl.value) alokasiEl.value = sisa;
    if (alokasiEl && sisa != null) alokasiEl.max = sisa;
  };
  rincianSel.dispatchEvent(new Event('change'));
}

async function _addOnBudgetSumber(kegiatanId) {
  const sumber_id           = document.getElementById('obs_new_sumber')?.value;
  const rincian_anggaran_id = document.getElementById('obs_new_rincian')?.value || null;
  const alokasi             = document.getElementById('obs_new_alokasi')?.value;
  const keterangan          = document.getElementById('obs_new_ket')?.value?.trim() || null;

  if (!sumber_id)                        { showToast('Pilih kegiatan sumber', 'error'); return; }
  if (!alokasi || parseFloat(alokasi) <= 0) { showToast('Masukkan alokasi yang valid', 'error'); return; }

  const res = await apiPost(`kegiatan/${kegiatanId}/sumber`, {
    sumber_id,
    rincian_anggaran_id: rincian_anggaran_id ? parseInt(rincian_anggaran_id) : null,
    alokasi, keterangan,
  });
  if (res && res.status) {
    showToast('Sumber berhasil ditambahkan', 'success');
    await _refreshOnBudgetSumberContent(kegiatanId);
    loadRincianAnggaran(kegiatanId); // refresh tab rincian di latar belakang
  } else {
    showToast(res?.message || 'Gagal menambahkan sumber', 'error');
  }
}

async function _saveOnBudgetSumber(kegiatanId, rowId) {
  const alokasi    = document.getElementById(`obs_alokasi_${rowId}`)?.value;
  const keterangan = document.getElementById(`obs_ket_${rowId}`)?.value?.trim() || null;
  if (!alokasi || parseFloat(alokasi) <= 0) { showToast('Alokasi tidak valid', 'error'); return; }
  const res = await apiPut(`kegiatan/${kegiatanId}/sumber/${rowId}`, { alokasi, keterangan });
  if (res && res.status) {
    showToast('Sumber diperbarui', 'success');
    await _refreshOnBudgetSumberContent(kegiatanId);
    loadRincianAnggaran(kegiatanId);
  } else {
    showToast(res?.message || 'Gagal memperbarui', 'error');
  }
}

async function _deleteOnBudgetSumber(kegiatanId, rowId, nama) {
  if (!confirm(`Hapus sumber "${nama}" dari kegiatan ini?`)) return;
  const res = await apiDelete(`kegiatan/${kegiatanId}/sumber/${rowId}`);
  if (res && res.status) {
    showToast('Sumber dihapus', 'success');
    await _refreshOnBudgetSumberContent(kegiatanId);
    loadRincianAnggaran(kegiatanId);
  } else {
    showToast(res?.message || 'Gagal menghapus', 'error');
  }
}

function renderRincianTable(rows, kegiatanId, canEdit, isOffBudget = false) {
  if (!rows || rows.length === 0) {
    return `<div style="text-align:center;padding:32px;color:#94a3b8;font-size:13px">
      ${isOffBudget
        ? 'Belum ada sumber anggaran yang dialokasikan.<br>Tambahkan sumber melalui <strong>⚙ Kelola Sumber</strong>.'
        : `Belum ada komponen biaya.<br>${canEdit ? 'Klik <strong>+ Tambah Komponen Biaya</strong> untuk memulai.' : ''}`}
    </div>`;
  }

  const totalRealisasi = rows.reduce((s, r) => s + parseFloat(r.nominal_terpakai || 0), 0);
  const totalSubtotal  = rows.reduce((s, r) => s + parseFloat(r.subtotal || 0), 0);

  return `
    <div class="rincian-table-wrap">
      <table class="rincian-table">
        <thead>
          <tr>
            <th style="width:32px">#</th>
            <th>Komponen / Uraian</th>
            <th style="text-align:right;width:68px">Qty</th>
            <th style="width:64px">Satuan</th>
            <th style="text-align:right;width:68px">Volume</th>
            <th style="width:64px">Satuan</th>
            <th style="text-align:right;width:120px">Harga Satuan</th>
            <th style="text-align:right;width:120px">Subtotal</th>
            <th style="text-align:right;width:110px">Realisasi</th>
            ${canEdit ? '<th style="width:56px"></th>' : ''}
          </tr>
        </thead>
        <tbody>
          ${rows.map((r, i) => {
            const subtotal    = parseFloat(r.subtotal || 0);
            const terpakai    = parseFloat(r.nominal_terpakai || 0);
            const sisa        = parseFloat(r.nominal_sisa     || subtotal - terpakai);
            const rawPct      = subtotal > 0 ? Math.round(terpakai / subtotal * 100) : 0;
            const pct         = Math.min(100, rawPct); // display cap
            const serapanColor = rawPct > 100 ? '#dc2626'
                               : rawPct === 100 ? '#16a34a'
                               : rawPct >= 50   ? '#d97706'
                               :                  '#94a3b8';
            // OB sumber-only rows (no linked rincian_id): simplified display
            const isObSumber  = isOffBudget && !r.rincian_id;
            return `
            <tr id="rincian-row-${r.obs_id || r.id}">
              <td style="color:#94a3b8;font-size:12px;text-align:center">${i + 1}</td>
              <td>
                <div style="font-weight:600;font-size:13px">${esc(r.komponen)}</div>
                ${r.uraian ? `<div style="font-size:11.5px;color:#64748b;margin-top:2px">${esc(r.uraian)}</div>` : ''}
                ${isObSumber ? `<div style="font-size:11px;color:#7c3aed;margin-top:2px">⛓ Alokasi langsung dari sumber</div>` : ''}
              </td>
              ${isObSumber ? `
              <td colspan="5" style="text-align:center;color:#94a3b8;font-size:12px;font-style:italic">— alokasi sumber —</td>
              ` : `
              <td style="text-align:right">${formatAngka(r.qty)}</td>
              <td style="color:#64748b;font-size:12px">${esc(r.satuan_qty || '—')}</td>
              <td style="text-align:right">${formatAngka(r.volume)}</td>
              <td style="color:#64748b;font-size:12px">${esc(r.satuan_vol || '—')}</td>
              <td style="text-align:right">${rupiah(r.harga_satuan)}</td>
              `}
              <td style="text-align:right;font-weight:700;color:#1e40af">${rupiah(subtotal)}</td>
              <td style="text-align:right">
                <div style="font-weight:700;color:${serapanColor}">${rupiah(terpakai)}</div>
                <div style="font-size:10.5px;color:#94a3b8;margin-top:1px">${pct}%${rawPct > 100 ? ' ⚠' : ''} · sisa ${rupiahSingkat(sisa)}</div>
              </td>
              ${canEdit ? `
                <td style="white-space:nowrap;text-align:center">
                  <button class="btn-icon" title="Edit" onclick="showFormEditRincian(${kegiatanId}, ${r.id}, ${JSON.stringify(r).replace(/"/g,'&quot;')})">✏️</button>
                  <button class="btn-icon" title="Hapus" onclick="confirmHapusRincian(${kegiatanId}, ${r.id}, '${esc(r.komponen)}')">🗑️</button>
                </td>
              ` : ''}
            </tr>`;
          }).join('')}
        </tbody>
        <tfoot>
          <tr style="background:var(--gray-50);font-weight:700">
            <td colspan="7" style="text-align:right;padding:8px;font-size:12.5px;color:var(--gray-700)">Total</td>
            <td style="text-align:right;padding:8px;color:#1e40af;font-size:13px">${rupiah(totalSubtotal)}</td>
            <td style="text-align:right;padding:8px;color:#16a34a;font-size:13px">${rupiah(totalRealisasi)}</td>
            ${canEdit ? '<td></td>' : ''}
          </tr>
        </tfoot>
      </table>
    </div>
  `;
}

// ---------------------------------------------------------------
// Form Tambah / Edit Rincian
// ---------------------------------------------------------------
function showFormTambahRincian(kegiatanId) {
  _openRincianForm(kegiatanId, null, null);
}

function showFormEditRincian(kegiatanId, rid, data) {
  _openRincianForm(kegiatanId, rid, data);
}

function _openRincianForm(kegiatanId, rid, existing) {
  const isEdit = !!rid;
  const title  = isEdit ? 'Edit Komponen Biaya' : 'Tambah Komponen Biaya';

  const satuanQtyOpts = SATUAN_QTY_LIST.map(s =>
    `<option value="${s}" ${existing?.satuan_qty === s ? 'selected' : ''}>${s}</option>`
  ).join('');
  const satuanVolOpts = SATUAN_VOL_LIST.map(s =>
    `<option value="${s}" ${existing?.satuan_vol === s ? 'selected' : ''}>${s}</option>`
  ).join('');

  openModal(title, `
    <div class="form-group">
      <label>Komponen / Nama Item *</label>
      <input type="text" id="fr_komponen"
        placeholder="cth: Uang Harian Rapat, Narasumber, Pembelian Buku…"
        value="${esc(existing?.komponen || '')}">
    </div>
    <div class="form-group">
      <label>Uraian <span style="color:#94a3b8;font-weight:400">(opsional)</span></label>
      <input type="text" id="fr_uraian"
        placeholder="Keterangan tambahan, misal: termasuk transport"
        value="${esc(existing?.uraian || '')}">
    </div>

    <div class="rincian-kalkulasi-grid">
      <!-- Qty -->
      <div class="form-group">
        <label>Qty *</label>
        <input type="number" id="fr_qty" min="0" step="any"
          value="${existing?.qty ?? 1}" oninput="hitungPreviewRincian()">
      </div>
      <div class="form-group">
        <label>Satuan Qty</label>
        <input type="text" id="fr_satuan_qty" list="dlist_satuan_qty"
          placeholder="Orang, Unit…"
          value="${esc(existing?.satuan_qty || '')}">
        <datalist id="dlist_satuan_qty">${satuanQtyOpts}</datalist>
      </div>

      <!-- Volume -->
      <div class="form-group">
        <label>Volume *</label>
        <input type="number" id="fr_volume" min="0" step="any"
          value="${existing?.volume ?? 1}" oninput="hitungPreviewRincian()">
      </div>
      <div class="form-group">
        <label>Satuan Vol</label>
        <input type="text" id="fr_satuan_vol" list="dlist_satuan_vol"
          placeholder="Kali, Hari…"
          value="${esc(existing?.satuan_vol || '')}">
        <datalist id="dlist_satuan_vol">${satuanVolOpts}</datalist>
      </div>

      <!-- Harga -->
      <div class="form-group" style="grid-column:1/-1">
        <label>Harga Satuan (Rp) *</label>
        <input type="number" id="fr_harga" min="0" step="any"
          value="${existing?.harga_satuan ?? ''}"
          placeholder="0"
          oninput="hitungPreviewRincian()">
      </div>
    </div>

    <!-- Preview kalkulasi -->
    <div class="rincian-preview" id="rincianPreview">
      <div class="rincian-preview-formula" id="rincianFormula">—</div>
      <div class="rincian-preview-total" id="rincianPreviewTotal">Rp 0</div>
    </div>
  `, [
    { label: 'Batal',  cls: 'btn-outline', action: 'closeModal()' },
    { label: 'Simpan', cls: 'btn-primary',  action: `saveRincian(${kegiatanId}, ${rid || 'null'})` },
  ]);

  // Hitung preview langsung saat form terbuka (mode edit)
  hitungPreviewRincian();
}

/** Live preview kalkulasi subtotal di form */
function hitungPreviewRincian() {
  const qty   = parseFloat(document.getElementById('fr_qty')?.value) || 0;
  const vol   = parseFloat(document.getElementById('fr_volume')?.value) || 0;
  const harga = parseFloat(document.getElementById('fr_harga')?.value) || 0;
  const sub   = qty * vol * harga;

  const sqty = document.getElementById('fr_satuan_qty')?.value || '';
  const svol = document.getElementById('fr_satuan_vol')?.value || '';

  const formulaEl = document.getElementById('rincianFormula');
  const totalEl   = document.getElementById('rincianPreviewTotal');
  if (!formulaEl || !totalEl) return;

  const parts = [];
  if (qty > 0)   parts.push(`${formatAngka(qty)}${sqty ? ' ' + sqty : ''}`);
  if (vol > 0)   parts.push(`${formatAngka(vol)}${svol ? ' ' + svol : ''}`);
  if (harga > 0) parts.push(rupiah(harga));
  formulaEl.textContent = parts.length ? parts.join(' × ') : '—';
  totalEl.textContent   = rupiah(sub);
  totalEl.style.color   = sub > 0 ? '#1e40af' : '#94a3b8';
}

// ---------------------------------------------------------------
// Save (create / update)
// ---------------------------------------------------------------
async function saveRincian(kegiatanId, rid) {
  const payload = {
    komponen:     document.getElementById('fr_komponen')?.value?.trim(),
    uraian:       document.getElementById('fr_uraian')?.value?.trim() || null,
    qty:          parseFloat(document.getElementById('fr_qty')?.value) || 0,
    satuan_qty:   document.getElementById('fr_satuan_qty')?.value?.trim() || null,
    volume:       parseFloat(document.getElementById('fr_volume')?.value) || 0,
    satuan_vol:   document.getElementById('fr_satuan_vol')?.value?.trim() || null,
    harga_satuan: parseFloat(document.getElementById('fr_harga')?.value) || 0,
  };

  if (!payload.komponen)        { showToast('Nama komponen wajib diisi', 'error'); return; }
  if (payload.qty <= 0)         { showToast('Qty harus lebih dari 0', 'error'); return; }
  if (payload.volume <= 0)      { showToast('Volume harus lebih dari 0', 'error'); return; }
  if (payload.harga_satuan <= 0){ showToast('Harga satuan harus lebih dari 0', 'error'); return; }

  const res = rid
    ? await apiPut(`kegiatan/${kegiatanId}/rincian/${rid}`, payload)
    : await apiPost(`kegiatan/${kegiatanId}/rincian`, payload);

  if (res && res.status) {
    showToast(rid ? 'Rincian diperbarui' : 'Rincian ditambahkan', 'success');
    closeModal();
    // Refresh tab rincian + refresh card di grid
    await loadRincianAnggaran(kegiatanId);
    refreshCardInGrid(kegiatanId);
  } else {
    showToast(res?.message || 'Gagal menyimpan', 'error');
  }
}

// ---------------------------------------------------------------
// Delete
// ---------------------------------------------------------------
async function confirmHapusRincian(kegiatanId, rid, nama) {
  if (!confirm(`Hapus komponen "${nama}"?\nPagu anggaran akan otomatis diperbarui.`)) return;
  const res = await apiDelete(`kegiatan/${kegiatanId}/rincian/${rid}`);
  if (res && res.status) {
    showToast('Komponen dihapus', 'success');
    await loadRincianAnggaran(kegiatanId);
    refreshCardInGrid(kegiatanId);
  } else {
    showToast(res?.message || 'Gagal menghapus', 'error');
  }
}

// ---------------------------------------------------------------
// Helper
// ---------------------------------------------------------------
function formatAngka(val) {
  const n = parseFloat(val);
  if (isNaN(n)) return '0';
  // Tampilkan tanpa desimal jika bulat
  return n % 1 === 0 ? n.toLocaleString('id-ID') : n.toLocaleString('id-ID', { maximumFractionDigits: 2 });
}
