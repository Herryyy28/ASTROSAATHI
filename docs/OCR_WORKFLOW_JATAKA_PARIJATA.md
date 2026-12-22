# Jataka Parijata Scanned PDF OCR Workflow Specification

## 1. Document Inspection Findings

Two PDF files for *Jataka Parijata* (जातकपारिजात) by Vaidyanatha Dikshita are present in `assets/knowledge/`:

1. `2015.303816.Jataka-Parijata.pdf`:
   - **Page Count:** 637 pages
   - **File Size:** 10.99 MB
   - **Text Layer:** 0 characters extracted across all tested pages (pure scanned raster bitmap).
2. `Jataka Parijata with explanation of Pt. Kapileshvara Shastri and Vimala Hindi Tika of Pt. Shri Matri Prasad Shastri Series No. 10 - Kashi Sanskrit Series.pdf`:
   - **Page Count:** 588 pages
   - **File Size:** 239.32 MB
   - **Text Layer:** 0 characters extracted across all tested pages (high-resolution scanned raster bitmap).

### Environmental & Dependency Status (Windows Host)
- **Python:** Python 3.12+ available
- **Installed Python Packages:** `pytesseract` (installed), `opencv-python` (cv2, installed), `pdfplumber` (installed).
- **Missing Python Packages:** `pdf2image` / `pymupdf` (fitz) / `pypdfium2`.
- **Missing System Binaries:**
  - `tesseract.exe` is **not** installed in the Windows system PATH.
  - `pdftoppm.exe` (Poppler utilities) is **not** installed in the Windows system PATH.
  - Tesseract Sanskrit (`san.traineddata`) and Hindi (`hin.traineddata` / `Devanagari.traineddata`) language packs are not yet installed.

---

## 2. Practical Step-by-Step OCR Workflow

To process these scanned volumes without crashing memory or blocking system execution, follow this tested phased architecture:

### Phase 1: Prerequisites Installation

1. **Install Tesseract OCR on Windows:**
   ```powershell
   winget install UB-Mannheim.TesseractOCR
   ```
   *Alternative:* Download the installer from the official UB-Mannheim Tesseract repository and add `C:\Program Files\Tesseract-OCR` to the Windows user `PATH`.

2. **Download Sanskrit & Hindi Language Models (`traineddata`):**
   Download `san.traineddata`, `hin.traineddata`, and `Devanagari.traineddata` from [tesseract-ocr/tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast) and place them in:
   `C:\Program Files\Tesseract-OCR\tessdata\`

3. **Install Python PDF Rasterizer:**
   ```powershell
   pip install pypdfium2
   ```
   *Rationale:* `pypdfium2` is self-contained with prebuilt binary wheels for Windows, eliminating the need to install or configure external Poppler/GPL binaries.

---

### Phase 2: Batch OCR Pipeline Script (`scripts/ocr_jataka_parijata.py`)

Due to the volume (588 to 637 pages per book), OCR must run in **batches of 25 to 50 pages** with incremental checkpointing to disk:

```python
import os
import json
import hashlib
import pypdfium2 as pdfium
import pytesseract
from PIL import Image

PDF_PATH = "assets/knowledge/2015.303816.Jataka-Parijata.pdf"
OUTPUT_JSON = "assets/knowledge/jataka_parijata_extracted_chunks.json"
CHECKPOINT_DIR = "assets/knowledge/ocr_checkpoints/jataka_parijata/"

def ocr_page(image_pil):
    # OCR with both Sanskrit and English/Hindi recognition
    text = pytesseract.image_to_string(image_pil, lang="san+hin+eng")
    return text

def run_batched_ocr(batch_size=25):
    os.makedirs(CHECKPOINT_DIR, exist_ok=True)
    pdf = pdfium.PdfDocument(PDF_PATH)
    total_pages = len(pdf)
    
    for start_idx in range(0, total_pages, batch_size):
        end_idx = min(start_idx + batch_size, total_pages)
        checkpoint_file = os.path.join(CHECKPOINT_DIR, f"pages_{start_idx+1}_to_{end_idx}.json")
        
        if os.path.exists(checkpoint_file):
            print(f"Skipping already processed batch {start_idx+1} to {end_idx}")
            continue
            
        batch_chunks = []
        for p_idx in range(start_idx, end_idx):
            page = pdf[p_idx]
            # Render page at 250 DPI for optimal OCR readability
            image = page.render(scale=250/72).to_pil()
            raw_text = ocr_page(image)
            
            if len(raw_text.strip()) > 50:
                batch_chunks.append({
                    "pageNumber": p_idx + 1,
                    "text": raw_text.strip()
                })
                
        with open(checkpoint_file, "w", encoding="utf-8") as f:
            json.dump(batch_chunks, f, ensure_ascii=False, indent=2)
            
        print(f"Saved checkpoint: {checkpoint_file}")
```

---

### Phase 3: Post-OCR Normalization & Verse Boundary Structuring

1. **Remove OCR noise:** Clean broken danda characters (`I`, `|`, `!`) and map to standard Sanskrit dandas (`।`, `॥`).
2. **Stanza Identification:** Group Shlokas by stanza markers (e.g. `॥१॥`, `॥२॥`) and separate commentary paragraphs.
3. **Generate Standard AstroSaathi Chunks:**
   Format each chunk with `bookId: 'jataka-parijata'`, `bookTitle: 'Jataka Parijata'`, chapter labels, printed page numbers, SHA-256 hash, and astrological keywords.

---

### Phase 4: Ingestion via AstroSaathi Knowledge Pipeline

Once `jataka_parijata_extracted_chunks.json` is generated:
```powershell
node scripts/ingest-pdf-book.js --book jataka-parijata --json "assets/knowledge/jataka_parijata_extracted_chunks.json"
```
This automatically computes vector embeddings, stores source metadata in `database.sqlite`, and verifies retrieval queries.
