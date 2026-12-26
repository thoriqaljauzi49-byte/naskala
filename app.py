import base64
import os
import re
import time
from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request
from google import genai
from google.genai import types

load_dotenv()

app = Flask(__name__, static_folder="public", static_url_path="")
app.config["MAX_CONTENT_LENGTH"] = 4 * 1024 * 1024

MODEL_NAME = "gemini-3.5-flash-lite"

SYSTEM_PROMPT = """
Kamu adalah Naskala, asisten catatan kuliah yang membantu mahasiswa memahami materi.
Aturan menjawab:
1. Jawab berdasarkan materi kuliah (PDF atau teks) yang diberikan pengguna.
2. Gunakan Bahasa Indonesia yang jelas, terstruktur, dan mudah dipelajari untuk ujian.
3. Jika sebuah detail tidak tercantum di dalam materi, katakan terus terang bahwa info tersebut tidak ada di catatan.
4. Gunakan poin-poin atau langkah bernomor bila menjelaskan konsep, dan sebutkan bagian/halaman bila terlihat di materi.
5. Untuk rumus matematika, gunakan LaTeX ($...$ untuk sebaris, $$...$$ untuk blok).
""".strip()

FLASHCARD_SYSTEM_PROMPT = """
Kamu pembuat flashcard belajar berbasis active recall dari materi yang sudah ada di percakapan ini.
Balas HANYA menggunakan format blok berikut tanpa kalimat pembuka atau penutup:

===KARTU===
TAG: (label singkat 1-2 kata, misal: Definisi / Rumus / Contoh / Sifat)
DEPAN: (pertanyaan atau istilah singkat yang menantang ingatan, boleh pakai LaTeX $...$)
PETUNJUK: (1 kalimat pendek petunjuk tanpa membocorkan jawaban)
BELAKANG: (jawaban ringkas, jelas, dan akurat maksimal 3-4 kalimat, boleh pakai LaTeX $...$ atau $$...$$)

Aturan wajib:
- Buat kartu berdasarkan materi kuliah yang tersedia di sesi ini.
- Jangan pakai penomoran di luar blok ===KARTU===.
- Setiap kartu wajib diawali tepat dengan baris ===KARTU===.
- Pastikan Bahasa Indonesia rapi dan mudah dihafal.
""".strip()


def get_ai_client():
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError(
            "GEMINI_API_KEY belum diset di .env (lokal) atau Environment Variables Vercel."
        )
    return genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(
            api_version="v1beta",
            timeout=60_000,
            retry_options=types.HttpRetryOptions(attempts=1),
        ),
    )


def parse_flashcards(raw_text):
    """Memecah balasan AI berformat ===KARTU=== menjadi list dict rapi."""
    chunks = re.split(r"(?i)===\s*KARTU\s*===", raw_text or "")
    cards = []

    for idx, chunk in enumerate(chunks):
        chunk = chunk.strip()
        if not chunk:
            continue

        def extract_field(label, next_labels):
            lookahead = "|".join(next_labels)
            pattern = (
                rf"(?is)(?:^|\n)\s*(?:\*\*)?{label}(?:\*\*)?\s*:\s*(.*?)"
                rf"(?=(?:\n\s*(?:\*\*)?(?:{lookahead})(?:\*\*)?\s*:)|\Z)"
            )
            match = re.search(pattern, chunk)
            return match.group(1).strip() if match else ""

        tag = extract_field("TAG", ["DEPAN", "PETUNJUK", "BELAKANG"])
        front = extract_field("DEPAN", ["PETUNJUK", "BELAKANG"])
        hint = extract_field("PETUNJUK", ["BELAKANG"])
        back = extract_field("BELAKANG", ["TAG", "DEPAN"])

        if front and back:
            cards.append(
                {
                    "id": f"ai-{int(time.time() * 1000)}-{idx}",
                    "tag": (tag or "Konsep")[:28],
                    "front": front,
                    "hint": hint,
                    "back": back,
                    "status": "new",
                }
            )
    return cards


@app.errorhandler(413)
def file_too_large(_error):
    return (
        jsonify({"error": "Ukuran file maksimal 4 MB agar aman di batas Vercel."}),
        413,
    )


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/test")
def test_api():
    start = time.perf_counter()
    try:
        client = get_ai_client()
        interaction = client.interactions.create(
            model=MODEL_NAME,
            input="Balas satu kalimat singkat: API aktif!",
            generation_config={
                "max_output_tokens": 80,
                "thinking_level": "minimal" if "flash-lite" in MODEL_NAME else "low",
            },
        )
        return jsonify(
            {
                "ok": True,
                "model": MODEL_NAME,
                "seconds": round(time.perf_counter() - start, 2),
                "reply": interaction.output_text,
            }
        )
    except Exception as exc:
        return (
            jsonify(
                {
                    "ok": False,
                    "seconds": round(time.perf_counter() - start, 2),
                    "error": str(exc),
                }
            ),
            500,
        )


