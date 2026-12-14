#!/usr/bin/env python3
"""
Script verifikasi otomatis EduVape AR:
- Memeriksa validitas data/materi.json & semua referensi file model/target
- Memeriksa integritas biner glTF 2.0 (.glb)
- Memeriksa seluruh tautan berkas lokal (href/src) pada halaman HTML
"""

import json
import os
import re
import struct

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)


def main():
    with open("data/materi.json", "r", encoding="utf-8") as f:
        cfg = json.load(f)

    materi = cfg.get("materi", [])
    assert len(materi) >= 1, "Daftar materi kosong!"

    model_files = []
    for idx, m in enumerate(materi, 1):
        for field in ("id", "judul", "ringkasan", "model", "sumber", "kuis"):
            assert m.get(field), f"Materi #{idx} kekurangan field '{field}'"
        assert len(m["sumber"]) > 0, f"Materi #{idx} belum memiliki sumber referensi"
        kuis = m["kuis"]
        assert kuis.get("pertanyaan") and len(kuis.get("pilihan", [])) >= 2, f"Kuis materi #{idx} tidak lengkap"
        assert 0 <= kuis.get("jawabanBenar", -1) < len(kuis["pilihan"]), f"Index jawabanBenar materi #{idx} tidak valid"
        mod = m["model"]
        if mod.get("modePerbandingan"):
            model_files.append(mod["sehat"]["file"])
            model_files.append(mod["terdampak"]["file"])
        else:
            model_files.append(mod["utama"]["file"])

    print(f"[OK] data/materi.json valid ({len(materi)} materi, {len(model_files)} referensi model 3D)")

    for mf in model_files:
        assert os.path.exists(mf), f"File model tidak ditemukan: {mf}"
        data = open(mf, "rb").read()
        magic, version, length = struct.unpack("<3I", data[:12])
        assert magic == 0x46546C67, f"Header GLB tidak valid: {mf}"
        assert version == 2, f"Versi GLB bukan 2.0: {mf}"
        assert length == len(data), f"Panjang file GLB tidak cocok: {mf}"
        jlen, jtype = struct.unpack("<2I", data[12:20])
        assert jtype == 0x4E4F534A, f"JSON chunk tidak valid: {mf}"
        gltf = json.loads(data[20:20 + jlen].decode("utf-8"))
        blen, btype = struct.unpack("<2I", data[20 + jlen:28 + jlen])
        assert btype == 0x004E4942, f"BIN chunk tidak valid: {mf}"
        assert blen == gltf["buffers"][0]["byteLength"], f"Ukuran buffer tidak cocok: {mf}"
        n_mats = len(gltf["materials"])
        n_prims = len(gltf["meshes"][0]["primitives"])
        print(f"[OK] GLB valid: {mf} ({len(data) / 1024:.1f} KB, {n_mats} material, {n_prims} primitive)")

    # Cek semua referensi lokal ./ di halaman HTML
    html_pages = ["index.html", "ar.html", "viewer.html", "bantuan.html", "kartu-target.html"]
    ref_pattern = re.compile(r'(?:href|src)="(\./[^"#?]+)"')
    checked_refs = 0
    for page in html_pages:
        assert os.path.exists(page), f"Halaman tidak ditemukan: {page}"
        content = open(page, "r", encoding="utf-8").read()
        for rel in ref_pattern.findall(content):
            norm = os.path.normpath(rel)
            assert os.path.exists(norm), f"Tautan rusak di {page}: {rel}"
            checked_refs += 1
    print(f"[OK] Seluruh {len(html_pages)} halaman HTML & {checked_refs} referensi aset lokal valid")

    # Cek target AR preview
    for tf in ("assets/targets/target-ar.png", "assets/targets/target-ar.svg"):
        assert os.path.exists(tf) and os.path.getsize(tf) > 0, f"Target AR tidak ditemukan: {tf}"
    print("[OK] Gambar target AR (PNG & SVG) tersedia")


if __name__ == "__main__":
    main()
