import os
import datetime
from reportlab.lib.pagesizes import letter
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib import colors
from backend.app.core.config import settings


def generate_pdf_compliance_report(report_data: dict, output_filename: str) -> str:
    """
    Generates a PDF Accessibility Compliance Report using ReportLab.
    """
    file_path = os.path.join(settings.UPLOAD_DIR, output_filename)
    doc = SimpleDocTemplate(
        file_path,
        pagesize=letter,
        rightMargin=40, leftMargin=40,
        topMargin=40, bottomMargin=40
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        'ReportTitle',
        parent=styles['Heading1'],
        fontName='Helvetica-Bold',
        fontSize=20,
        leading=24,
        textColor=colors.HexColor('#0F172A'),
        spaceAfter=10
    )
    subtitle_style = ParagraphStyle(
        'ReportSubtitle',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=11,
        leading=16,
        textColor=colors.HexColor('#475569'),
        spaceAfter=15
    )
    heading2_style = ParagraphStyle(
        'ReportHeading2',
        parent=styles['Heading2'],
        fontName='Helvetica-Bold',
        fontSize=14,
        leading=18,
        textColor=colors.HexColor('#1E293B'),
        spaceBefore=12,
        spaceAfter=8
    )
    body_style = ParagraphStyle(
        'ReportBody',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=10,
        leading=14,
        textColor=colors.HexColor('#334155')
    )
    disclaimer_style = ParagraphStyle(
        'ReportDisclaimer',
        parent=styles['Italic'],
        fontName='Helvetica-Oblique',
        fontSize=8,
        leading=11,
        textColor=colors.HexColor('#64748B'),
        spaceBefore=15
    )

    story = []

    # Title & Metadata
    story.append(Paragraph("EXAMORA ACCESSIBILITY COMPLIANCE AUDIT REPORT", title_style))
    story.append(Paragraph(
        f"<b>Examination:</b> {report_data.get('exam_title', 'Examination')}<br/>"
        f"<b>Subject:</b> {report_data.get('subject', 'General')}<br/>"
        f"<b>Faculty Evaluator:</b> {report_data.get('faculty_name', 'Faculty Member')}<br/>"
        f"<b>Audit Date:</b> {report_data.get('generated_at', datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None).strftime('%Y-%m-%d %H:%M UTC'))}",
        subtitle_style
    ))
    story.append(HRFlowable(width="100%", thickness=1.5, color=colors.HexColor('#0D9488'), spaceAfter=15))

    # Executive Summary Table
    story.append(Paragraph("Executive Accessibility Summary", heading2_style))
    overall_score = report_data.get("overall_score", 0.0)
    summary_data = [
        ["Metric", "Value", "Status / Standard"],
        ["Overall Accessibility Score", f"{overall_score}%", "Conforms to Examora WCAG 2.2 AA Profile" if overall_score >= 80 else "Requires Remediation"],
        ["Critical Issues", str(report_data.get("critical_issues", 0)), "Blockers (Must resolve before publish)"],
        ["High Severity Issues", str(report_data.get("high_issues", 0)), "Significant Barriers"],
        ["Medium / Low Issues", str(report_data.get("medium_issues", 0) + report_data.get("low_issues", 0)), "Minor / Cosmetic Adjustments"],
        ["Total Evaluated Checks Passed", str(report_data.get("passed_checks", 0)), "Deterministic Rule-based Checks"],
    ]
    t = Table(summary_data, colWidths=[200, 100, 230])
    t.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#0F172A')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 10),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 6),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#CBD5E1')),
        ('BACKGROUND', (0, 1), (-1, -1), colors.HexColor('#F8FAFC')),
        ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
        ('FONTSIZE', (0, 1), (-1, -1), 9),
        ('PADDING', (0, 0), (-1, -1), 6),
    ]))
    story.append(t)
    story.append(Spacer(1, 15))

    # Category Breakdown Table
    story.append(Paragraph("WCAG 2.2 Category Compliance Breakdown", heading2_style))
    category_scores = report_data.get("category_scores", {})
    cat_rows = [["Accessibility Category", "Compliance Score", "Target Benchmark"]]
    for cat, score in category_scores.items():
        cat_rows.append([cat.replace("_", " ").title(), f"{score}%", "100% Recommended"])
    
    cat_table = Table(cat_rows, colWidths=[220, 120, 190])
    cat_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#1E293B')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 9),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#CBD5E1')),
        ('PADDING', (0, 0), (-1, -1), 5),
    ]))
    story.append(cat_table)
    story.append(Spacer(1, 15))

    # Itemized Issues Log
    issues_list = report_data.get("issues_list", [])
    if issues_list:
        story.append(Paragraph("Itemized Accessibility Issues & Remediation Status", heading2_style))
        issue_rows = [["Loc", "Severity", "Code", "Status", "Issue Description"]]
        for iss in issues_list:
            issue_rows.append([
                iss.get("location", "Doc"),
                iss.get("severity", "MED"),
                iss.get("code", "ISSUE")[:20],
                iss.get("status", "Open"),
                iss.get("description", "")
            ])
        issue_table = Table(issue_rows, colWidths=[40, 55, 125, 55, 255])
        issue_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#0F172A')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, 0), 8),
            ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
            ('FONTSIZE', (0, 1), (-1, -1), 7.5),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#CBD5E1')),
            ('PADDING', (0, 0), (-1, -1), 4),
        ]))
        story.append(issue_table)
        story.append(Spacer(1, 15))

    # Compliance Disclaimer
    story.append(Paragraph(
        "<b>Important Notice:</b> This automated audit report represents the findings of Examora's implemented "
        "deterministic checks and AI-assisted heuristics. Automated accessibility evaluation can detect many common barriers "
        "such as missing text alternatives, contrast, and structure, but does not constitute an absolute guarantee of complete WCAG 2.2 "
        "legal compliance. Human faculty verification remains a necessary component of accessible courseware development.",
        disclaimer_style
    ))

    doc.build(story)
    return file_path
