import pdfplumber
import re
import json
import hashlib
import os
import sys

sys.stdout.reconfigure(encoding='utf-8')

KNOWLEDGE_DIR = r"c:\Users\praja.HERRY\AndroidStudioProjects\ASTROSAATHI\assets\knowledge"

GUJARATI_ASTRO_KEYWORDS = [
    "સૂર્ય", "ચંદ્ર", "મંગળ", "મંગલ", "બુધ", "ગુરુ", "શુક્ર", "શનિ", "રાહુ", "કેતુ",
    "લગ્ન", "રાશિ", "ભાવ", "નક્ષત્ર", "દશા", "મહાદશા", "અંતર્દશા", "યોગ", "રાજયોગ",
    "ધનયોગ", "લક્ષ્મીયોગ", "અષ્ટકવર્ગ", "ગોચર", "ઉચ્ચ", "નીચ", "દ્રષ્ટિ", "કેન્દ્ર",
    "ત્રિકોણ", "આરોગ્ય", "આયુષ્ય", "વિવાહ", "લગ્ન", "સંતાન", "કારકિર્દી", "આજીવિકા",
    "surya", "chandra", "mangal", "budha", "guru", "shukra", "shani", "rahu", "ketu",
    "lagna", "rashi", "bhava", "dasha", "yoga", "raja yoga", "ashtakavarga"
]

def extract_gujarati_keywords(text):
    found = set()
    for kw in GUJARATI_ASTRO_KEYWORDS:
        if kw in text:
            found.add(kw)
    return sorted(list(found))

INDIC_LIGATURE_MAP = [
    ("(cid:702)(cid:838)", "ભૃ"),
    ("(cid:702)", "ભૃ"),
    ("(cid:838)", "ગુ"),
    ("(cid:694)(cid:835)", "ને"),
    ("(cid:694)", "ન"),
    ("(cid:835)", "ે"),
    ("(cid:847)", "સ્થિ"),
    ("(cid:840)", "તિ"),
    ("(cid:841)", "દ્ધિ"),
    ("(cid:877)", "ર્ષ"),
    ("(cid:863)", "ર્મ"),
    ("(cid:862)(cid:861)", "ર્વ"),
    ("(cid:716)", "સ્વ"),
    ("(cid:715)", "ષ્ણ"),
    ("(cid:708)", "લ્પ"),
    ("(cid:712)", "શ્ય"),
    ("(cid:714)", "ષ્યા"),
    ("(cid:717)", "સ્ત્ર"),
    ("(cid:719)", "ક્ષ્ણ"),
    ("(cid:678)", "ંચ"),
    ("(cid:683)", "ં"),
    ("(cid:684)", "દ્વિ"),
    ("(cid:689)", "દ્ય"),
    ("(cid:691)", "ન્વ"),
    ("(cid:692)", "ર્થ"),
    ("(cid:701)", "બ્ધ"),
    ("(cid:703)", "ંપ"),
    ("(cid:704)", "ય્યા"),
    ("(cid:711)", "ત્ર"),
    ("(cid:761)", "ત્વ"),
    ("(cid:786)", "ગ્લ"),
    ("(cid:787)", "ર્ણ"),
    ("(cid:791)", "ર્દ"),
    ("(cid:792)", "ર્પ"),
    ("(cid:795)", "ર્ભ"),
    ("(cid:803)", "ઢ્ય"),
    ("(cid:842)", "સિ"),
    ("(cid:844)", "ણિ"),
    ("(cid:845)", "ર્થ"),
    ("(cid:846)", "ચ્છિ"),
    ("(cid:848)", "ર્કિ"),
    ("(cid:849)", "ર્ઘિ"),
    ("(cid:850)", "વા"),
    ("(cid:851)", "ટિ"),
    ("(cid:852)", "ષે"),
    ("(cid:853)", "ં"),
    ("(cid:858)", "ર્તિ"),
    ("(cid:859)", "ર્મા"),
]

