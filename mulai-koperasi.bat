@echo off
title Koperasi Merah Putih - Launcher
cd /d "%~dp0"

echo ==================================================
echo   KOPERASI MERAH PUTIH - Cek NIK & Scan KTP
echo ==================================================
echo.

if exist "ocr-server\.venv\Scripts\python.exe" (
    echo [1/3] Menyalakan Server AI OCR Lokal (RapidOCR) di port 8765...
    start "AI OCR Lokal - Koperasi Merah Putih" cmd /k "cd /d "%~dp0ocr-server" && .venv\Scripts\python.exe server.py"
) else (
    echo [!] Lingkungan Python OCR belum terpasang. Lewati server OCR lokal.
)

echo [2/3] Menyalakan Aplikasi Web di port 5175...
start "Web App - Koperasi Merah Putih" cmd /k "cd /d "%~dp0" && npm run dev -- --port 5175 --host"

echo [3/3] Menunggu server siap lalu membuka browser...
timeout /t 4 /nobreak >nul
start "" "http://localhost:5175"

echo.
echo Aplikasi sudah dijalankan!
echo Biarkan dua jendela hitam (AI OCR & Web App) tetap terbuka selama menggunakan aplikasi.
echo Tutup kedua jendela tersebut jika sudah selesai.
pause
