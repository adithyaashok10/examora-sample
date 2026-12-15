with open('backend/app/document_processing/extractor.py', 'r', encoding='utf-8') as f:
    c = f.read()

# 1. Update _process_pdf
c = c.replace(
'''        # 6. Reconstruct structured questions
        questions = QuestionReconstructor.reconstruct_from_document(
            pages_data=pages_data,
            extracted_images=all_extracted_images,
            tables_found=all_tables
        )''',
'''        # 6. Reconstruct structured questions with document classification
        questions, exam_meta, instructions, headings = QuestionReconstructor.reconstruct_from_document(
            pages_data=pages_data,
            extracted_images=all_extracted_images,
            tables_found=all_tables
        )'''
)

c = c.replace(
'''            "questions": questions,
            "page_previews": [p["preview_url"] for p in pages_data if p.get("preview_url")],''',
'''            "questions": questions,
            "examination_metadata": exam_meta,
            "instructions": instructions,
            "structural_headings": headings,
            "page_previews": [p["preview_url"] for p in pages_data if p.get("preview_url")],'''
)

# 2. Update _process_docx
c = c.replace(
'''        questions = QuestionReconstructor.reconstruct_from_document(
            pages_data=page_data,
            extracted_images=[],
            tables_found=tables_found
        )''',
'''        questions, exam_meta, instructions, headings = QuestionReconstructor.reconstruct_from_document(
            pages_data=page_data,
            extracted_images=[],
            tables_found=tables_found
        )'''
)

c = c.replace(
'''            "questions": questions,
            "page_previews": [],
            "confidence_score": 0.92 if questions else 0.50,''',
'''            "questions": questions,
            "examination_metadata": exam_meta,
            "instructions": instructions,
            "structural_headings": headings,
            "page_previews": [],
            "confidence_score": 0.92 if questions else 0.50,'''
)

# 3. Update _process_txt
c = c.replace(
'''        questions = QuestionReconstructor.reconstruct_from_document(
            pages_data=page_data,
            extracted_images=[],
            tables_found=[]
        )''',
'''        questions, exam_meta, instructions, headings = QuestionReconstructor.reconstruct_from_document(
            pages_data=page_data,
            extracted_images=[],
            tables_found=[]
        )'''
)

c = c.replace(
'''            "headings_found": headings_found,
            "raw_text_length": len(full_text),
            "questions": questions,
            "page_previews": [],''',
'''            "headings_found": headings_found,
            "raw_text_length": len(full_text),
            "questions": questions,
            "examination_metadata": exam_meta,
            "instructions": instructions,
            "structural_headings": headings,
            "page_previews": [],'''
)

# 4. Update legacy _segment_questions_from_text
c = c.replace(
'''        return QuestionReconstructor.reconstruct_from_document(
            pages_data=page_data,
            extracted_images=[],
            tables_found=tables_found or []
        )''',
'''        qs, _, _, _ = QuestionReconstructor.reconstruct_from_document(
            pages_data=page_data,
            extracted_images=[],
            tables_found=tables_found or []
        )
        return qs'''
)

with open('backend/app/document_processing/extractor.py', 'w', encoding='utf-8') as f:
    f.write(c)

print('Updated extractor.py successfully')

