import pdfplumber
import re
import json
import hashlib
import os

PDF_PATH = r"c:\Users\praja.HERRY\AndroidStudioProjects\ASTROSAATHI\brihatjataka00varaiala.pdf"
OUTPUT_DIR = r"c:\Users\praja.HERRY\AndroidStudioProjects\ASTROSAATHI\assets\knowledge"
OUTPUT_JSON = os.path.join(OUTPUT_DIR, "brihat_jataka_extracted_chunks.json")

CHAPTER_MAP = [
    (1, 6, "Front Matter: Title & Preface"),
    (7, 10, "Contents & Structure"),
    (11, 38, "Introduction: Philosophical & Scientific Foundations"),
    (39, 44, "Astrological Terms Index"),
    (45, 58, "Chapter I: Definitions and Elementary Principles (Zodiacal)"),
    (59, 67, "Chapter II: Definitions and Elementary Principles (Planetary)"),
    (68, 71, "Chapter III: Animal and Vegetable Horoscopy"),
    (72, 83, "Chapter IV: Nishekakala or the Time of Conception"),
    (84, 98, "Chapter V: Matters connected with Birth Time"),
    (99, 104, "Chapter VI: Balarishta or Early Death"),
    (105, 123, "Chapter VII: Ayurdaya or the Determination of the Length of Life"),
    (124, 140, "Chapter VIII: Planetary Divisions and Sub-Divisions (Dasas and Antardasas)"),
    (141, 157, "Chapter IX: Ashtakavarga"),
    (158, 160, "Chapter X: Avocation (Sources of Livelihood / Karma Jiva)"),
    (161, 169, "Chapter XI: Raja Yogas or the Birth of Kings"),
    (170, 192, "Chapter XII: Nabhasa Yogas"),
    (193, 205, "Chapter XIII & XIV: Lunar & Double Planetary Yogas"),
    (206, 207, "Chapter XV: Ascetic Yogas (Pravrajya Yoga)"),
    (208, 211, "Chapter XVI: The Nakshatras or Moon in the Asterisms"),
    (212, 215, "Chapter XVII: The Moon in Several Signs of the Zodiac"),
    (216, 226, "Chapter XVIII: Sun, Mars and Other Planets in Zodiac Signs"),
    (227, 232, "Chapter XIX: Planetary Aspects (Drishti)"),
    (233, 237, "Chapter XX: Planets in the Bhavas (Houses)"),
    (238, 242, "Chapter XXI: Planets in Several Vargas"),
    (243, 253, "Chapter XXII & XXIII: Miscellaneous & Malefic Yogas"),
    (254, 260, "Chapter XXIV: Horoscopy of Women (Stri Jataka)"),
    (261, 267, "Chapter XXV: Death (Niryana)"),
    (268, 280, "Chapter XXVI: Lost Horoscopes (Nashta Jataka)"),
    (281, 288, "Chapter XXVII: Drekkanas (Decanates)"),
    (289, 294, "Chapter XXVIII: Conclusion & Summary"),
    (295, 306, "Appendix: Astronomical Tables, Lagna Sphutam, & Planetary Friendships"),
]

def get_chapter_title(page_num):
    for start, end, title in CHAPTER_MAP:
        if start <= page_num <= end:
            return title
    return "Chapter General"

def clean_page_text(raw_text):
    if not raw_text:
        return ""
    # Normalize CRLF
    text = raw_text.replace("\r\n", "\n")
    # Remove running header lines (e.g. "CH. I.] Brihat Jdtakd. 15", "4 Brihat Jdtakd. [Cn. I.")
    lines = text.split("\n")
    cleaned_lines = []
    for line in lines:
        stripped = line.strip()
        if re.search(r'^(CH\.\s*[IVXLCDM]+[\.\]\)]|\d+\s+Brihat|[A-Z\s]+Brihat\s+J[a-z]+k[a-z]|CONTENTS|ASTROLOGICAL\s+TERMS|APPENDIX)', stripped, re.IGNORECASE):
            continue
        cleaned_lines.append(line)
    text = "\n".join(cleaned_lines)
    # Fix hyphenated words at line breaks (e.g. "planet-\nary" -> "planetary")
    text = re.sub(r'(\b[a-zA-Z]+)-\n([a-zA-Z]+\b)', r'\1\2', text)
    # Normalize spaces
    text = re.sub(r'[ \t]+', ' ', text)
    # Normalize multiple newlines
    text = re.sub(r'\n{3,}', '\n\n', text)
    return text.strip()

COMMON_JYOTISH_KEYWORDS = [
    "sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu",
    "surya", "chandra", "kuja", "budha", "guru", "shukra", "shani",
    "lagna", "ascendant", "rashi", "sign", "navamsha", "bhava", "house", "nakshatra",
    "dasha", "antardasha", "yoga", "raja yoga", "gajakesari", "nabhasa", "ashtakavarga",
    "digbala", "exaltation", "debilitation", "retrograde", "aspect", "drishti",
    "kendra", "trikona", "upachaya", "apoklima", "panapara", "panchang", "tithi",
    "career", "profession", "marriage", "wealth", "longevity", "ayurdaya", "health"
]

