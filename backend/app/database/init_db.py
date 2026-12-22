from sqlalchemy.orm import Session
from backend.app.database.session import Base, engine, SessionLocal
from backend.app.models.models import (
    User, UserRole, AccessibilityProfile, AccessibilityCategory,
    Exam, ExamStatus, Question, QuestionType, QuestionOption
)
from backend.app.security.password import get_password_hash
import datetime


from backend.app.validators.rule_based_validator import RuleBasedAccessibilityValidator


def ensure_sqlite_schema():
    """Ensure new columns exist in existing SQLite databases without requiring a DB reset."""
    from sqlalchemy import text
    try:
        with engine.connect() as conn:
            q_cols = [r[1] for r in conn.execute(text('PRAGMA table_info(questions)')).fetchall()]
            if q_cols:
                for col, col_type in [
                    ('part', 'VARCHAR(100)'),
                    ('module', 'VARCHAR(100)'),
                    ('is_or_alternative', 'BOOLEAN DEFAULT 0'),
                    ('alternative_group', 'VARCHAR(100)')
                ]:
                    if col not in q_cols:
                        conn.execute(text(f'ALTER TABLE questions ADD COLUMN {col} {col_type}'))

            e_cols = [r[1] for r in conn.execute(text('PRAGMA table_info(exams)')).fetchall()]
            if e_cols:
                for col, col_type in [
                    ('pass_grade', 'VARCHAR(10)'),
                    ('max_attempts', 'INTEGER DEFAULT 1 NOT NULL'),
                    ('target_course', 'VARCHAR(255)'),
                    ('target_year', 'VARCHAR(50)'),
                    ('target_semester', 'VARCHAR(50)'),
                    ('restrict_by_enrollment', 'BOOLEAN DEFAULT 0 NOT NULL')
                ]:
                    if col not in e_cols:
                        conn.execute(text(f'ALTER TABLE exams ADD COLUMN {col} {col_type}'))

            u_cols = [r[1] for r in conn.execute(text('PRAGMA table_info(users)')).fetchall()]
            if u_cols:
                for col, col_type in [
                    ('enrolled_courses', "JSON DEFAULT '[]'"),
                    ('academic_year', 'VARCHAR(50)'),
                    ('semester', 'VARCHAR(50)')
                ]:
                    if col not in u_cols:
                        conn.execute(text(f'ALTER TABLE users ADD COLUMN {col} {col_type}'))
            conn.commit()
    except Exception:
        pass


