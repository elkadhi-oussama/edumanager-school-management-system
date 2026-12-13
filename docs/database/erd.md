# Database Schema & ERD Reference

The PostgreSQL schema in `prisma/schema.prisma` separates authentication identities from person profiles and isolates academic history per `AcademicYear`:

- **Identity & RBAC:** `users`, `roles`, `permissions`, `user_roles`, `role_permissions`, `user_permissions`, `user_sessions`, `password_reset_tokens`, `audit_logs`
- **School & Academics:** `school_settings`, `academic_years`, `education_cycles`, `grade_levels`, `classrooms`, `classes`, `subjects`, `class_subjects`, `enrollments`, `teacher_assignments`
- **People:** `students`, `parents`, `student_parents`, `teachers`, `staff`
- **Academic Operations:** `attendances`, `attendance_justifications`, `grading_schemes`, `grading_components`, `exam_types`, `exams`, `grades`, `report_cards`, `timetable_slots`, `timetable_entries`
- **E-Learning:** `courses`, `course_enrollments`, `course_sections`, `lessons`, `lesson_attachments`, `assignments`, `assignment_submissions`, `quizzes`, `quiz_questions`, `quiz_options`, `quiz_attempts`, `quiz_answers`, `learning_progress`
- **Finance:** `fee_types`, `discounts`, `scholarships`, `invoices`, `invoice_items`, `payments`, `payment_transactions`, `payment_receipts`
- **Transport & GPS:** `vehicles`, `vehicle_documents`, `drivers`, `transport_routes`, `route_stops`, `student_transport`, `transport_trips`, `trip_stops`, `trip_attendance`, `vehicle_locations`, `vehicle_maintenance`
- **Library, Cafeteria, Discipline, Communication:** `book_categories`, `books`, `book_copies`, `book_loans`, `loan_history`, `library_fines`, `meals`, `menus`, `menu_items`, `cafeteria_orders`, `cafeteria_order_items`, `cafeteria_subscriptions`, `cafeteria_inventory`, `cafeteria_stock_movements`, `dietary_requirements`, `incident_categories`, `discipline_incidents`, `discipline_actions`, `discipline_notes`, `parent_responses`, `announcements`, `notifications`, `messages`, `message_attachments`, `parent_requests`, `request_attachments`
