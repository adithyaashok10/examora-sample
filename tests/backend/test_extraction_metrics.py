import os
import io
import pytest
import pymupdf
import difflib
from PIL import Image, ImageDraw

from backend.app.document_processing.extractor import DocumentProcessingEngine


@pytest.fixture
def tmp_metrics_dir(tmp_path):
    d = tmp_path / "metrics_eval"
    d.mkdir()
    return str(d)


def create_scan_image(lines, width=650, height=350) -> bytes:
    img = Image.new("RGB", (width, height), color=(255, 255, 255))
    draw = ImageDraw.Draw(img)
    y = 20
    for line in lines:
        draw.text((25, y), line, fill=(0, 0, 0))
        y += 35
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def levenshtein_similarity(s1: str, s2: str) -> float:
    """Computes character-level sequence similarity between 0.0 and 1.0."""
    return difflib.SequenceMatcher(None, s1.strip().lower(), s2.strip().lower()).ratio()


def test_empirical_precision_recall_and_ocr_accuracy(tmp_metrics_dir):
    """
    Empirical quantitative evaluation measuring:
    1. Precision = TP / (TP + FP)
    2. Recall = TP / (TP + FN)
    3. Question Order Accuracy
    4. Text & OCR Accuracy (Levenshtein similarity to ground truth)
    """

    # --- BENCHMARK 1: Representative Multi-Page University Examination PDF ---
    pdf_path = os.path.join(tmp_metrics_dir, "benchmark_exam_paper.pdf")
    doc = pymupdf.open()

    # Page 1
    p1 = doc.new_page(width=595, height=842)
    # Administrative Header (Metadata)
    p1.insert_text((50, 40), "NATIONAL INSTITUTE OF TECHNOLOGY - AUTONOMOUS", fontsize=13)
    p1.insert_text((50, 60), "DEPARTMENT OF COMPUTER SCIENCE AND ENGINEERING", fontsize=11)
    p1.insert_text((50, 80), "Course: Operating Systems  |  Course Code: CS-301", fontsize=10)
    p1.insert_text((50, 95), "Date: 10-12-2026  |  Time: 3 Hours  |  Max Marks: 100", fontsize=10)
    p1.insert_text((50, 110), "Roll Number: [____________________]   Candidate Signature: [__________]", fontsize=9)
    # Instructions
    p1.insert_text((50, 130), "INSTRUCTIONS TO CANDIDATES:", fontsize=11)
    p1.insert_text((50, 145), "1. Answer all questions from Section A and any two from Section B.", fontsize=9)
    p1.insert_text((50, 158), "2. Non-programmable scientific calculators are permitted.", fontsize=9)

    # Question 1: MCQ
    p1.insert_text((50, 190), "1. Which CPU scheduling algorithm may lead to starvation? [2 marks]", fontsize=11)
    p1.insert_text((60, 210), "(A) Round Robin   (B) Shortest Job First   (C) First Come First Served   (D) Priority Scheduling", fontsize=10)

    # Question 2: Subquestions
    p1.insert_text((50, 245), "2. Discuss synchronization mechanisms in modern operating systems: [10 marks]", fontsize=11)
    p1.insert_text((60, 265), "(a) Define a semaphore and explain the wait() and signal() operations. [4 marks]", fontsize=10)
    p1.insert_text((60, 285), "(b) How does the Peterson solution prevent race conditions in critical sections? [6 marks]", fontsize=10)

    # Question 3: Mathematical with matrix
    p1.insert_text((50, 320), "3. In a resource-allocation system with 3 processes, evaluate the matrix Allocation = [ [1, 2], [3, 4] ] [5 marks]", fontsize=11)

    # Question 4: Starts at bottom of Page 1 and continues onto Page 2
    p1.insert_text((50, 750), "4. Consider a demand-paging memory hierarchy with page fault service time of 8ms.", fontsize=11)
    p1.insert_text((50, 770), "If memory access time is 200ns and page fault rate is p, formulate the expression", fontsize=11)
    p1.insert_text((250, 810), "Page 1 of 2", fontsize=9)

    # Page 2
    p2 = doc.new_page(width=595, height=842)
    # Repeated running header on Page 2
    p2.insert_text((50, 30), "NATIONAL INSTITUTE OF TECHNOLOGY - AUTONOMOUS", fontsize=11)
    p2.insert_text((50, 45), "CS-301: OPERATING SYSTEMS - NOVEMBER 2026", fontsize=9)

    # Continued text of Question 4
    p2.insert_text((50, 75), "for effective access time (EAT) and calculate maximum allowable p for 10% slowdown. [8 marks]", fontsize=11)

    # Question 5: Descriptive
    p2.insert_text((50, 125), "5. Explain the difference between internal and external fragmentation with diagrams. [5 marks]", fontsize=11)
    p2.insert_text((250, 810), "Page 2 of 2", fontsize=9)

    doc.save(pdf_path)
    doc.close()

    # Ground Truth definitions for Benchmark 1
    expected_q_count = 5
    expected_keywords = [
        "CPU scheduling algorithm",
        "synchronization mechanisms",
        "resource-allocation system",
        "demand-paging memory hierarchy",
        "internal and external fragmentation"
    ]
    gt_prompts = [
        "Which CPU scheduling algorithm may lead to starvation?",
        "Discuss synchronization mechanisms in modern operating systems:",
        "In a resource-allocation system with 3 processes, evaluate the matrix Allocation = [ [1, 2], [3, 4] ]",
        "Consider a demand-paging memory hierarchy with page fault service time of 8ms. If memory access time is 200ns and page fault rate is p, formulate the expression for effective access time (EAT) and calculate maximum allowable p for 10% slowdown.",
        "Explain the difference between internal and external fragmentation with diagrams."
    ]

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf")
    extracted_qs = result["questions"]

    # Compute True Positives (TP), False Positives (FP), and False Negatives (FN)
    tp = 0
    fp = 0
    matched_expected = set()

    for q in extracted_qs:
        txt = q["question_text"]
        matched_idx = -1
        for idx, kw in enumerate(expected_keywords):
            if kw.lower() in txt.lower():
                matched_idx = idx
                break

        if matched_idx >= 0:
            tp += 1
            matched_expected.add(matched_idx)
        else:
            fp += 1

    fn = expected_q_count - len(matched_expected)

    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0

    # Question Order Accuracy
    extracted_nums = [q["question_number"] for q in extracted_qs]
    in_order_pairs = 0
    total_pairs = max(1, len(extracted_nums) - 1)
    for i in range(len(extracted_nums) - 1):
        if extracted_nums[i] < extracted_nums[i + 1]:
            in_order_pairs += 1
    order_accuracy = in_order_pairs / total_pairs

    # Text / Transcription Accuracy against Ground Truth Prompts
    similarities = []
    for idx, gt in enumerate(gt_prompts):
        kw = expected_keywords[idx]
        matching = [q for q in extracted_qs if kw.lower() in q["question_text"].lower()]
        if matching:
            sim = levenshtein_similarity(gt, matching[0]["question_text"])
            similarities.append(sim)
    avg_text_accuracy = sum(similarities) / len(similarities) if similarities else 0.0

    print(f"\n--- EMPIRICAL BENCHMARK RESULTS ---")
    print(f"Extracted Questions: {len(extracted_qs)}")
    print(f"Expected Questions:  {expected_q_count}")
    print(f"True Positives:      {tp}")
    print(f"False Positives:     {fp}")
    print(f"False Negatives:     {fn}")
    print(f"Precision:           {precision:.4f} ({precision * 100:.1f}%)")
    print(f"Recall:              {recall:.4f} ({recall * 100:.1f}%)")
    print(f"Order Accuracy:      {order_accuracy:.4f} ({order_accuracy * 100:.1f}%)")
    print(f"Avg Text Accuracy:   {avg_text_accuracy:.4f} ({avg_text_accuracy * 100:.1f}%)")

    # Assertions: No hallucinated questions or missed genuine questions
    assert precision == 1.0, f"Expected 100% precision, got: {precision}"
    assert recall == 1.0, f"Expected 100% recall, got: {recall}"
    assert order_accuracy == 1.0, f"Questions were out of sequence: {extracted_nums}"
    assert avg_text_accuracy >= 0.90, f"Text accuracy below 90%: {avg_text_accuracy}"

    # Verify Category A Metadata Isolation
    meta = result.get("examination_metadata", {})
    assert "NATIONAL INSTITUTE OF TECHNOLOGY" in meta.get("institution", "").upper()
    assert meta.get("duration_minutes") == 180 or "3 Hours" in meta.get("duration", "")
    assert meta.get("total_marks") == 100.0 or "100" in meta.get("max_marks", "")

    # Verify Category B Instructions Isolation
    instructions = result.get("instructions", [])
    assert len(instructions) >= 1
    assert any("calculators" in inst.lower() for inst in instructions)

    # Verify Subquestions & Options Integrity
    q1 = extracted_qs[0]
    assert q1["question_type"] == "mcq"
    assert len(q1["options"]) == 4

    q2 = extracted_qs[1]
    assert len(q2.get("subquestions", [])) == 2
    assert q2["subquestions"][0]["label"] == "a"
    assert q2["subquestions"][0]["marks"] == 4.0
    assert q2["subquestions"][1]["label"] == "b"
    assert q2["subquestions"][1]["marks"] == 6.0

    # Verify Multi-Page Continuation of Question 4
    q4 = extracted_qs[3]
    assert "demand-paging" in q4["question_text"]
    assert "slowdown" in q4["question_text"]
    assert q4["marks"] == 8.0
    assert "NATIONAL INSTITUTE OF TECHNOLOGY" not in q4["question_text"]