def init_db(db: Session):
    # Create all tables
    Base.metadata.create_all(bind=engine)
    ensure_sqlite_schema()

    # 1. Admin user
    admin = db.query(User).filter(User.email == "admin@examora.edu").first()
    if not admin:
        admin = User(
            email="admin@examora.edu",
            full_name="System Administrator",
            hashed_password=get_password_hash("Admin@123456"),
            role=UserRole.ADMIN,
            is_active=True
        )
        db.add(admin)
        db.commit()
        db.refresh(admin)

    # 2. Faculty user
    faculty = db.query(User).filter(User.email == "faculty@examora.edu").first()
    if not faculty:
        faculty = User(
            email="faculty@examora.edu",
            full_name="Dr. Sarah Mitchell",
            hashed_password=get_password_hash("Faculty@123456"),
            role=UserRole.FACULTY,
            is_active=True
        )
        db.add(faculty)
        db.commit()
        db.refresh(faculty)

    # 3. Blind student
    blind_student = db.query(User).filter(User.email == "blind.student@examora.edu").first()
    if not blind_student:
        blind_student = User(
            email="blind.student@examora.edu",
            full_name="Aarav Sharma",
            hashed_password=get_password_hash("Student@123456"),
            role=UserRole.STUDENT,
            is_active=True,
            enrolled_courses=["Computer Science", "Physics"],
            academic_year="2nd Year",
            semester="Semester 3"
        )
        db.add(blind_student)
        db.commit()
        db.refresh(blind_student)

        profile_blind = AccessibilityProfile(
            user_id=blind_student.id,
            category=AccessibilityCategory.BLIND,
            font_size="large",
            theme="high-contrast",
            high_contrast=True,
            screen_reader_opt=True,
            keyboard_nav_opt=True,
            tts_opt=True,
            timer_announcement=True,
            timer_interval_minutes=5
        )
        db.add(profile_blind)
        db.commit()
    elif not blind_student.enrolled_courses:
        blind_student.enrolled_courses = ["Computer Science", "Physics"]
        blind_student.academic_year = blind_student.academic_year or "2nd Year"
        blind_student.semester = blind_student.semester or "Semester 3"
        db.commit()

    # 4. Low-vision student
    lowvision_student = db.query(User).filter(User.email == "lowvision.student@examora.edu").first()
    if not lowvision_student:
        lowvision_student = User(
            email="lowvision.student@examora.edu",
            full_name="Elena Rostova",
            hashed_password=get_password_hash("Student@123456"),
            role=UserRole.STUDENT,
            is_active=True,
            enrolled_courses=["Computer Science", "Physics"],
            academic_year="2nd Year",
            semester="Semester 3"
        )
        db.add(lowvision_student)
        db.commit()
        db.refresh(lowvision_student)

        profile_lowvision = AccessibilityProfile(
            user_id=lowvision_student.id,
            category=AccessibilityCategory.LOW_VISION,
            font_size="x-large",
            font_spacing="relaxed",
            theme="yellow-black",
            zoom_level=1.25,
            high_contrast=True,
            screen_reader_opt=False,
            keyboard_nav_opt=True,
            reading_ruler=True,
            timer_announcement=True,
            timer_interval_minutes=5
        )
        db.add(profile_lowvision)
        db.commit()
    elif not lowvision_student.enrolled_courses:
        lowvision_student.enrolled_courses = ["Computer Science", "Physics"]
        lowvision_student.academic_year = lowvision_student.academic_year or "2nd Year"
        lowvision_student.semester = lowvision_student.semester or "Semester 3"
        db.commit()

    # 5. Color-blind student
    colorblind_student = db.query(User).filter(User.email == "colorblind.student@examora.edu").first()
    if not colorblind_student:
        colorblind_student = User(
            email="colorblind.student@examora.edu",
            full_name="David Chen",
            hashed_password=get_password_hash("Student@123456"),
            role=UserRole.STUDENT,
            is_active=True,
            enrolled_courses=["Computer Science", "Physics"],
            academic_year="2nd Year",
            semester="Semester 3"
        )
        db.add(colorblind_student)
        db.commit()
        db.refresh(colorblind_student)

        profile_colorblind = AccessibilityProfile(
            user_id=colorblind_student.id,
            category=AccessibilityCategory.COLOR_BLIND,
            font_size="normal",
            theme="light",
            color_blindness_type="deuteranopia",
            timer_announcement=True
        )
        db.add(profile_colorblind)
        db.commit()
    elif not colorblind_student.enrolled_courses:
        colorblind_student.enrolled_courses = ["Computer Science", "Physics"]
        colorblind_student.academic_year = colorblind_student.academic_year or "2nd Year"
        colorblind_student.semester = colorblind_student.semester or "Semester 3"
        db.commit()

    # 6. Sample Examination: CS301 (Accessible Computer Science)
    sample_exam = db.query(Exam).filter(Exam.title == "CS301: Accessible Algorithms & Data Structures").first()
    if not sample_exam:
        sample_exam = Exam(
            title="CS301: Accessible Algorithms & Data Structures",
            subject="Computer Science",
            description="Comprehensive mid-term evaluation covering search trees, asymptotic complexity, sorting algorithms, and graph theory.",
            faculty_id=faculty.id,
            duration_minutes=45,
            total_marks=25.0,
            passing_marks=10.0,
            status=ExamStatus.PUBLISHED,
            accessibility_score=100.0,
            last_validated_at=datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None),
            start_time=datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None) - datetime.timedelta(hours=1),
            end_time=datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None) + datetime.timedelta(days=7)
        )
        db.add(sample_exam)
        db.commit()
        db.refresh(sample_exam)

        q1 = Question(
            exam_id=sample_exam.id,
            question_number=1,
            question_text="What is the worst-case time complexity of searching an element in an unbalanced Binary Search Tree (BST) with n nodes?",
            question_type=QuestionType.MCQ,
            marks=2.0,
            latex_content="O(n)",
            page_number=1,
            correct_answer="B"
        )
        db.add(q1)
        db.commit()
        db.refresh(q1)

        db.add_all([
            QuestionOption(question_id=q1.id, option_label="A", option_text="O(\\log n)", is_correct=False),
            QuestionOption(question_id=q1.id, option_label="B", option_text="O(n)", is_correct=True),
            QuestionOption(question_id=q1.id, option_label="C", option_text="O(n \\log n)", is_correct=False),
            QuestionOption(question_id=q1.id, option_label="D", option_text="O(1)", is_correct=False),
        ])

        q2 = Question(
            exam_id=sample_exam.id,
            question_number=2,
            question_text="Solve the recurrence relation using the Master Theorem and state the asymptotic bound:",
            question_type=QuestionType.MATHEMATICAL,
            marks=5.0,
            latex_content="T(n) = 2T\\left(\\frac{n}{2}\\right) + O(n)",
            explanation="Requires applying Case 2 of Master Theorem yielding Theta(n log n).",
            page_number=1
        )
        db.add(q2)

        q3 = Question(
            exam_id=sample_exam.id,
            question_number=3,
            question_text="Explain the working principle of Dijkstra's Single Source Shortest Path algorithm and explain how a min-heap priority queue improves its asymptotic runtime.",
            question_type=QuestionType.DESCRIPTIVE,
            marks=8.0,
            page_number=1
        )
        db.add(q3)

        q4 = Question(
            exam_id=sample_exam.id,
            question_number=4,
            question_text="Write a Python function `def is_balanced(root):` that checks whether a given binary tree is height-balanced (where depth of subtrees never differs by more than 1).",
            question_type=QuestionType.PROGRAMMING,
            marks=10.0,
            page_number=2
        )
        db.add(q4)
        db.commit()

        # Real validation
        qs = [q1, q2, q3, q4]
        val_res = RuleBasedAccessibilityValidator.validate_exam(sample_exam, qs)
        sample_exam.accessibility_score = val_res["overall_score"]
        db.commit()

    # 7. Sample Examination: PHYS201 (Remediated Accessible Physics Examination)
    phys_exam = db.query(Exam).filter(Exam.title == "PHYS201: Modern Mechanics & Field Theory").first()
    if not phys_exam:
        phys_exam = Exam(
            title="PHYS201: Modern Mechanics & Field Theory",
            subject="Physics",
            description="University evaluation covering particle kinematics, gravitational potential fields, and electromagnetic induction.",
            faculty_id=faculty.id,
            duration_minutes=60,
            total_marks=30.0,
            passing_marks=12.0,
            status=ExamStatus.PUBLISHED,
            accessibility_score=100.0,
            last_validated_at=datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None),
            start_time=datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None) - datetime.timedelta(hours=1),
            end_time=datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None) + datetime.timedelta(days=7)
        )
        db.add(phys_exam)
        db.commit()
        db.refresh(phys_exam)

        pq1 = Question(
            exam_id=phys_exam.id,
            question_number=1,
            question_text="Observe the bubble chamber particle collision micrograph and estimate particle momentum:",
            question_type=QuestionType.IMAGE,
            marks=6.0,
            image_url="https://images.unsplash.com/photo-1635070041078-e363dbe005cb?w=600",
            image_alt_text="Micrograph of subatomic particle tracks in a bubble chamber curving clockwise under a perpendicular magnetic field.",
            page_number=1
        )
        db.add(pq1)
        db.commit()
        db.refresh(pq1)

        pq2 = Question(
            exam_id=phys_exam.id,
            question_number=2,
            question_text="Calculate the gravitational potential energy of a satellite orbiting Earth at distance r:",
            question_type=QuestionType.MATHEMATICAL,
            marks=6.0,
            latex_content="U(r) = - \\frac{G M m}{r}",
            page_number=1
        )
        db.add(pq2)

        pq3 = Question(
            exam_id=phys_exam.id,
            question_number=3,
            question_text="Analyze the experimental measurements in the motion table below and compute average acceleration:",
            question_type=QuestionType.DESCRIPTIVE,
            marks=8.0,
            table_data={
                "has_header_row": True,
                "headers": ["Time (s)", "Displacement (m)", "Velocity (m/s)"],
                "rows": [["0.0", "0.0", "0.0"], ["1.0", "4.9", "9.8"], ["2.0", "19.6", "19.6"]]
            },
            page_number=1
        )
        db.add(pq3)

        pq4 = Question(
            exam_id=phys_exam.id,
            question_number=4,
            question_text="Look at the schematic and select Option A (marked with solid line and circle) that represents isothermal expansion:",
            question_type=QuestionType.MCQ,
            marks=10.0,
            page_number=2,
            correct_answer="A"
        )
        db.add(pq4)
        db.commit()
        db.refresh(pq4)

        db.add_all([
            QuestionOption(question_id=pq4.id, option_label="A", option_text="Option A (solid line with circle markers): Isothermal expansion", is_correct=True),
            QuestionOption(question_id=pq4.id, option_label="B", option_text="Option B (dashed line with square markers): Adiabatic expansion", is_correct=False),
        ])
        db.commit()

        # Real validation
        pqs = [pq1, pq2, pq3, pq4]
        pval_res = RuleBasedAccessibilityValidator.validate_exam(phys_exam, pqs)
        phys_exam.accessibility_score = pval_res["overall_score"]
        db.commit()

    print("Examora database initialized and seeded successfully.")


if __name__ == "__main__":
    db = SessionLocal()
    try:
        init_db(db)
    finally:
        db.close()

