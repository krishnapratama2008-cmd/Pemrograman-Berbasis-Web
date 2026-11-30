"use strict";

/* =============================================================
   MODUL 12 — AUTENTIKASI CLIENT-SIDE
   Bagian B — Kegiatan Praktikum : auth.js
   Mata Kuliah: Pemrograman Berbasis Web (PROG31W)

   Semua fungsi autentikasi dikumpulkan di sini. Dimuat oleh login.html
   dan index.html SEBELUM skrip lain (termasuk script.js).

   API latihan: DummyJSON (https://dummyjson.com)
     POST /auth/login  -> { accessToken, firstName, ... }
     GET  /auth/me     -> data profil (butuh header Authorization: Bearer)
   Akun uji: username "emilys", password "emilyspass".

   CATATAN KEAMANAN
     - Proteksi di klien hanya mengatur pengalaman pengguna (UX). Keamanan
       sebenarnya ada di server, yang memeriksa token pada tiap permintaan.
     - Token HANYA dikirim ke API autentikasi (fetchAman). Permintaan ke
       JSONPlaceholder memakai fetch biasa: jangan bocorkan token ke pihak lain.
   ============================================================= */

const API = "https://dummyjson.com";
const KUNCI = "token-blog";


/* ===================== B.2 / B.7 — Penyimpanan token =====================
   "Ingat saya": dicentang -> localStorage   (bertahan setelah browser ditutup)
                 tidak     -> sessionStorage (hilang saat tab ditutup)       */
function simpanToken(token, ingat = false) {
  hapusToken();                               // pastikan tidak ada token ganda
  (ingat ? localStorage : sessionStorage).setItem(KUNCI, token);
}

function ambilToken() {
  return sessionStorage.getItem(KUNCI) ?? localStorage.getItem(KUNCI);
}

function hapusToken() {
  sessionStorage.removeItem(KUNCI);
  localStorage.removeItem(KUNCI);
}

function sudahLogin() {
  return ambilToken() !== null;
}


/* ===================== B.2 — Login =====================
   Isi respons dibaca lebih dulu agar pesan error server bisa dipakai,
   baru res.ok diperiksa.                                                   */
async function login(username, password, ingat = false) {
  const res = await fetch(`${API}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "Login gagal");
  simpanToken(data.accessToken, ingat);
  return data;
}


/* ===================== B.3 — Proteksi halaman =====================
   Panggil sedini mungkin di halaman terproteksi. location.replace() agar
   halaman terkunci tidak tersimpan di riwayat tombol Back. Halaman
   disembunyikan agar isinya tidak sempat berkedip sebelum dialihkan.       */
function wajibLogin(tujuan = "login.html") {
  if (!sudahLogin()) {
    document.documentElement.style.visibility = "hidden";
    location.replace(tujuan);
    return false;
  }
  return true;
}


/* ===================== B.4 — fetchAman() =====================
   Otomatis menyertakan header Authorization dan memeriksa sesi berakhir.
   Status diperiksa MANUAL karena fetch() tidak menolak Promise untuk 4xx/5xx.
   Token rusak dapat menghasilkan 401 atau 403; keduanya dianggap sesi habis. */
async function fetchAman(url, opsi = {}) {
  const token = ambilToken();
  if (!token) {
    location.replace("login.html");
    throw new Error("Belum login");
  }
  const res = await fetch(url, {
    ...opsi,
    headers: { ...opsi.headers, Authorization: `Bearer ${token}` },
  });
  if (res.status === 401 || res.status === 403) {
    hapusToken();
    location.replace("login.html?sesi=habis");
    throw new Error("Sesi berakhir");
  }
  return res;
}


/* ===================== B.5 — Logout ===================== */
function logout() {
  hapusToken();
  location.href = "login.html";
}


/* ===================== B.6 — Membaca isi token (JWT) =====================
   JWT = header.payload.signature. Payload hanya di-encode (Base64URL),
   BUKAN dienkripsi: siapa pun dapat membacanya, jadi jangan simpan data
   rahasia di sana. Gunakan HANYA untuk menampilkan informasi (mis. waktu
   kedaluwarsa), bukan untuk memutuskan keamanan. Coba di Console: bacaToken() */
function bacaToken(token = ambilToken()) {
  if (!token) return null;
  try {
    const base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));   // aman untuk karakter non-ASCII
  } catch {
    return null;                                          // token rusak / bukan JWT
  }
}


/* ===================== B.7 (opsional) — Masa berlaku token =====================
   sisaDetikToken()   : sisa detik sampai klaim exp (null bila tidak ada exp)
   pantauKedaluwarsa(): memanggil onTick(sisaDetik) tiap detik; saat habis, token
                        dihapus dan pengguna diarahkan ke login. Mengembalikan
                        fungsi untuk menghentikan pemantauan.                  */
function sisaDetikToken() {
  const payload = bacaToken();
  if (!payload || typeof payload.exp !== "number") return null;
  return Math.max(0, Math.floor(payload.exp - Date.now() / 1000));
}

function pantauKedaluwarsa(onTick) {
  const timer = setInterval(() => {
    const sisa = sisaDetikToken();
    if (sisa === null) return clearInterval(timer);
    if (onTick) onTick(sisa);
    if (sisa <= 0) {
      clearInterval(timer);
      hapusToken();
      location.replace("login.html?sesi=habis");
    }
  }, 1000);
  return () => clearInterval(timer);
}