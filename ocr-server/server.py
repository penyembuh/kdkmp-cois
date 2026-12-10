import base64
import io
import math
import re
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageOps
from pydantic import BaseModel
from rapidocr_onnxruntime import RapidOCR

app = FastAPI(title="Koperasi Merah Putih - Local AI KTP OCR")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ocr_engine = RapidOCR()


class ScanRequest(BaseModel):
    imageBase64: str


def fix_digits(s: str) -> str:
    return (
        s.replace("O", "0")
        .replace("o", "0")
        .replace("D", "0")
        .replace("Q", "0")
        .replace("I", "1")
        .replace("l", "1")
        .replace("|", "1")
        .replace("Z", "2")
        .replace("z", "2")
        .replace("S", "5")
        .replace("s", "5")
        .replace("b", "6")
        .replace("G", "6")
        .replace("B", "8")
    )


def clean_text(s: str) -> str:
    s = re.sub(r"^[:;.\-=\s]+", "", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def box_geometry(box: List[List[float]]) -> Dict[str, float]:
    xs = [p[0] for p in box]
    ys = [p[1] for p in box]
    cx = sum(xs) / 4.0
    cy = sum(ys) / 4.0
    h = max(ys) - min(ys)
    w = max(xs) - min(xs)
    dx = box[1][0] - box[0][0]
    dy = box[1][1] - box[0][1]
    angle = math.degrees(math.atan2(dy, dx)) if (dx != 0 or dy != 0) else 0.0
    return {
        "x1": min(xs),
        "y1": min(ys),
        "x2": max(xs),
        "y2": max(ys),
        "cx": cx,
        "cy": cy,
        "w": w,
        "h": h,
        "angle": angle,
    }


def extract_ktp_fields(items: List[Dict[str, Any]]) -> Dict[str, Optional[str]]:
    """
    Geometry-aware Indonesian e-KTP parser using RapidOCR bounding boxes.
    Supports fuzzy label matching + positional fallbacks for Alamat, RT/RW, Kel/Desa, Kecamatan.
    """
    if not items:
        return {"nik": None, "nama": None, "alamat": None, "rtRw": None}

    heights = sorted(it["geo"]["h"] for it in items)
    med_h = heights[len(heights) // 2] if heights else 20.0

    def value_right_of(label_item: Dict[str, Any], max_y_mult: float = 0.65) -> Optional[str]:
        lg = label_item["geo"]
        row_tol = max(lg["h"] * max_y_mult, med_h * 0.6)
        candidates = []
        for it in items:
            if it is label_item:
                continue
            g = it["geo"]
            if g["x1"] > lg["x1"] + lg["w"] * 0.4 and abs(g["cy"] - lg["cy"]) <= row_tol:
                candidates.append(it)
        if not candidates:
            return None
        candidates.sort(key=lambda x: abs(x["geo"]["cy"] - lg["cy"]))
        best_cy = candidates[0]["geo"]["cy"]
        same_line = [c for c in candidates if abs(c["geo"]["cy"] - best_cy) <= med_h * 0.42]
        same_line.sort(key=lambda x: x["geo"]["x1"])
        joined = " ".join(clean_text(c["text"]) for c in same_line)
        joined = re.sub(r"gol\.?\s*darah.*$", "", joined, flags=re.I).strip()
        return clean_text(joined) or None

    # 1. Find NIK (16 digits)
    nik: Optional[str] = None
    nik_item: Optional[Dict[str, Any]] = None

    for it in items:
        digits = re.sub(r"\D", "", fix_digits(it["text"]))
        if len(digits) == 16:
            nik = digits
            nik_item = it
            break
    if not nik:
        for it in items:
            digits = re.sub(r"\D", "", fix_digits(it["text"]))
            if len(digits) >= 16:
                nik = digits[:16]
                nik_item = it
                break
    if not nik:
        for it in items:
            if re.search(r"\bnik\b", it["text"], re.I):
                val = value_right_of(it, max_y_mult=1.1)
                if val:
                    digits = re.sub(r"\D", "", fix_digits(val))
                    if len(digits) >= 16:
                        nik = digits[:16]
                        nik_item = it
                        break

    def find_label(pattern: str) -> Optional[Dict[str, Any]]:
        for it in items:
            if re.search(pattern, it["text"], re.I):
                return it
        return None

    # 2. Extract NAMA
    nama: Optional[str] = None
    nama_label = find_label(r"^nama\b|\bnama\s*[:;.]?$")
    if nama_label:
        after = re.sub(r"^.*?\bnama\b\s*[:;.\-]?\s*", "", nama_label["text"], flags=re.I)
        after = clean_text(after)
        if len(after) >= 3:
            nama = after
        else:
            nama = value_right_of(nama_label)

    if not nama and nik_item is not None:
        ng = nik_item["geo"]
        below = [
            it
            for it in items
            if it is not nik_item
            and ng["cy"] < it["geo"]["cy"] < ng["cy"] + med_h * 3.2
            and it["geo"]["x1"] >= ng["x1"] - med_h * 3
            and not re.search(
                r"(nama|tempat|lahir|nik|laki|perempuan|provinsi|kabupaten)",
                it["text"],
                re.I,
            )
            and len(re.sub(r"[^A-Za-z]", "", it["text"])) >= 4
        ]
        if below:
            below.sort(key=lambda x: x["geo"]["cy"])
            nama = clean_text(below[0]["text"])

    # 3. Extract ALAMAT (fuzzy label: Alamat / Alamal / Alamaf)
    alamat_main: Optional[str] = None
    alamat_label = find_label(r"alama[tl1if]")
    if alamat_label:
        after = re.sub(r"^.*?alama[tl1if]\s*[:;.\-]?\s*", "", alamat_label["text"], flags=re.I)
        after = clean_text(after)
        if len(after) >= 3:
            alamat_main = after
        else:
            alamat_main = value_right_of(alamat_label)

    # 4. Extract RT/RW
    rt_rw: Optional[str] = None
    rt_label = find_label(r"rt\s*[/\\]?\s*rw")
    for it in items:
        m = re.search(r"(\d{2,3})\s*[/\\]\s*(\d{2,3})", fix_digits(it["text"]))
        if m:
            rt_rw = f"{m.group(1).zfill(3)}/{m.group(2).zfill(3)}"
            break
    if not rt_rw and rt_label:
        val = value_right_of(rt_label)
        if val:
            digits = re.sub(r"\D", "", fix_digits(val))
            if len(digits) == 6:
                rt_rw = f"{digits[:3]}/{digits[3:]}"

    # 5. Extract Kel/Desa (fuzzy: Kel/Desa, Kei/Desa, KelDesa)
    kel_desa: Optional[str] = None
    kel_label = find_label(r"ke[il1]\s*[/\\]?\s*desa")
    if kel_label:
        after = re.sub(r"^.*?ke[il1]\s*[/\\]?\s*desa\s*[:;.\-]?\s*", "", kel_label["text"], flags=re.I)
        after = clean_text(after)
        if len(after) >= 3:
            kel_desa = after
        else:
            kel_desa = value_right_of(kel_label)

    # 6. Extract Kecamatan (fuzzy: Kecam...)
    kecamatan: Optional[str] = None
    kec_label = find_label(r"kecam")
    if kec_label:
        after = re.sub(r"^.*?kecam[a-z]*\s*[:;.\-]?\s*", "", kec_label["text"], flags=re.I)
        after = clean_text(after)
        if len(after) >= 3:
            kecamatan = after
        else:
            kecamatan = value_right_of(kec_label)

    # Filter out accidental RT/RW digits inside alamat/kel_desa/kecamatan
    def clean_addr_part(p: Optional[str]) -> Optional[str]:
        if not p:
            return None
        p = re.sub(r"\b\d{2,3}\s*[/\\]\s*\d{2,3}\b", "", p).strip(" ,.-")
        return p if len(p) >= 2 else None

    parts: List[str] = []
    for raw_p in [alamat_main, kel_desa, kecamatan]:
        p = clean_addr_part(raw_p)
        if p and p.upper() not in [x.upper() for x in parts]:
            parts.append(p)

    full_alamat = ", ".join(parts) if parts else None

    return {
        "nik": nik,
        "nikConfidence": float(nik_item["score"]) if nik_item is not None else None,
        "nikBox": nik_item["box"] if nik_item is not None else None,
        "nama": nama,
        "alamat": full_alamat,
        "rtRw": rt_rw,
    }


def run_rapidocr_on_image(img: Image.Image) -> Tuple[List[Dict[str, Any]], Dict[str, Optional[str]]]:
    arr = np.array(img.convert("RGB"))
    result, _ = ocr_engine(arr)
    items: List[Dict[str, Any]] = []
    if result:
        for box, text, score in result:
            items.append(
                {
                    "box": box,
                    "text": str(text),
                    "score": float(score),
                    "geo": box_geometry(box),
                }
            )
    fields = extract_ktp_fields(items)
    return items, fields


@app.get("/health")
def health():
    return {"status": "ok", "engine": "rapidocr-ppocrv4"}


@app.post("/scan-ktp")
def scan_ktp(req: ScanRequest):
    try:
        raw_b64 = req.imageBase64
        if "," in raw_b64:
            raw_b64 = raw_b64.split(",", 1)[1]
        img_bytes = base64.b64decode(raw_b64)
        img = Image.open(io.BytesIO(img_bytes))
        img = ImageOps.exif_transpose(img)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Gambar tidak valid: {exc}")

    if img.width < 1400:
        scale = 1400 / max(1, img.width)
        img = img.resize(
            (int(img.width * scale), int(img.height * scale)),
            Image.Resampling.LANCZOS,
        )

    active_img = img
    items, fields = run_rapidocr_on_image(img)

    # Auto-deskew tilted KTP so label and value align on the exact same row
    angles = [
        it["geo"]["angle"]
        for it in items
        if abs(it["geo"]["angle"]) < 25 and len(it["text"]) >= 6
    ]
    if angles:
        angles.sort()
        median_angle = angles[len(angles) // 2]
        if abs(median_angle) >= 1.5:
            rotated = img.rotate(median_angle, expand=True, fillcolor=(240, 240, 240))
            rot_items, rot_fields = run_rapidocr_on_image(rotated)
            use_rot_nik = bool(rot_fields["nik"])
            merged = {
                "nik": rot_fields["nik"] or fields["nik"],
                "nikConfidence": rot_fields["nikConfidence"] if use_rot_nik else fields["nikConfidence"],
                "nikBox": rot_fields["nikBox"] if use_rot_nik else fields["nikBox"],
                "nama": rot_fields["nama"] or fields["nama"],
                "alamat": rot_fields["alamat"] or fields["alamat"],
                "rtRw": rot_fields["rtRw"] or fields["rtRw"],
            }
            if use_rot_nik:
                active_img = rotated
            items, fields = rot_items, merged

    # Generate zoomed NIK strip crop for instant visual verification by cashier
    nik_crop_url: Optional[str] = None
    if fields.get("nikBox"):
        try:
            box = fields["nikBox"]
            xs = [p[0] for p in box]
            ys = [p[1] for p in box]
            pad_x = max(16, int((max(xs) - min(xs)) * 0.08))
            pad_y = max(12, int((max(ys) - min(ys)) * 0.45))
            x1 = max(0, int(min(xs)) - pad_x)
            y1 = max(0, int(min(ys)) - pad_y)
            x2 = min(active_img.width, int(max(xs)) + pad_x)
            y2 = min(active_img.height, int(max(ys)) + pad_y)
            if x2 > x1 + 10 and y2 > y1 + 10:
                crop_img = active_img.crop((x1, y1, x2, y2))
                buf = io.BytesIO()
                crop_img.save(buf, format="JPEG", quality=92)
                nik_crop_url = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")
        except Exception:
            nik_crop_url = None

    raw_text = "\n".join(f"{it['text']} ({it['score']:.2f})" for it in items)

    return {
        "nik": fields["nik"],
        "nikConfidence": fields.get("nikConfidence"),
        "nikCropUrl": nik_crop_url,
        "nama": fields["nama"],
        "alamat": fields["alamat"],
        "rtRw": fields["rtRw"],
        "rawText": raw_text,
        "engine": "rapidocr",
    }


@app.post("/scan-kk")
def scan_kk(req: ScanRequest):
    try:
        raw_b64 = req.imageBase64
        if "," in raw_b64:
            raw_b64 = raw_b64.split(",", 1)[1]
        img_bytes = base64.b64decode(raw_b64)
        img = Image.open(io.BytesIO(img_bytes))
        img = ImageOps.exif_transpose(img)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Gambar KK tidak valid: {exc}")

    if img.width < 1600:
        scale = 1600 / max(1, img.width)
        img = img.resize(
            (int(img.width * scale), int(img.height * scale)),
            Image.Resampling.LANCZOS,
        )

    items, base_fields = run_rapidocr_on_image(img)

    heights = sorted(it["geo"]["h"] for it in items)
    med_h = heights[len(heights) // 2] if heights else 20.0

    # Find all 16-digit sequences sorted top-to-bottom
    digit_boxes = []
    for it in items:
        digits = re.sub(r"\D", "", fix_digits(it["text"]))
        if len(digits) == 16:
            digit_boxes.append((it, digits))
    digit_boxes.sort(key=lambda pair: pair[0]["geo"]["cy"])

    no_kk: Optional[str] = None
    members: List[Dict[str, str]] = []
    seen = set()

    for idx, (it, digits) in enumerate(digit_boxes):
        # The topmost 16-digit number in KK header is No. KK
        if idx == 0 and it["geo"]["cy"] < img.height * 0.35:
            no_kk = digits
            continue
        if digits in seen or digits == no_kk:
            continue
        seen.add(digits)
        # Look for member name on the same row to the left of the NIK column
        g = it["geo"]
        left_boxes = [
            other
            for other in items
            if other is not it
            and other["geo"]["x2"] < g["x1"] + med_h
            and abs(other["geo"]["cy"] - g["cy"]) <= max(g["h"] * 0.8, med_h * 0.8)
            and len(re.sub(r"[^A-Za-z]", "", other["text"])) >= 3
        ]
        left_boxes.sort(key=lambda x: x["geo"]["x1"])
        member_name = " ".join(clean_text(b["text"]) for b in left_boxes).strip()
        member_name = re.sub(r"^\d+[\s.)\-]*", "", member_name).strip()
        members.append(
            {
                "nama": member_name or f"Anggota {len(members) + 1}",
                "nik": digits,
            }
        )

    raw_text = "\n".join(f"{it['text']} ({it['score']:.2f})" for it in items)
    return {
        "noKk": no_kk,
        "kepalaKeluarga": members[0]["nama"] if members else base_fields.get("nama"),
        "alamat": base_fields.get("alamat"),
        "rtRw": base_fields.get("rtRw"),
        "members": members,
        "rawText": raw_text,
        "engine": "rapidocr",
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8765)
