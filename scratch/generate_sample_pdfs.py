import os
from reportlab.lib.pagesizes import letter
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib import colors

def generate_sample_pdfs():
    out_dir = os.path.join(os.getcwd(), "tests", "samples")
    os.makedirs(out_dir, exist_ok=True)

    styles = getSampleStyleSheet()

    # 1. Inaccessible Exam PDF
    inaccessible_path = os.path.join(out_dir, "sample_inaccessible_exam.pdf")
    doc_inacc = SimpleDocTemplate(inaccessible_path, pagesize=letter, rightMargin=54, leftMargin=54, topMargin=54, bottomMargin=54)

    # Style with low contrast color (light gray #AAAAAA)
    low_contrast_style = ParagraphStyle(
        'LowContrast',
        parent=styles['Normal'],
        textColor=colors.HexColor('#AAAAAA'),
        fontSize=10,
        leading=14
    )
    regular_style = ParagraphStyle(
        'Regular',
        parent=styles['Normal'],
        textColor=colors.black,
        fontSize=10,
        leading=14
    )
    h2_style = ParagraphStyle(
        'H2Style',
        parent=styles['Heading2'],
        textColor=colors.black,
        fontSize=15,
        leading=18
    )

    story_inacc = []
    # Notice: No H1 title, jumping straight to H2!
    story_inacc.append(Paragraph("Section A: Mechanical Systems", h2_style))
    story_inacc.append(Spacer(1, 10))

    # Low contrast instruction
    story_inacc.append(Paragraph("Note: All measurements are in SI units. Passing mark is 50%.", low_contrast_style))
    story_inacc.append(Spacer(1, 12))

    # Q1: Color-dependent instruction
    story_inacc.append(Paragraph("Question 1: [5 marks]<br/>Look at the schematic and select the red curve that represents the isothermal expansion stage.", regular_style))
    story_inacc.append(Paragraph("A) Stage 1<br/>B) Stage 2<br/>C) Stage 3<br/>D) Stage 4", regular_style))
    story_inacc.append(Spacer(1, 14))

    # Q2: Table missing headers
    story_inacc.append(Paragraph("Question 2: [5 marks]<br/>Analyze the experimental test matrix below and state the equilibrium velocity:", regular_style))
    table_data = [
        ["10.0 m/s", "5.2 N"],
        ["20.0 m/s", "10.4 N"]
    ]
    t = Table(table_data, colWidths=[150, 150])
    t.setStyle(TableStyle([
        ('GRID', (0,0), (-1,-1), 1, colors.grey),
    ]))
    story_inacc.append(t)
    story_inacc.append(Spacer(1, 14))

    # Q3: Unformatted math expression
    story_inacc.append(Paragraph("Question 3: [5 marks]<br/>Compute the limit as x approaches 0 for sin(x)/x and show your derivation.", regular_style))

    doc_inacc.build(story_inacc)
    print(f"Created: {inaccessible_path}")

    # 2. Accessible Exam PDF
    accessible_path = os.path.join(out_dir, "sample_accessible_exam.pdf")
    doc_acc = SimpleDocTemplate(accessible_path, pagesize=letter, rightMargin=54, leftMargin=54, topMargin=54, bottomMargin=54)

    title_style = ParagraphStyle(
        'TitleH1',
        parent=styles['Heading1'],
        textColor=colors.HexColor('#0F172A'),
        fontSize=20,
        leading=24
    )
    section_style = ParagraphStyle(
        'SectionH2',
        parent=styles['Heading2'],
        textColor=colors.HexColor('#1E293B'),
        fontSize=14,
        leading=18
    )
    acc_text_style = ParagraphStyle(
        'AccText',
        parent=styles['Normal'],
        textColor=colors.HexColor('#0F172A'),
        fontSize=10,
        leading=15
    )

    story_acc = []
    # Formal H1 title
    story_acc.append(Paragraph("ENGR101: Introduction to Mechanics Final Examination", title_style))
    story_acc.append(Spacer(1, 8))
    story_acc.append(Paragraph("Section 1: Kinematics and Energy", section_style))
    story_acc.append(Spacer(1, 10))

    # Q1: Dual coded, no color exclusivity
    story_acc.append(Paragraph("Question 1: [5 marks]<br/>Identify the thermodynamic curve labeled 'A' (solid line with circular markers) indicating isothermal expansion.", acc_text_style))
    story_acc.append(Paragraph("(A) Option A: Isobaric process<br/>(B) Option B: Isothermal process<br/>(C) Option C: Adiabatic process<br/>(D) Option D: Isochoric process", acc_text_style))
    story_acc.append(Spacer(1, 14))

    # Q2: Table with header row
    story_acc.append(Paragraph("Question 2: [5 marks]<br/>Refer to Table 1 for experimental force measurements across displacement values:", acc_text_style))
    acc_table_data = [
        ["Displacement (m)", "Applied Force (N)", "Work Done (J)"],
        ["1.0", "15.0", "15.0"],
        ["2.0", "30.0", "60.0"]
    ]
    t_acc = Table(acc_table_data, colWidths=[120, 120, 120])
    t_acc.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#E2E8F0')),
        ('TEXTCOLOR', (0,0), (-1,0), colors.HexColor('#0F172A')),
        ('ALIGN', (0,0), (-1,-1), 'CENTER'),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#94A3B8')),
    ]))
    story_acc.append(t_acc)
    story_acc.append(Spacer(1, 14))

    # Q3: Structured LaTeX
    story_acc.append(Paragraph("Question 3: [5 marks]<br/>Evaluate the definite integral $\\int_{0}^{\\pi} \\sin(x) dx$ and write the solution in closed form.", acc_text_style))

    doc_acc.build(story_acc)
    print(f"Created: {accessible_path}")

if __name__ == "__main__":
    generate_sample_pdfs()