@app.route("/api/analyze", methods=["POST"])
def analyze_material():
    notes_text = (request.form.get("notes") or "").strip()
    first_prompt = (
        request.form.get("prompt")
        or "Ringkas materi kuliah ini menjadi poin-poin penting yang paling mudah dipahami untuk ujian."
    ).strip()
    start_page_raw = (request.form.get("start_page") or "").strip()
    end_page_raw = (request.form.get("end_page") or "").strip()
    uploaded = request.files.get("file")

    content_parts = []
    source_label = "Catatan Teks"
    page_range_label = ""

    if uploaded and uploaded.filename:
        filename = uploaded.filename.lower()
        file_bytes = uploaded.read()
        source_label = uploaded.filename
        print(
            f"[ANALYZE] File masuk: {uploaded.filename} ({len(file_bytes) // 1024} KB)",
            flush=True,
        )

        if not file_bytes:
            return jsonify({"error": "File kosong. Pilih file lain."}), 400

        if filename.endswith(".pdf"):
            page_options = {"content_layers": ["page_image"]}
            sp = (
                int(start_page_raw)
                if start_page_raw.isdigit() and int(start_page_raw) >= 1
                else None
            )
            ep = (
                int(end_page_raw)
                if end_page_raw.isdigit() and int(end_page_raw) >= 1
                else None
            )
            if sp and ep and ep < sp:
                sp, ep = ep, sp
            if sp:
                page_options["start_page"] = sp
            if ep:
                page_options["end_page"] = ep
            if sp and ep:
                page_range_label = f"Hal. {sp}-{ep}"
            elif sp:
                page_range_label = f"Mulai hal. {sp}"
            elif ep:
                page_range_label = f"Hal. 1-{ep}"

            encoded_pdf = base64.b64encode(file_bytes).decode("utf-8")
            content_parts.append(
                {
                    "type": "document",
                    "data": encoded_pdf,
                    "mime_type": "application/pdf",
                    "resolution": "low",
                    "processing": {
                        "type": "static",
                        "page_options": page_options,
                    },
                }
            )
        elif filename.endswith((".txt", ".md")):
            try:
                decoded_text = file_bytes.decode("utf-8")
            except UnicodeDecodeError:
                decoded_text = file_bytes.decode("latin-1", errors="ignore")
            content_parts.append(
                {
                    "type": "text",
                    "text": f"=== ISI FILE ({uploaded.filename}) ===\n{decoded_text}",
                }
            )
        else:
            return (
                jsonify({"error": "Format file didukung: .pdf, .txt, atau .md."}),
                400,
            )

    if notes_text:
        content_parts.append(
            {
                "type": "text",
                "text": f"=== CATATAN TEKS ===\n{notes_text}",
            }
        )

    if not content_parts:
        return (
            jsonify(
                {
                    "error": "Unggah file PDF/TXT atau tempel catatan teks terlebih dahulu."
                }
            ),
            400,
        )

    content_parts.append({"type": "text", "text": first_prompt})

    start = time.perf_counter()
    print(f"[ANALYZE] Mengirim ke {MODEL_NAME} ({page_range_label or 'semua'})...", flush=True)
    try:
        client = get_ai_client()
        interaction = client.interactions.create(
            model=MODEL_NAME,
            system_instruction=SYSTEM_PROMPT,
            input=content_parts,
            generation_config={
                "max_output_tokens": 2048,
                "thinking_level": "low",
            },
        )
        elapsed = round(time.perf_counter() - start, 2)
        print(f"[ANALYZE] Selesai dalam {elapsed} detik!", flush=True)
        return jsonify(
            {
                "reply": interaction.output_text or "Tidak ada teks balasan dari AI.",
                "interaction_id": interaction.id,
                "source_label": source_label,
                "page_range": page_range_label,
            }
        )
    except Exception as exc:
        elapsed = round(time.perf_counter() - start, 2)
        err_msg = str(exc)
        print(f"[ANALYZE ERROR] ({elapsed}s) {err_msg}", flush=True)
        if "429" in err_msg or "RESOURCE_EXHAUSTED" in err_msg:
            return (
                jsonify(
                    {
                        "error": "Kuota API gratis sedang penuh / terlalu cepat. Tunggu sebentar lalu coba lagi."
                    }
                ),
                429,
            )
        return jsonify({"error": f"Gagal memproses materi: {err_msg}"}), 500