def test_scanned_ocr_empirical_metrics(tmp_metrics_dir):
    """
    Evaluates OCR character & word accuracy on a scanned examination document.
    """
    scan_lines = [
        "OXFORD FACULTY OF APPLIED MATHEMATICS",
        "Course: Numerical Analysis  Code: MTH-401",
        "1. State the convergence condition for Newton-Raphson method. [4 marks]",
        "2. Find the root of f(x) = x^3 - x - 2 using bisection method. [6 marks]",
        "3. Derive Simpson 1/3 rule for numerical integration. [10 marks]"
    ]
    scan_img = create_scan_image(scan_lines, width=700, height=300)

    pdf_path = os.path.join(tmp_metrics_dir, "scanned_metrics_test.pdf")
    doc = pymupdf.open()
    p = doc.new_page(width=595, height=842)
    p.insert_image(pymupdf.Rect(0, 0, 595, 842), stream=scan_img)
    doc.save(pdf_path)
    doc.close()

    result = DocumentProcessingEngine.process_file(pdf_path, "pdf", force_ocr=True)
    qs = result["questions"]

    # Verify exactly 3 questions extracted from scanned page
    assert len(qs) == 3

    # Ground truth prompts
    gt_prompts = [
        "State the convergence condition for Newton-Raphson method.",
        "Find the root of f(x) = x^3 - x - 2 using bisection method.",
        "Derive Simpson 1/3 rule for numerical integration."
    ]

    sims = []
    for i in range(3):
        extracted_text = qs[i]["question_text"]
        gt = gt_prompts[i]
        sim = levenshtein_similarity(gt, extracted_text)
        sims.append(sim)

    avg_ocr_sim = sum(sims) / len(sims)
    print(f"\n--- SCANNED OCR EMPIRICAL ACCURACY ---")
    print(f"Scanned Questions Extracted: {len(qs)} of 3")
    print(f"Average Character Accuracy:   {avg_ocr_sim:.4f} ({avg_ocr_sim * 100:.1f}%)")

    assert avg_ocr_sim >= 0.85, f"OCR accuracy was below 85%: {avg_ocr_sim}"
    for i in range(3):
        assert "OXFORD" not in qs[i]["question_text"]
