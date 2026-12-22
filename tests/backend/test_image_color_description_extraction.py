import io
import os
import uuid
import pymupdf
from PIL import Image, ImageDraw
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.document_processing.image_processor import ImageProcessor

client = TestClient(app)


def _login_faculty():
    res = client.post("/api/auth/login", json={
        "email": "faculty@examora.edu",
        "password": "Faculty@123456"
    })
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _create_colored_chart_png() -> bytes:
    """Create a multi-color bar chart image with red, blue, and green bars on white background."""
    img = Image.new("RGB", (360, 220), (255, 255, 255))
    draw = ImageDraw.Draw(img)
    # Red bar
    draw.rectangle((40, 40, 100, 180), fill=(220, 30, 30), outline=(0, 0, 0), width=2)
    # Blue bar
    draw.rectangle((140, 70, 200, 180), fill=(30, 90, 225), outline=(0, 0, 0), width=2)
    # Green bar
    draw.rectangle((240, 95, 300, 180), fill=(30, 175, 60), outline=(0, 0, 0), width=2)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_pixel_color_analysis_recognizes_chart_colors():
    chart_bytes = _create_colored_chart_png()
    attrs = ImageProcessor.analyze_image_visual_attributes(chart_bytes)

    assert attrs["is_monochrome"] is False
    assert attrs["is_multicolor"] is True
    assert attrs["background_color"] == "white"
    chromatic = set(attrs["chromatic_colors"])
    assert {"red", "blue", "green"}.issubset(chromatic), f"Expected red/blue/green, got {chromatic}"
    summary_low = attrs["color_summary"].lower()
    assert "red" in summary_low and "blue" in summary_low and "green" in summary_low


def test_pdf_extraction_generates_color_aware_image_descriptions_and_faculty_edit_flow(tmp_path):
    headers = _login_faculty()
    exam_res = client.post("/api/exams", json={
        "title": f"Color & Visual Exam {uuid.uuid4().hex[:6]}",
        "subject": "Data Visualization",
        "duration_minutes": 45,
        "total_marks": 20.0,
        "passing_marks": 8.0,
    }, headers=headers)
    assert exam_res.status_code == 201
    exam_id = exam_res.json()["id"]

    try:
        # Build a PDF containing a question with a colored bar chart image
        chart_bytes = _create_colored_chart_png()
        pdf_path = os.path.join(str(tmp_path), "colored_chart_exam.pdf")
        doc = pymupdf.open()
        page = doc.new_page(width=595, height=842)
        page.insert_text(
            (50, 50),
            "1. Examine the bar chart below and compare the three algorithm runtimes: [5 marks]",
            fontsize=12
        )
        page.insert_image(pymupdf.Rect(50, 80, 410, 300), stream=chart_bytes)
        doc.save(pdf_path)
        doc.close()

        with open(pdf_path, "rb") as f:
            upload_res = client.post(
                "/api/documents/upload",
                data={"exam_id": str(exam_id)},
                files={"file": ("colored_chart_exam.pdf", f.read(), "application/pdf")},
                headers=headers
            )
        assert upload_res.status_code == 201, upload_res.text
        doc_id = upload_res.json()["document_id"]

        # Retrieve extracted content for faculty review
        ext_res = client.get(f"/api/documents/{doc_id}/extracted-content", headers=headers)
        assert ext_res.status_code == 200
        ext_data = ext_res.json()
        assert len(ext_data["questions"]) == 1

        q = ext_data["questions"][0]
        assert q["image_found"] is True
        assert q["image_alt_text"]
        assert q["diagram_description"]

        # Verify colors are mentioned for color-blind recognition
        combined_desc = (q["image_alt_text"] + " " + q["diagram_description"]).lower()
        assert "red" in combined_desc
        assert "blue" in combined_desc
        assert "green" in combined_desc

        img_meta = q["images"][0]
        assert "red" in img_meta["color_summary"].lower()
        assert len(img_meta["color_details"]) >= 3

        # Faculty verifies & edits description in the extraction review area
        corrected_alt = (
            "Bar chart comparing three algorithms on white background: "
            "Left Red bar (tallest, Algorithm A), Middle Blue bar (medium, Algorithm B), Right Green bar (shortest, Algorithm C)."
        )
        corrected_diag = (
            "Color-blind mapping: Bar 1 = Red solid fill (tallest), Bar 2 = Blue solid fill (medium), "
            "Bar 3 = Green solid fill (shortest)."
        )
        q["image_alt_text"] = corrected_alt
        q["diagram_description"] = corrected_diag
        q["is_verified"] = True

        save_res = client.put(
            f"/api/documents/{doc_id}/extracted-content",
            json={"questions": [q]},
            headers=headers
        )
        assert save_res.status_code == 200
        saved_q = save_res.json()["questions"][0]
        assert saved_q["image_alt_text"] == corrected_alt
        assert saved_q["diagram_description"] == corrected_diag
        assert saved_q["is_verified"] is True

        # Import verified question into exam
        apply_res = client.post(
            f"/api/documents/{doc_id}/apply-to-exam",
            json=[saved_q],
            headers=headers
        )
        assert apply_res.status_code == 200

        # Confirm imported exam question retains verified blind + color-blind descriptions
        qs_res = client.get(f"/api/exams/{exam_id}/questions", headers=headers)
        assert qs_res.status_code == 200
        imported_q = qs_res.json()[0]
        assert imported_q["image_alt_text"] == corrected_alt
        assert imported_q["diagram_description"] == corrected_diag
    finally:
        client.delete(f"/api/exams/{exam_id}", headers=headers)