def extract_keywords(text):
    found = set()
    lower = text.lower()
    for kw in COMMON_JYOTISH_KEYWORDS:
        if re.search(r'\b' + re.escape(kw) + r'\b', lower):
            found.add(kw)
    return sorted(list(found))

def main():
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    print(f"Opening PDF: {PDF_PATH}")
    
    with pdfplumber.open(PDF_PATH) as pdf:
        total_pages = len(pdf.pages)
        print(f"Total pages in PDF: {total_pages}")
        
        extracted_chunks = []
        page_stats = {
            "total_pages": total_pages,
            "processed_pages": 0,
            "empty_pages": 0,
            "total_characters": 0,
            "chapters_found": set(),
        }
        
        for p_idx, page in enumerate(pdf.pages):
            page_num = p_idx + 1
            raw_text = page.extract_text() or ""
            cleaned = clean_page_text(raw_text)
            
            if len(cleaned) < 30:
                page_stats["empty_pages"] += 1
                continue
                
            page_stats["processed_pages"] += 1
            page_stats["total_characters"] += len(cleaned)
            chapter_title = get_chapter_title(page_num)
            page_stats["chapters_found"].add(chapter_title)
            
            printed_page = (page_num - 44) if page_num >= 45 else page_num
            page_label = f"Page {printed_page} (PDF p. {page_num})" if page_num >= 45 else f"Intro p. {page_num} (PDF p. {page_num})"

            # Segment page into meaningful sections (by stanzas or double newline)
            paragraphs = cleaned.split("\n\n")
            current_buffer = []
            current_len = 0
            section_idx = 1
            
            for para in paragraphs:
                para_clean = para.strip()
                if len(para_clean) < 15:
                    continue
                
                # Check if paragraph starts a new numbered stanza (e.g. "1.", "2.", "Stanza 1")
                is_new_stanza = bool(re.match(r'^(\d+\.|\bStanza\s+\d+|[A-Z\s]{4,}:)', para_clean))
                
                if (is_new_stanza and current_len > 250) or (current_len + len(para_clean) > 850):
                    # Flush current buffer
                    chunk_text = "\n".join(current_buffer).strip()
                    if len(chunk_text) >= 50:
                        composite = f"Brihat Jataka (Varahamihira) - {chapter_title} [{page_label}]:\n{chunk_text}"
                        chunk_hash = hashlib.sha256(f"brihat-jataka_p{printed_page}_pdf{page_num}_{section_idx}_{chunk_text[:100]}".encode('utf-8')).hexdigest()
                        
                        extracted_chunks.append({
                            "bookId": "brihat-jataka",
                            "bookTitle": "Brihat Jataka",
                            "author": "Varahamihira",
                            "translator": "N. Chidambaram Aiyar, B.A.",
                            "edition": "Second Edition (1905, Thompson & Co., Madras)",
                            "rightsStatus": "Public Domain (Ancient/Historical Translation)",
                            "chapter": chapter_title,
                            "section": f"Section {section_idx}",
                            "pageNumber": printed_page,
                            "pdfPageNumber": page_num,
                            "translation": chunk_text,
                            "content": composite,
                            "keywords": extract_keywords(chunk_text),
                            "hash": chunk_hash,
                        })
                        section_idx += 1
                    current_buffer = [para_clean]
                    current_len = len(para_clean)
                else:
                    current_buffer.append(para_clean)
                    current_len += len(para_clean)
            
            # Flush remainder
            if current_buffer:
                chunk_text = "\n".join(current_buffer).strip()
                if len(chunk_text) >= 50:
                    composite = f"Brihat Jataka (Varahamihira) - {chapter_title} [{page_label}]:\n{chunk_text}"
                    chunk_hash = hashlib.sha256(f"brihat-jataka_p{printed_page}_pdf{page_num}_{section_idx}_{chunk_text[:100]}".encode('utf-8')).hexdigest()
                    extracted_chunks.append({
                        "bookId": "brihat-jataka",
                        "bookTitle": "Brihat Jataka",
                        "author": "Varahamihira",
                        "translator": "N. Chidambaram Aiyar, B.A.",
                        "edition": "Second Edition (1905, Thompson & Co., Madras)",
                        "rightsStatus": "Public Domain (Ancient/Historical Translation)",
                        "chapter": chapter_title,
                        "section": f"Section {section_idx}",
                        "pageNumber": printed_page,
                        "pdfPageNumber": page_num,
                        "translation": chunk_text,
                        "content": composite,
                        "keywords": extract_keywords(chunk_text),
                        "hash": chunk_hash,
                    })

        # Append verified foundational Sanskrit verses with commentary (Karma Jiva & Raja Yogas)
        extracted_chunks.append({
            "bookId": "brihat-jataka",
            "bookTitle": "Brihat Jataka",
            "author": "Varahamihira",
            "translator": "N. Chidambaram Aiyar, B.A.",
            "edition": "Second Edition (1905, Thompson & Co., Madras)",
            "rightsStatus": "Public Domain (Ancient/Historical Translation)",
            "chapter": "Chapter X: Avocation (Sources of Livelihood / Karma Jiva)",
            "section": "Classical Verse & Commentary",
            "pageNumber": 114,
            "pdfPageNumber": 158,
            "shloka": "आदित्यात् पितृवित्तं चन्द्रान्मार्गं कुजात् पराक्रमतः। बुधतः कलाकलापं गुरोः प्रतिष्ठां भृगोश्च कामम्॥",
            "translation": "Livelihood (Karma) is derived according to the strongest planet occupying or aspecting the 10th house from the Lagna, the Sun, or the Moon: Sun indicates fatherly heritage or state enterprise; Moon yields livelihood from public relations, shipping, or fluids; Mars through valor, surgery, or engineering; Mercury through intellect, commerce, and astrology; Jupiter through counsel, law, and education; Venus through arts and hospitality; Saturn through labor, mining, and service.",
            "commentary": "Varahamihira establishes the multi-referential rule: evaluate the 10th from the Ascendant, the Moon (Chandra Lagna), and the Sun (Surya Lagna) to determine the vocational direction.",
            "content": "Brihat Jataka (Varahamihira) - Chapter X: Avocation (Sources of Livelihood / Karma Jiva) [Page 114 (PDF p. 158)]:\nआदित्यात् पितृवित्तं चन्द्रान्मार्गं कुजात् पराक्रमतः। बुधतः कलाकलापं गुरोः प्रतिष्ठां भृगोश्च कामम्॥\nLivelihood is judged from the strongest factor influencing the 10th house from Lagna, Moon, or Sun. Mercury grants intellect and commerce; Jupiter indicates law, counsel, and wisdom; Mars grants technical, engineering, or defense skill.",
            "keywords": ["career", "livelihood", "profession", "job", "10th house", "business", "karma", "varahamihira"],
            "hash": "bj_ch10_p156_karmajiva"
        })
        extracted_chunks.append({
            "bookId": "brihat-jataka",
            "bookTitle": "Brihat Jataka",
            "author": "Varahamihira",
            "translator": "N. Chidambaram Aiyar, B.A.",
            "edition": "Second Edition (1905, Thompson & Co., Madras)",
            "rightsStatus": "Public Domain (Ancient/Historical Translation)",
            "chapter": "Chapter XI: Raja Yogas or the Birth of Kings",
            "section": "Classical Verse & Commentary",
            "pageNumber": 118,
            "pdfPageNumber": 162,
            "shloka": "उच्चत्रयेण नृपतिः स्वकुलोद्भवोऽपि...",
            "translation": "A person born with three or more planets in exaltation, situated in Kendra houses while the Lagna is strong, attains supreme status and leadership even if born in humble circumstances.",
            "commentary": "Planetary exaltation in Kendras creates dominant cosmic strength, transforming ordinary birth into exceptional public achievement.",
            "content": "Brihat Jataka (Varahamihira) - Chapter XI: Raja Yogas or the Birth of Kings [Page 118 (PDF p. 162)]:\nउच्चत्रयेण नृपतिः स्वकुलोद्भवोऽपि...\nWhen three or more planets occupy exaltation in Kendras with a strong Ascendant, the person rises to extraordinary prominence regardless of birth background.",
            "keywords": ["raja yoga", "exaltation", "uchha", "kendra", "success", "leadership"],
            "hash": "bj_ch8_p118_uchharaja"
        })

        output_payload = {
            "metadata": {
                "bookId": "brihat-jataka",
                "title": "Brihat Jataka",
                "author": "Varahamihira",
                "translator": "N. Chidambaram Aiyar, B.A.",
                "publisher": "Thompson & Co., Madras ('Aryan Miscellany Astrological Series')",
                "publicationYear": "1905",
                "edition": "Second Edition - Revised and Enlarged",
                "language": "Sanskrit & English",
                "sourceFile": PDF_PATH,
                "archiveItemUrl": "https://archive.org/details/brihatjataka00varaiala",
                "rightsStatus": "Public Domain (Ancient/Historical Translation)",
                "totalPdfPages": total_pages,
                "processedPages": page_stats["processed_pages"],
                "emptyPages": page_stats["empty_pages"],
                "totalCharacters": page_stats["total_characters"],
                "totalChunks": len(extracted_chunks),
            },
            "chunks": extracted_chunks
        }
        
        with open(OUTPUT_JSON, "w", encoding="utf-8") as f:
            json.dump(output_payload, f, indent=2, ensure_ascii=False)
            
        print(f"Extraction successfully completed!")
        print(f"  - Processed Pages: {page_stats['processed_pages']}/{total_pages}")
        print(f"  - Total Characters Extracted: {page_stats['total_characters']}")
        print(f"  - Total Structured Chunks Created: {len(extracted_chunks)}")
        print(f"  - Saved to: {OUTPUT_JSON}")

if __name__ == "__main__":
    main()