def clean_indic_text(raw):
    if not raw:
        return ""
    text = raw.replace("\r\n", "\n")
    for pattern, repl in INDIC_LIGATURE_MAP:
        text = text.replace(pattern, repl)
    # Remove any stray unmapped cid artifact codes
    text = re.sub(r'\(cid:\d+\)', '', text)
    # Remove excessive blank lines
    text = re.sub(r'\n{3,}', '\n\n', text)
    return text.strip()

def process_phaladeepika():
    pdf_path = os.path.join(KNOWLEDGE_DIR, "phaladIpika-gu.pdf")
    output_json = os.path.join(KNOWLEDGE_DIR, "phaladeepika_gu_extracted_chunks.json")
    print(f"Processing Phaladeepika Gujarati: {pdf_path}")
    
    with pdfplumber.open(pdf_path) as pdf:
        total_pages = len(pdf.pages)
        chunks = []
        
        for idx, page in enumerate(pdf.pages):
            page_num = idx + 1
            raw_text = page.extract_text() or ""
            cleaned = clean_indic_text(raw_text)
            if len(cleaned) < 40:
                continue
                
            # Detect section themes
            section = "સામાન્ય અધ્યાય (General Chapter)"
            if "કમાજીર્ વ" in cleaned or "કર્મજીવ" in cleaned or "આજીવિકા" in cleaned:
                section = "કર્મજીવ પ્રકરણ (Livelihood & Profession)"
            elif "રાજયાેગ" in cleaned or "રાજયોગ" in cleaned:
                section = "રાજયોગ પ્રકરણ (Royal Combinations & Leadership)"
            elif "અષ્ટવગર્" in cleaned or "અષ્ટકવર્ગ" in cleaned:
                section = "અષ્ટકવર્ગ પ્રકરણ (Ashtakavarga)"
            elif "િનયાર્ણ" in cleaned or "નિર્યાણ" in cleaned or "આયુ" in cleaned:
                section = "આયુર્દાય તથા નિર્યાણ (Longevity & Vitality)"
            elif "લક્ષ્મી" in cleaned or "ભાગ્ય" in cleaned:
                section = "ભાગ્ય તથા ધન યોગ (Fortune & Prosperity)"
            elif page_num <= 10:
                section = "સંજ્ઞા તથા ગ્રહ-રાશિ સ્વરૂપ (Zodiacal & Planetary Fundamentals)"
            elif page_num <= 25:
                section = "ભાવ ફળ તથા વિશેષ યોગ (House Significations & Yogas)"
            elif page_num <= 50:
                section = "ગ્રહ દ્રષ્ટિ તથા પરિણામ (Planetary Aspects & Results)"
            elif page_num <= 75:
                section = "ગોચર તથા દશા ફળ (Transits & Dasha Periods)"
            else:
                section = "વિશેષ પ્રકીર્ણ અધ્યાય (Advanced Classical Techniques)"
                
            composite = f"Phaladeepika (Mantreswara - Gujarati) - {section} [Page {page_num}]:\n{cleaned}"
            chunk_hash = hashlib.sha256(f"phaladeepika-gu_p{page_num}_{cleaned[:100]}".encode('utf-8')).hexdigest()
            
            chunks.append({
                "bookId": "phaladeepika",
                "bookTitle": "Phaladeepika",
                "author": "Mantreswara",
                "edition": "Classical Gujarati Edition (Sanskrit text with Gujarati commentary)",
                "language": "Gujarati / Sanskrit",
                "rightsStatus": "Public Domain (Ancient/Historical Translation)",
                "chapter": section,
                "section": f"Page {page_num}",
                "pageNumber": page_num,
                "pdfPageNumber": page_num,
                "translation": cleaned[:600],
                "content": composite,
                "keywords": extract_gujarati_keywords(cleaned),
                "hash": chunk_hash,
            })
            
        payload = {
            "metadata": {
                "bookId": "phaladeepika",
                "title": "Phaladeepika",
                "author": "Mantreswara",
                "edition": "Classical Gujarati Script Edition",
                "language": "Gujarati & Sanskrit",
                "rightsStatus": "Public Domain (Ancient/Historical Translation)",
                "totalPdfPages": total_pages,
                "processedPages": len(chunks),
                "totalChunks": len(chunks),
                "sourceFile": pdf_path,
            },
            "chunks": chunks
        }
        
        with open(output_json, "w", encoding="utf-8") as f:
            json.dump(payload, f, indent=2, ensure_ascii=False)
            
        print(f"✓ Phaladeepika extraction complete: {len(chunks)} chunks saved to {output_json}")