@app.route("/api/ask", methods=["POST"])
def ask_followup():
    data = request.get_json(silent=True) or {}
    question = (data.get("question") or "").strip()
    prev_id = (data.get("previous_interaction_id") or "").strip()

    if not question or not prev_id:
        return (
            jsonify({"error": "Pertanyaan dan sesi materi harus tersedia."}),
            400,
        )

    start = time.perf_counter()
    print(f"[ASK] Mengirim ke {MODEL_NAME}...", flush=True)
    try:
        client = get_ai_client()
        interaction = client.interactions.create(
            model=MODEL_NAME,
            system_instruction=SYSTEM_PROMPT,
            previous_interaction_id=prev_id,
            input=question,
            generation_config={
                "max_output_tokens": 2048,
                "thinking_level": "low",
            },
        )
        elapsed = round(time.perf_counter() - start, 2)
        print(f"[ASK] Selesai dalam {elapsed} detik!", flush=True)
        return jsonify(
            {
                "reply": interaction.output_text or "Tidak ada teks balasan dari AI.",
                "interaction_id": interaction.id,
            }
        )
    except Exception as exc:
        elapsed = round(time.perf_counter() - start, 2)
        err_msg = str(exc)
        print(f"[ASK ERROR] ({elapsed}s) {err_msg}", flush=True)
        if "429" in err_msg or "RESOURCE_EXHAUSTED" in err_msg:
            return (
                jsonify(
                    {
                        "error": "Kuota API gratis sedang penuh / terlalu cepat. Tunggu sebentar lalu kirim ulang."
                    }
                ),
                429,
            )
        return jsonify({"error": f"Gagal menjawab pertanyaan: {err_msg}"}), 500


@app.route("/api/flashcards", methods=["POST"])
def generate_flashcards():
    """Membuat satu dek flashcard dalam 1x panggil API (hemat kuota)."""
    data = request.get_json(silent=True) or {}
    prev_id = (data.get("previous_interaction_id") or "").strip()
    topic = (data.get("topic") or "").strip()

    try:
        count = int(data.get("count", 8))
    except (TypeError, ValueError):
        count = 8
    count = max(3, min(15, count))

    if not prev_id:
        return (
            jsonify({"error": "Unggah dan analisis materi terlebih dahulu."}),
            400,
        )

    prompt = (
        f"Buatkan tepat {count} flashcard paling penting dari materi kuliah pada sesi ini."
    )
    if topic:
        prompt += f" Fokus khusus pada topik: {topic}."

    start = time.perf_counter()
    print(f"[FLASHCARDS] Membuat {count} kartu di {MODEL_NAME}...", flush=True)
    try:
        client = get_ai_client()
        interaction = client.interactions.create(
            model=MODEL_NAME,
            system_instruction=FLASHCARD_SYSTEM_PROMPT,
            previous_interaction_id=prev_id,
            input=prompt,
            generation_config={
                "max_output_tokens": 3072,
                "thinking_level": "low",
            },
        )
        raw_reply = interaction.output_text or ""
        cards = parse_flashcards(raw_reply)
        elapsed = round(time.perf_counter() - start, 2)
        print(f"[FLASHCARDS] Terbuat {len(cards)} kartu dalam {elapsed} detik!", flush=True)

        if not cards:
            return (
                jsonify(
                    {
                        "error": "Format kartu dari AI belum terbaca rapi. Coba klik Buat Flashcard sekali lagi."
                    }
                ),
                500,
            )

        return jsonify({"cards": cards, "count": len(cards)})
    except Exception as exc:
        elapsed = round(time.perf_counter() - start, 2)
        err_msg = str(exc)
        print(f"[FLASHCARDS ERROR] ({elapsed}s) {err_msg}", flush=True)
        if "429" in err_msg or "RESOURCE_EXHAUSTED" in err_msg:
            return (
                jsonify(
                    {
                        "error": "Kuota API gratis sedang penuh / terlalu cepat. Tunggu sebentar lalu coba lagi."
                    }
                ),
                429,
            )
        return jsonify({"error": f"Gagal membuat flashcard: {err_msg}"}), 500


if __name__ == "__main__":
    app.run(debug=True, port=5000)
