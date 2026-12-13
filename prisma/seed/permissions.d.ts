export declare const PERMISSIONS_CATALOG: readonly [{
    readonly code: "users.read";
    readonly module: "users";
    readonly description: "View user accounts";
}, {
    readonly code: "users.manage";
    readonly module: "users";
    readonly description: "Create, update, deactivate users and assign permissions";
}, {
    readonly code: "roles.manage";
    readonly module: "roles";
    readonly description: "Manage roles and permission matrices";
}, {
    readonly code: "settings.read";
    readonly module: "settings";
    readonly description: "View school settings";
}, {
    readonly code: "settings.manage";
    readonly module: "settings";
    readonly description: "Update school settings";
}, {
    readonly code: "audit.read";
    readonly module: "audit";
    readonly description: "View system audit logs";
}, {
    readonly code: "students.read";
    readonly module: "students";
    readonly description: "View student profiles";
}, {
    readonly code: "students.create";
    readonly module: "students";
    readonly description: "Register new students";
}, {
    readonly code: "students.update";
    readonly module: "students";
    readonly description: "Update student profiles and enrollments";
}, {
    readonly code: "parents.read";
    readonly module: "parents";
    readonly description: "View parent profiles";
}, {
    readonly code: "parents.manage";
    readonly module: "parents";
    readonly description: "Create/update parents and link children";
}, {
    readonly code: "teachers.read";
    readonly module: "teachers";
    readonly description: "View teachers";
}, {
    readonly code: "teachers.manage";
    readonly module: "teachers";
    readonly description: "Create/update teachers and assignments";
}, {
    readonly code: "staff.read";
    readonly module: "staff";
    readonly description: "View staff accounts";
}, {
    readonly code: "staff.manage";
    readonly module: "staff";
    readonly description: "Create/update staff accounts";
}, {
    readonly code: "academics.read";
    readonly module: "academics";
    readonly description: "View academic years, cycles, levels, classes, subjects";
}, {
    readonly code: "academics.manage";
    readonly module: "academics";
    readonly description: "Manage academic years, cycles, levels, classes, subjects";
}, {
    readonly code: "timetable.read";
    readonly module: "timetable";
    readonly description: "View timetables";
}, {
    readonly code: "timetable.manage";
    readonly module: "timetable";
    readonly description: "Manage timetable slots and entries";
}, {
    readonly code: "attendance.read";
    readonly module: "attendance";
    readonly description: "View attendance records";
}, {
    readonly code: "attendance.record";
    readonly module: "attendance";
    readonly description: "Record daily or session attendance";
}, {
    readonly code: "attendance.justify";
    readonly module: "attendance";
    readonly description: "Submit absence justifications";
}, {
    readonly code: "attendance.review";
    readonly module: "attendance";
    readonly description: "Approve or reject absence justifications";
}, {
    readonly code: "exams.read";
    readonly module: "exams";
    readonly description: "View exams";
}, {
    readonly code: "exams.manage";
    readonly module: "exams";
    readonly description: "Create and manage exams";
}, {
    readonly code: "grades.read";
    readonly module: "grades";
    readonly description: "View grades and report cards";
}, {
    readonly code: "grades.create";
    readonly module: "grades";
    readonly description: "Enter draft grades";
}, {
    readonly code: "grades.publish";
    readonly module: "grades";
    readonly description: "Publish grades and modify published grades";
}, {
    readonly code: "grading.configure";
    readonly module: "grades";
    readonly description: "Configure grading schemes and components";
}, {
    readonly code: "finance.read";
    readonly module: "finance";
    readonly description: "View invoices, payments, and balances";
}, {
    readonly code: "finance.create_invoice";
    readonly module: "finance";
    readonly description: "Create and issue invoices";
}, {
    readonly code: "finance.record_payment";
    readonly module: "finance";
    readonly description: "Record cash/bank/check payments";
}, {
    readonly code: "finance.pay_online";
    readonly module: "finance";
    readonly description: "Initiate online invoice payment";
}, {
    readonly code: "finance.manage_fees";
    readonly module: "finance";
    readonly description: "Manage fee types, discounts, scholarships";
}, {
    readonly code: "transport.read";
    readonly module: "transport";
    readonly description: "View routes, stops, and student transport info";
}, {
    readonly code: "transport.manage";
    readonly module: "transport";
    readonly description: "Manage vehicles, drivers, routes, stops, subscriptions, maintenance";
}, {
    readonly code: "transport.trip_update";
    readonly module: "transport";
    readonly description: "Start/end trips, mark boarding attendance, send GPS pings";
}, {
    readonly code: "transport.track";
    readonly module: "transport";
    readonly description: "View live bus GPS locations during active trips";
}, {
    readonly code: "library.read";
    readonly module: "library";
    readonly description: "Search and view library catalog";
}, {
    readonly code: "library.manage";
    readonly module: "library";
    readonly description: "Manage books, categories, copies, and fines";
}, {
    readonly code: "library.borrow";
    readonly module: "library";
    readonly description: "Issue and return book loans";
}, {
    readonly code: "cafeteria.read";
    readonly module: "cafeteria";
    readonly description: "View weekly menus and meal prices";
}, {
    readonly code: "cafeteria.order";
    readonly module: "cafeteria";
    readonly description: "Order meals for students";
}, {
    readonly code: "cafeteria.manage";
    readonly module: "cafeteria";
    readonly description: "Manage menus, meals, orders, subscriptions, and inventory";
}, {
    readonly code: "cafeteria.dietary_read";
    readonly module: "cafeteria";
    readonly description: "View restricted student dietary & allergy requirements";
}, {
    readonly code: "discipline.read";
    readonly module: "discipline";
    readonly description: "View authorized discipline records";
}, {
    readonly code: "discipline.create";
    readonly module: "discipline";
    readonly description: "Log behavioral incidents";
}, {
    readonly code: "discipline.manage";
    readonly module: "discipline";
    readonly description: "Manage actions, internal notes, and resolve incidents";
}, {
    readonly code: "discipline.respond";
    readonly module: "discipline";
    readonly description: "Submit parent response to notified incident";
}, {
    readonly code: "elearning.read";
    readonly module: "elearning";
    readonly description: "View assigned courses, lessons, assignments, quizzes";
}, {
    readonly code: "elearning.manage";
    readonly module: "elearning";
    readonly description: "Create courses, sections, lessons, assignments, quizzes and grade work";
}, {
    readonly code: "elearning.submit";
    readonly module: "elearning";
    readonly description: "Submit assignments, attempt quizzes, track progress";
}, {
    readonly code: "communication.read";
    readonly module: "communication";
    readonly description: "View announcements, messages, and notifications";
}, {
    readonly code: "communication.send";
    readonly module: "communication";
    readonly description: "Send messages and announcements";
}, {
    readonly code: "requests.submit";
    readonly module: "communication";
    readonly description: "Submit parent requests to administration";
}, {
    readonly code: "requests.manage";
    readonly module: "communication";
    readonly description: "Review and resolve parent requests";
}, {
    readonly code: "reports.read";
    readonly module: "reports";
    readonly description: "View analytics and generate reports";
}];
export declare const ROLE_PERMISSIONS_MAP: Record<string, string[]>;
export declare const STAFF_DEPARTMENT_PERMISSIONS: Record<string, string[]>;