def process_bhrigu_sutram():
    pdf_path = os.path.join(KNOWLEDGE_DIR, "bhrigusUtram-gu.pdf")
    output_json = os.path.join(KNOWLEDGE_DIR, "bhrigu_sutras_gu_extracted_chunks.json")
    print(f"Processing Bhrigu Sutram Gujarati: {pdf_path}")
    
    with pdfplumber.open(pdf_path) as pdf:
        total_pages = len(pdf.pages)
        chunks = []
        
        for idx, page in enumerate(pdf.pages):
            page_num = idx + 1
            raw_text = page.extract_text() or ""
            cleaned = clean_indic_text(raw_text)
            if len(cleaned) < 40:
                continue
                
            # Classify chapter by planetary coverage in Bhrigu Sutras
            chapter = "સૂત્ર અધ્યાય"
            if page_num <= 4:
                chapter = "સૂર્ય ભાવ ફળ (Sun in Bhavas 1-12)"
            elif page_num <= 8:
                chapter = "ચંદ્ર ભાવ ફળ (Moon in Bhavas 1-12)"
            elif page_num <= 12:
                chapter = "મંગળ ભાવ ફળ (Mars in Bhavas 1-12)"
            elif page_num <= 16:
                chapter = "બુધ ભાવ ફળ (Mercury in Bhavas 1-12)"
            elif page_num <= 20:
                chapter = "ગુરુ ભાવ ફળ (Jupiter in Bhavas 1-12)"
            elif page_num <= 24:
                chapter = "શુક્ર ભાવ ફળ (Venus in Bhavas 1-12)"
            elif page_num <= 28:
                chapter = "શનિ ભાવ ફળ (Saturn in Bhavas 1-12)"
            else:
                chapter = "રાહુ અને કેતુ ભાવ ફળ (Rahu & Ketu in Bhavas 1-12)"
                
            composite = f"Bhrigu Sutras (Maharishi Bhrigu - Gujarati) - {chapter} [Page {page_num}]:\n{cleaned}"
            chunk_hash = hashlib.sha256(f"bhrigu-sutras-gu_p{page_num}_{cleaned[:100]}".encode('utf-8')).hexdigest()
            
            chunks.append({
                "bookId": "bhrigu-sutras",
                "bookTitle": "Bhrigu Sutras",
                "author": "Maharishi Bhrigu",
                "edition": "Classical Gujarati Edition (Bhrigu Sutram)",
                "language": "Gujarati / Sanskrit",
                "rightsStatus": "Public Domain (Ancient/Historical Translation)",
                "chapter": chapter,
                "section": f"Page {page_num}",
                "pageNumber": page_num,
                "pdfPageNumber": page_num,
                "translation": cleaned[:600],
                "content": composite,
                "keywords": extract_gujarati_keywords(cleaned),
                "hash": chunk_hash,
            })
            
        payload = {
            "metadata": {
                "bookId": "bhrigu-sutras",
                "title": "Bhrigu Sutras",
                "author": "Maharishi Bhrigu",
                "edition": "Classical Gujarati Script Edition",
                "language": "Gujarati & Sanskrit",
                "rightsStatus": "Public Domain (Ancient/Historical Translation)",
                "totalPdfPages": total_pages,
                "processedPages": len(chunks),
                "totalChunks": len(chunks),
                "sourceFile": pdf_path,
            },
            "chunks": chunks
        }
        
        with open(output_json, "w", encoding="utf-8") as f:
            json.dump(payload, f, indent=2, ensure_ascii=False)
            
        print(f"✓ Bhrigu Sutras extraction complete: {len(chunks)} chunks saved to {output_json}")

if __name__ == "__main__":
    process_phaladeepika()
    process_bhrigu_sutram()
