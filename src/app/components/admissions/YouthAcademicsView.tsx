import React, { useEffect, useState } from "react";
import {
  BookOpen,
  ClipboardList,
  GraduationCap,
} from "@/app/lib/lucide-icons";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { TimeInput } from "../ui/time-input";
import { toast } from "sonner@2.0.3";
import { YouthHomeworkView } from "./YouthHomeworkView";
import { YouthGradesView } from "./YouthGradesView";
import { YouthReportCardView } from "./YouthReportCardView";
import {
  EMPTY_SCHOOL_TRANSPORTATION,
  saveSchoolTransportation,
  useYouthSchoolTransportation,
  type SchoolTransportationDetails,
} from "../../data/youthSchoolTransportationStore";

// ─── Types ────────────────────────────────────────────────────────────────────

interface AcademicTerm {
  id: number;
  school: string;
  term: string;
  startDate: string;
  endDate: string;
}

interface AssignedCourse {
  id: number;
  termId: number;
  courseName: string;
  subject: string;
}

interface AvailableCourse {
  id: number;
  courseName: string;
  subject: string;
}

// ─── Mock Data ────────────────────────────────────────────────────────────────

const ACADEMIC_TERMS: AcademicTerm[] = [
  {
    id: 1,
    school: "Lincoln High School",
    term: "2024-2025 School Year - Semester 1",
    startDate: "08/26/2024",
    endDate: "01/17/2025",
  },
  {
    id: 2,
    school: "Lincoln High School",
    term: "2024-2025 School Year - Semester 2",
    startDate: "01/21/2025",
    endDate: "05/30/2025",
  },
  {
    id: 3,
    school: "XXXX University",
    term: "2023-2024 School Year - Semester 2",
    startDate: "01/22/2024",
    endDate: "05/10/2024",
  },
  // Current term (US 20232), so School Transportation Details can be demoed.
  {
    id: 4,
    school: "Lincoln High School",
    term: "2026-2027 School Year - Semester 1",
    startDate: "08/24/2026",
    endDate: "01/15/2027",
  },
];

const INITIAL_ASSIGNED: AssignedCourse[] = [
  {
    id: 1,
    termId: 1,
    courseName: "English I",
    subject: "English Language Arts",
  },
  {
    id: 2,
    termId: 1,
    courseName: "Algebra I",
    subject: "Mathematics",
  },
  {
    id: 3,
    termId: 1,
    courseName: "Biology",
    subject: "Science",
  },
  {
    id: 4,
    termId: 2,
    courseName: "Art 120: Figures and Shapes",
    subject: "Fine Arts",
  },
  {
    id: 5,
    termId: 2,
    courseName: "English II",
    subject: "English Language Arts",
  },
];

const AVAILABLE_COURSES: AvailableCourse[] = [
  { id: 10, courseName: "Algebra I", subject: "Mathematics" },
  { id: 11, courseName: "Algebra II", subject: "Mathematics" },
  { id: 12, courseName: "Biology", subject: "Science" },
  { id: 13, courseName: "Chemistry", subject: "Science" },
  {
    id: 14,
    courseName: "English I",
    subject: "English Language Arts",
  },
  {
    id: 15,
    courseName: "English II",
    subject: "English Language Arts",
  },
  {
    id: 16,
    courseName: "Art 120: Figures and Shapes",
    subject: "Fine Arts",
  },
  {
    id: 17,
    courseName: "Art 200: Painting",
    subject: "Fine Arts",
  },
  {
    id: 18,
    courseName: "U.S. History",
    subject: "Social Studies",
  },
  {
    id: 19,
    courseName: "World Geography",
    subject: "Social Studies",
  },
  {
    id: 20,
    courseName: "Physical Education",
    subject: "Health & PE",
  },
  {
    id: 21,
    courseName: "Computer Science I",
    subject: "Technology",
  },
];

// ─── Assign Courses Modal ─────────────────────────────────────────────────────

interface AssignCoursesModalProps {
  open: boolean;
  onClose: () => void;
  selectedTerm: AcademicTerm | null;
  assignedCourses: AssignedCourse[];
  onAssign: (courses: AvailableCourse[]) => void;
}

function AssignCoursesModal({
  open,
  onClose,
  selectedTerm,
  assignedCourses,
  onAssign,
}: AssignCoursesModalProps) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<number>>(
    new Set(),
  );
  const [validationError, setValidationError] = useState("");

  const assignedIds = new Set(
    assignedCourses
      .filter((c) => c.termId === selectedTerm?.id)
      .map((c) => c.courseName),
  );

  const filtered = AVAILABLE_COURSES.filter(
    (c) =>
      c.courseName
        .toLowerCase()
        .includes(search.toLowerCase()) ||
      c.subject.toLowerCase().includes(search.toLowerCase()),
  );

  const unassigned = filtered.filter(
    (c) => !assignedIds.has(c.courseName),
  );
  const alreadyAssigned = filtered.filter((c) =>
    assignedIds.has(c.courseName),
  );

  const allUnassignedIds = unassigned.map((c) => c.id);
  const allSelected =
    allUnassignedIds.length > 0 &&
    allUnassignedIds.every((id) => selected.has(id));

  function toggleAll() {
    if (allSelected) {
      setSelected((prev) => {
        const next = new Set(prev);
        allUnassignedIds.forEach((id) => next.delete(id));
        return next;
      });
    } else {
      setSelected((prev) => {
        const next = new Set(prev);
        allUnassignedIds.forEach((id) => next.add(id));
        return next;
      });
    }
  }

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setValidationError("");
  }

  function handleAssign() {
    if (selected.size === 0) {
      setValidationError(
        "Select at least one course to assign.",
      );
      return;
    }
    const toAssign = AVAILABLE_COURSES.filter((c) =>
      selected.has(c.id),
    );
    onAssign(toAssign);
    setSelected(new Set());
    setSearch("");
    setValidationError("");
    onClose();
  }

  function handleClose() {
    setSelected(new Set());
    setSearch("");
    setValidationError("");
    onClose();
  }

  const count = selected.size;

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => !v && handleClose()}
    >
      <DialogContent
        className="max-w-2xl max-h-[90vh] flex flex-col p-0 gap-0"
        style={{
          backgroundColor:
            "var(--slds-g-color-background-base)",
          borderColor: "var(--slds-g-color-border-base-1)",
        }}
      >
        {/* Header */}
        <div
          className="px-5 py-4 flex-shrink-0"
          style={{
            borderBottom:
              "1px solid var(--slds-g-color-border-base-1)",
          }}
        >
          <DialogHeader>
            <DialogTitle
              className="slds-page-header-title text-[16px] font-semibold"
              style={{
                color: "var(--slds-g-color-text-default)",
              }}
            >
              Assign Courses
            </DialogTitle>
          </DialogHeader>
          {selectedTerm && (
            <div className="mt-2">
              <span
                className="slds-form-label"
                style={{
                  color: "var(--slds-g-color-text-weak)",
                }}
              >
                ACADEMIC TERM
              </span>
              <p
                className="slds-text-4 mt-0.5"
                style={{
                  color: "var(--slds-g-color-text-default)",
                }}
              >
                {selectedTerm.term}
              </p>
            </div>
          )}
        </div>

        {/* Search */}
        <div
          className="px-5 py-3 flex-shrink-0"
          style={{
            borderBottom:
              "1px solid var(--slds-g-color-border-base-1)",
          }}
        >
          <input
            type="text"
            placeholder="Search courses..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-9 px-3 rounded slds-text-4 focus:outline-none"
            style={{
              border:
                "1px solid var(--slds-g-color-border-base-1)",
              backgroundColor:
                "var(--slds-g-color-background-base)",
              color: "var(--slds-g-color-text-default)",
            }}
          />
        </div>

        {/* Course list */}
        <div className="flex-1 overflow-y-auto">
          <table className="w-full border-collapse">
            <thead
              style={{
                backgroundColor:
                  "var(--slds-g-color-background-alt)",
                position: "sticky",
                top: 0,
                zIndex: 1,
              }}
            >
              <tr>
                <th className="w-10 px-4 py-2 text-left">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleAll}
                    disabled={allUnassignedIds.length === 0}
                    aria-label="Select all courses"
                    className="w-4 h-4 rounded"
                    style={{ accentColor: "#145F33" }}
                  />
                </th>
                <th
                  className="px-3 py-2 text-left slds-form-label"
                  style={{
                    color: "var(--slds-g-color-text-weak)",
                  }}
                >
                  COURSE NAME
                </th>
                <th
                  className="px-3 py-2 text-left slds-form-label"
                  style={{
                    color: "var(--slds-g-color-text-weak)",
                  }}
                >
                  SUBJECT
                </th>
              </tr>
            </thead>
            <tbody>
              {unassigned.map((course) => (
                <tr
                  key={course.id}
                  className="cursor-pointer"
                  style={{
                    borderBottom:
                      "1px solid var(--slds-g-color-border-base-1)",
                  }}
                  onClick={() => toggle(course.id)}
                >
                  <td className="w-10 px-4 py-2.5">
                    <input
                      type="checkbox"
                      checked={selected.has(course.id)}
                      onChange={() => toggle(course.id)}
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`Select ${course.courseName}`}
                      className="w-4 h-4 rounded"
                      style={{ accentColor: "#145F33" }}
                    />
                  </td>
                  <td
                    className="px-3 py-2.5 slds-text-4"
                    style={{
                      color: "var(--slds-g-color-text-default)",
                    }}
                  >
                    {course.courseName}
                  </td>
                  <td
                    className="px-3 py-2.5 slds-text-4"
                    style={{
                      color: "var(--slds-g-color-text-weak)",
                    }}
                  >
                    {course.subject}
                  </td>
                </tr>
              ))}
              {alreadyAssigned.map((course) => (
                <tr
                  key={course.id}
                  style={{
                    borderBottom:
                      "1px solid var(--slds-g-color-border-base-1)",
                    backgroundColor:
                      "var(--slds-g-color-background-alt)",
                    opacity: 0.65,
                  }}
                >
                  <td className="w-10 px-4 py-2.5">
                    <input
                      type="checkbox"
                      checked
                      disabled
                      aria-label={`${course.courseName} already assigned`}
                      className="w-4 h-4 rounded"
                    />
                  </td>
                  <td
                    className="px-3 py-2.5 slds-text-4"
                    style={{
                      color: "var(--slds-g-color-text-default)",
                    }}
                  >
                    {course.courseName}
                  </td>
                  <td
                    className="px-3 py-2.5 slds-text-3"
                    style={{
                      color: "var(--slds-g-color-text-weak)",
                    }}
                  >
                    {course.subject}
                    <span
                      className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-medium"
                      style={{
                        backgroundColor: "#e8f5e9",
                        color: "#145F33",
                      }}
                    >
                      Already Assigned
                    </span>
                  </td>
                </tr>
              ))}
              {unassigned.length === 0 &&
                alreadyAssigned.length === 0 && (
                  <tr>
                    <td
                      colSpan={3}
                      className="px-4 py-8 text-center slds-text-4"
                      style={{
                        color: "var(--slds-g-color-text-weak)",
                      }}
                    >
                      No courses match your search.
                    </td>
                  </tr>
                )}
            </tbody>
          </table>
        </div>

        {/* Validation error */}
        {validationError && (
          <div
            className="px-5 py-2 flex-shrink-0"
            style={{
              borderTop:
                "1px solid var(--slds-g-color-border-base-1)",
            }}
          >
            <p
              className="slds-text-3 font-medium"
              style={{ color: "#c23934" }}
            >
              {validationError}
            </p>
          </div>
        )}

        {/* Footer */}
        <div
          className="px-5 py-3 flex items-center justify-end gap-3 flex-shrink-0"
          style={{
            borderTop:
              "1px solid var(--slds-g-color-border-base-1)",
          }}
        >
          <Button
            variant="outline"
            className="h-9 rounded-full slds-text-4 shadow-none"
            style={{
              border:
                "1px solid var(--slds-g-color-border-base-1)",
              backgroundColor:
                "var(--slds-g-color-background-base)",
              color: "var(--slds-g-color-text-default)",
            }}
            onClick={handleClose}
          >
            Cancel
          </Button>
          <Button
            className="h-9 rounded-full slds-text-4 text-white shadow-none"
            style={{ backgroundColor: "#145F33" }}
            onMouseEnter={(e) =>
              (e.currentTarget.style.backgroundColor =
                "#0e4524")
            }
            onMouseLeave={(e) =>
              (e.currentTarget.style.backgroundColor =
                "#145F33")
            }
            onClick={handleAssign}
          >
            {count > 0
              ? `Assign Courses (${count})`
              : "Assign Courses"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Select Academic Terms Modal (US 20232) ──────────────────────────────────
// Same structure and styling as AssignCoursesModal.

interface SelectTermsModalProps {
  open: boolean;
  onClose: () => void;
  visibleTermIds: Set<number>;
  onApply: (termIds: Set<number>) => void;
}

function SelectTermsModal({
  open,
  onClose,
  visibleTermIds,
  onApply,
}: SelectTermsModalProps) {
  const [selected, setSelected] = useState<Set<number>>(
    new Set(visibleTermIds),
  );

  // Each open starts from the terms currently shown; Cancel discards edits.
  useEffect(() => {
    if (open) setSelected(new Set(visibleTermIds));
  }, [open, visibleTermIds]);

  const allIds = ACADEMIC_TERMS.map((t) => t.id);
  const allSelected =
    allIds.length > 0 && allIds.every((id) => selected.has(id));

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(allIds));
  }

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleApply() {
    onApply(new Set(selected));
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        className="max-w-2xl max-h-[90vh] flex flex-col p-0 gap-0"
        style={{
          backgroundColor:
            "var(--slds-g-color-background-base)",
          borderColor: "var(--slds-g-color-border-base-1)",
        }}
      >
        {/* Header */}
        <div
          className="px-5 py-4 flex-shrink-0"
          style={{
            borderBottom:
              "1px solid var(--slds-g-color-border-base-1)",
          }}
        >
          <DialogHeader>
            <DialogTitle
              className="slds-page-header-title text-[16px] font-semibold"
              style={{
                color: "var(--slds-g-color-text-default)",
              }}
            >
              Select Academic Terms
            </DialogTitle>
          </DialogHeader>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          <p
            className="slds-text-3"
            style={{ color: "var(--slds-g-color-text-weak)" }}
          >
            Choose which academic terms should appear in the
            Academic Terms table.
          </p>
          <div
            className="overflow-hidden"
            style={{
              border:
                "1px solid var(--slds-g-color-border-base-1)",
              borderRadius: "var(--slds-c-card-radius-border)",
            }}
          >
            <table className="w-full border-collapse">
              <thead
                style={{
                  backgroundColor:
                    "var(--slds-g-color-background-alt)",
                }}
              >
                <tr>
                  <th className="w-10 px-4 py-2 text-left">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAll}
                      disabled={allIds.length === 0}
                      aria-label="Select all academic terms"
                      className="w-4 h-4 rounded"
                      style={{ accentColor: "#145F33" }}
                    />
                  </th>
                  <th
                    className="px-3 py-2 text-left slds-form-label"
                    style={{
                      color: "var(--slds-g-color-text-weak)",
                    }}
                  >
                    SCHOOL
                  </th>
                  <th
                    className="px-3 py-2 text-left slds-form-label"
                    style={{
                      color: "var(--slds-g-color-text-weak)",
                    }}
                  >
                    TERM
                  </th>
                </tr>
              </thead>
              <tbody>
                {ACADEMIC_TERMS.map((term) => (
                  <tr
                    key={term.id}
                    className="cursor-pointer"
                    style={{
                      borderTop:
                        "1px solid var(--slds-g-color-border-base-1)",
                    }}
                    onClick={() => toggle(term.id)}
                  >
                    <td className="w-10 px-4 py-2.5">
                      <input
                        type="checkbox"
                        checked={selected.has(term.id)}
                        onChange={() => toggle(term.id)}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`Select ${term.term}`}
                        className="w-4 h-4 rounded"
                        style={{ accentColor: "#145F33" }}
                      />
                    </td>
                    <td
                      className="px-3 py-2.5 slds-text-4"
                      style={{
                        color: "var(--slds-g-color-text-default)",
                      }}
                    >
                      {term.school}
                    </td>
                    <td
                      className="px-3 py-2.5 slds-text-4"
                      style={{
                        color: "var(--slds-g-color-text-default)",
                      }}
                    >
                      {term.term}
                    </td>
                  </tr>
                ))}
                {ACADEMIC_TERMS.length === 0 && (
                  <tr
                    style={{
                      borderTop:
                        "1px solid var(--slds-g-color-border-base-1)",
                    }}
                  >
                    <td
                      colSpan={3}
                      className="px-4 py-8 text-center slds-text-4"
                      style={{
                        color: "var(--slds-g-color-text-weak)",
                      }}
                    >
                      No academic terms found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div
          className="px-5 py-3 flex items-center justify-end gap-3 flex-shrink-0"
          style={{
            borderTop:
              "1px solid var(--slds-g-color-border-base-1)",
          }}
        >
          <Button
            variant="outline"
            className="h-9 rounded-full slds-text-4 shadow-none"
            style={{
              border:
                "1px solid var(--slds-g-color-border-base-1)",
              backgroundColor:
                "var(--slds-g-color-background-base)",
              color: "var(--slds-g-color-text-default)",
            }}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            className="h-9 rounded-full slds-text-4 text-white shadow-none"
            style={{ backgroundColor: "#145F33" }}
            onMouseEnter={(e) =>
              (e.currentTarget.style.backgroundColor =
                "#0e4524")
            }
            onMouseLeave={(e) =>
              (e.currentTarget.style.backgroundColor =
                "#145F33")
            }
            onClick={handleApply}
          >
            Apply
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── School Transportation Details (US 20232) ───────────────────────────────

/** "h:mm AM/PM" (TimeInput's emitted format) → minutes since midnight. */
function timeToMinutes(time: string): number | null {
  const m = time.match(/^(\d{1,2}):(\d{2}) (AM|PM)$/);
  if (!m) return null;
  const h = (Number(m[1]) % 12) + (m[3] === "PM" ? 12 : 0);
  return h * 60 + Number(m[2]);
}

function sameTransportation(
  a: SchoolTransportationDetails,
  b: SchoolTransportationDetails,
): boolean {
  return (
    a.departureTime === b.departureTime &&
    a.returnTime === b.returnTime &&
    a.transportationType === b.transportationType &&
    a.transportationNotes === b.transportationNotes
  );
}

// ─── Grade Assignment & Matriculation ────────────────────────────────────────

const GRAM_ACADEMIC_LEVELS = [
  "Grade 17 (graduate/advanced degree)",
  "Grade 18 (graduate/advanced degree)",
  "Grade 19 (graduate/advanced degree)",
];
const GRAM_STATUS_VALUES = [
  "Passed", "Not Passed", "In Progress", "Withdrawn",
  "PSO - Adequate Progress", "PSO - Inadequate Progress",
];
const GRAM_GRADUATED_VALUES = ["Yes", "No"];
const GRAM_MATRICULATION_VALUES = [
  "Post Secondary", "High School Diploma", "GED",
  "Certificate Program", "Vocational Training", "None",
];
const GRAM_POST_SECONDARY_VALUES = [
  "College", "Internship", "Technical School", "Workforce",
];

interface GramData {
  academicLevel: string;
  status: string;
  graduated: string;
  matriculation: string;
  postSecondary: string;
  postSecondaryComments: string;
}

const GRAM_EMPTY: GramData = {
  academicLevel: "", status: "", graduated: "",
  matriculation: "", postSecondary: "", postSecondaryComments: "",
};

interface GradeAssignmentModalProps {
  open: boolean;
  term: AcademicTerm;
  savedData: GramData;
  onClose: () => void;
  onSave: (data: GramData) => void;
}

function GradeAssignmentModal({
  open, term, savedData, onClose, onSave,
}: GradeAssignmentModalProps) {
  const [academicLevel, setAcademicLevel] = useState(savedData.academicLevel);
  const [status, setStatus] = useState(savedData.status);
  const [graduated, setGraduated] = useState(savedData.graduated);
  const [matriculation, setMatriculation] = useState(savedData.matriculation);
  const [postSecondary, setPostSecondary] = useState(savedData.postSecondary);
  const [postSecondaryComments, setPostSecondaryComments] = useState(savedData.postSecondaryComments);
  const [dirty, setDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmMatricChange, setConfirmMatricChange] = useState<string | null>(null);

  const isPostSecondary = matriculation === "Post Secondary";

  function mark() { setDirty(true); }

  function handleMatricChange(val: string) {
    if (matriculation === "Post Secondary" && val !== "Post Secondary" && (postSecondary || postSecondaryComments)) {
      setConfirmMatricChange(val);
    } else {
      applyMatricChange(val);
    }
  }

  function applyMatricChange(val: string) {
    setMatriculation(val);
    if (val !== "Post Secondary") {
      setPostSecondary("");
      setPostSecondaryComments("");
    }
    mark();
    setConfirmMatricChange(null);
  }

  function handleClose() {
    if (dirty) { setConfirmDiscard(true); } else { onClose(); }
  }

  function handleSave() {
    onSave({
      academicLevel, status, graduated, matriculation,
      postSecondary: isPostSecondary ? postSecondary : "",
      postSecondaryComments: isPostSecondary ? postSecondaryComments : "",
    });
    onClose();
    toast.success("Grade Assignment & Matriculation saved.");
  }

  const selectStyle = (disabled = false): React.CSSProperties => ({
    border: "1px solid var(--slds-g-color-border-base-1)",
    backgroundColor: disabled ? "var(--slds-g-color-background-alt)" : "var(--slds-g-color-background-base)",
    color: "var(--slds-g-color-text-default)",
    opacity: disabled ? 0.6 : 1,
    backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23706e6b' stroke-width='2'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E")`,
    backgroundRepeat: "no-repeat",
    backgroundPosition: "right 10px center",
    paddingRight: "2rem",
  });

  return (
    <>
      <Dialog open={open && !confirmDiscard && !confirmMatricChange} onOpenChange={(v) => !v && handleClose()}>
        <DialogContent
          className="max-w-2xl max-h-[90vh] flex flex-col p-0 gap-0"
          style={{ backgroundColor: "var(--slds-g-color-background-base)", borderColor: "var(--slds-g-color-border-base-1)" }}
          onInteractOutside={(e) => e.preventDefault()}
        >
          {/* Header */}
          <div className="px-5 py-4 flex-shrink-0" style={{ borderBottom: "1px solid var(--slds-g-color-border-base-1)" }}>
            <DialogHeader>
              <DialogTitle className="text-[16px] font-semibold" style={{ color: "var(--slds-g-color-text-default)" }}>
                Grade Assignment &amp; Matriculation
              </DialogTitle>
            </DialogHeader>
            <p className="slds-text-3 mt-0.5" style={{ color: "var(--slds-g-color-text-weak)" }}>
              Maintain academic progression and matriculation details for the selected academic term.
            </p>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
            {/* Academic Term (read-only) */}
            <div>
              <span className="slds-form-label" style={{ color: "var(--slds-g-color-text-weak)" }}>ACADEMIC TERM</span>
              <p className="slds-text-4 mt-0.5 font-medium" style={{ color: "var(--slds-g-color-text-default)" }}>{term.term}</p>
            </div>

            {/* Row 1: Academic Level + Status */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="slds-form-label" style={{ color: "var(--slds-g-color-text-weak)" }}>ACADEMIC LEVEL</label>
                <select
                  value={academicLevel}
                  onChange={(e) => { setAcademicLevel(e.target.value); mark(); }}
                  className="w-full h-9 px-3 rounded slds-text-4 focus:outline-none appearance-none"
                  style={selectStyle()}
                >
                  <option value="">Select Academic Level</option>
                  {GRAM_ACADEMIC_LEVELS.map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="slds-form-label" style={{ color: "var(--slds-g-color-text-weak)" }}>STATUS</label>
                <select
                  value={status}
                  onChange={(e) => { setStatus(e.target.value); mark(); }}
                  className="w-full h-9 px-3 rounded slds-text-4 focus:outline-none appearance-none"
                  style={selectStyle()}
                >
                  <option value="">Select Status</option>
                  {GRAM_STATUS_VALUES.map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              </div>
            </div>

            {/* Row 2: Graduated + Matriculation */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="slds-form-label" style={{ color: "var(--slds-g-color-text-weak)" }}>GRADUATED</label>
                <select
                  value={graduated}
                  onChange={(e) => { setGraduated(e.target.value); mark(); }}
                  className="w-full h-9 px-3 rounded slds-text-4 focus:outline-none appearance-none"
                  style={selectStyle()}
                >
                  <option value="">Select</option>
                  {GRAM_GRADUATED_VALUES.map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="slds-form-label" style={{ color: "var(--slds-g-color-text-weak)" }}>MATRICULATION</label>
                <select
                  value={matriculation}
                  onChange={(e) => handleMatricChange(e.target.value)}
                  className="w-full h-9 px-3 rounded slds-text-4 focus:outline-none appearance-none"
                  style={selectStyle()}
                >
                  <option value="">Select Matriculation</option>
                  {GRAM_MATRICULATION_VALUES.map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              </div>
            </div>

            {/* Post Secondary */}
            <div className="space-y-1.5">
              <label className="slds-form-label" style={{ color: "var(--slds-g-color-text-weak)" }}>
                POST SECONDARY
                {!isPostSecondary && <span className="ml-2 slds-text-3" style={{ color: "var(--slds-g-color-text-weak)" }}>(enabled when Matriculation = Post Secondary)</span>}
              </label>
              <select
                value={postSecondary}
                onChange={(e) => { setPostSecondary(e.target.value); mark(); }}
                disabled={!isPostSecondary}
                className="w-full h-9 px-3 rounded slds-text-4 focus:outline-none appearance-none"
                style={selectStyle(!isPostSecondary)}
              >
                <option value="">Select Post Secondary</option>
                {GRAM_POST_SECONDARY_VALUES.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>

            {/* Post Secondary Comments */}
            <div className="space-y-1.5">
              <label className="slds-form-label" style={{ color: "var(--slds-g-color-text-weak)" }}>POST SECONDARY COMMENTS</label>
              <textarea
                value={postSecondaryComments}
                onChange={(e) => { setPostSecondaryComments(e.target.value); mark(); }}
                disabled={!isPostSecondary}
                placeholder={isPostSecondary ? "Enter post secondary comments" : ""}
                rows={3}
                className="w-full px-3 py-2 rounded slds-text-4 focus:outline-none resize-none"
                style={{
                  border: "1px solid var(--slds-g-color-border-base-1)",
                  backgroundColor: !isPostSecondary ? "var(--slds-g-color-background-alt)" : "var(--slds-g-color-background-base)",
                  color: "var(--slds-g-color-text-default)",
                  opacity: !isPostSecondary ? 0.6 : 1,
                }}
              />
            </div>
          </div>

          {/* Footer */}
          <div className="px-5 py-3 flex items-center justify-end gap-3 flex-shrink-0" style={{ borderTop: "1px solid var(--slds-g-color-border-base-1)" }}>
            <Button
              variant="outline"
              className="h-9 rounded-full slds-text-4 shadow-none"
              style={{ border: "1px solid var(--slds-g-color-border-base-1)", backgroundColor: "var(--slds-g-color-background-base)", color: "var(--slds-g-color-text-default)" }}
              onClick={handleClose}
            >
              Cancel
            </Button>
            <Button
              className="h-9 rounded-full slds-text-4 text-white shadow-none"
              style={{ backgroundColor: "#145F33" }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#0e4524")}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#145F33")}
              onClick={handleSave}
            >
              Save Changes
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Unsaved changes confirmation */}
      <Dialog open={confirmDiscard} onOpenChange={(v) => !v && setConfirmDiscard(false)}>
        <DialogContent className="max-w-sm p-0 gap-0" style={{ backgroundColor: "var(--slds-g-color-background-base)", borderColor: "var(--slds-g-color-border-base-1)" }}>
          <div className="px-5 py-4" style={{ borderBottom: "1px solid var(--slds-g-color-border-base-1)" }}>
            <DialogHeader>
              <DialogTitle className="text-[15px] font-semibold" style={{ color: "var(--slds-g-color-text-default)" }}>Discard unsaved changes?</DialogTitle>
            </DialogHeader>
            <p className="slds-text-4 mt-1" style={{ color: "var(--slds-g-color-text-weak)" }}>You have unsaved changes. Are you sure you want to leave?</p>
          </div>
          <div className="px-5 py-3 flex items-center justify-end gap-3">
            <Button variant="outline" className="h-9 rounded-full slds-text-4 shadow-none" style={{ border: "1px solid var(--slds-g-color-border-base-1)", backgroundColor: "var(--slds-g-color-background-base)", color: "var(--slds-g-color-text-default)" }} onClick={() => setConfirmDiscard(false)}>Keep Editing</Button>
            <Button className="h-9 rounded-full slds-text-4 text-white shadow-none" style={{ backgroundColor: "#c23934" }} onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#a52b27")} onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#c23934")} onClick={() => { setConfirmDiscard(false); onClose(); }}>Discard Changes</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Matriculation change confirmation */}
      <Dialog open={!!confirmMatricChange} onOpenChange={(v) => !v && setConfirmMatricChange(null)}>
        <DialogContent className="max-w-sm p-0 gap-0" style={{ backgroundColor: "var(--slds-g-color-background-base)", borderColor: "var(--slds-g-color-border-base-1)" }}>
          <div className="px-5 py-4" style={{ borderBottom: "1px solid var(--slds-g-color-border-base-1)" }}>
            <DialogHeader>
              <DialogTitle className="text-[15px] font-semibold" style={{ color: "var(--slds-g-color-text-default)" }}>Clear Post Secondary information?</DialogTitle>
            </DialogHeader>
            <p className="slds-text-4 mt-1" style={{ color: "var(--slds-g-color-text-weak)" }}>Changing Matriculation will clear the Post Secondary information you entered. Continue?</p>
          </div>
          <div className="px-5 py-3 flex items-center justify-end gap-3">
            <Button variant="outline" className="h-9 rounded-full slds-text-4 shadow-none" style={{ border: "1px solid var(--slds-g-color-border-base-1)", backgroundColor: "var(--slds-g-color-background-base)", color: "var(--slds-g-color-text-default)" }} onClick={() => setConfirmMatricChange(null)}>Keep Current Selection</Button>
            <Button className="h-9 rounded-full slds-text-4 text-white shadow-none" style={{ backgroundColor: "#145F33" }} onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#0e4524")} onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#145F33")} onClick={() => confirmMatricChange && applyMatricChange(confirmMatricChange)}>Continue</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

interface YouthAcademicsViewProps {
  /** Youth's stable Constituent ID. School Transportation Details are saved
   *  against it (per term); without it they stay in local state only. */
  constituentId?: number;
  /** Optional (US 20513, phones): view only — the transportation fields
   *  are disabled and Grade Assignment & Matriculation, Save and Assign
   *  Courses are hidden. */
  readOnly?: boolean;
}

export function YouthAcademicsView({
  constituentId,
  readOnly = false,
}: YouthAcademicsViewProps = {}) {
  // US 20513 (phones): view only — fields inside a disabled fieldset (the
  // US 20446 Attempt 1 pattern).
  const viewOnly = (fields: React.ReactNode) =>
    readOnly ? (
      <fieldset disabled className="min-w-0 space-y-4">
        {fields}
      </fieldset>
    ) : (
      fields
    );
  // Opening Academics selects the first term in the table by default.
  const [selectedTermId, setSelectedTermId] = useState<
    number | null
  >(() => ACADEMIC_TERMS[0]?.id ?? null);
  // Select Terms (US 20232): every term is shown until the user changes it.
  const [visibleTermIds, setVisibleTermIds] = useState<Set<number>>(
    () => new Set(ACADEMIC_TERMS.map((t) => t.id)),
  );
  const [selectTermsOpen, setSelectTermsOpen] = useState(false);
  // School Transportation Details (US 20232), per Youth + Academic Term.
  const storedTransportation =
    useYouthSchoolTransportation(constituentId);
  const [localTransportation, setLocalTransportation] = useState<
    Record<number, SchoolTransportationDetails>
  >({});
  // Starts from the default-selected term's saved details.
  const [transportationDraft, setTransportationDraft] =
    useState<SchoolTransportationDetails>(() =>
      selectedTermId !== null
        ? savedTransportationFor(selectedTermId)
        : EMPTY_SCHOOL_TRANSPORTATION,
    );
  // A term change waiting on the "Discard unsaved changes?" confirm.
  const [pendingTermChange, setPendingTermChange] = useState<{
    run: () => void;
  } | null>(null);
  const [assignedCourses, setAssignedCourses] =
    useState<AssignedCourse[]>(INITIAL_ASSIGNED);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [nextId, setNextId] = useState(100);
  const [homeworkCourse, setHomeworkCourse] =
    useState<AssignedCourse | null>(null);
  const [gradesCourse, setGradesCourse] =
    useState<AssignedCourse | null>(null);
  const [gramModalOpen, setGramModalOpen] = useState(false);
  const [gramDataByTerm, setGramDataByTerm] = useState<Record<number, GramData>>({});
  const [reportCardTerm, setReportCardTerm] = useState<AcademicTerm | null>(null);

  const selectedTerm =
    ACADEMIC_TERMS.find((t) => t.id === selectedTermId) ?? null;
  const termCourses = assignedCourses.filter(
    (c) => c.termId === selectedTermId,
  );
  const visibleTerms = ACADEMIC_TERMS.filter((t) =>
    visibleTermIds.has(t.id),
  );

  function savedTransportationFor(
    termId: number,
  ): SchoolTransportationDetails {
    if (constituentId === undefined)
      return localTransportation[termId] ?? EMPTY_SCHOOL_TRANSPORTATION;
    const r = storedTransportation[termId];
    return r
      ? {
          departureTime: r.departureTime,
          returnTime: r.returnTime,
          transportationType: r.transportationType,
          transportationNotes: r.transportationNotes,
        }
      : EMPTY_SCHOOL_TRANSPORTATION;
  }

  const transportationDirty =
    selectedTerm !== null &&
    !sameTransportation(
      transportationDraft,
      savedTransportationFor(selectedTerm.id),
    );
  const departureMinutes = timeToMinutes(
    transportationDraft.departureTime,
  );
  const returnMinutes = timeToMinutes(transportationDraft.returnTime);
  const returnTimeError =
    departureMinutes !== null &&
    returnMinutes !== null &&
    returnMinutes <= departureMinutes;

  /** Runs a change that leaves the current term, confirming first when its
   *  School Transportation Details have unsaved changes. */
  function guardTermChange(run: () => void) {
    if (transportationDirty) setPendingTermChange({ run });
    else run();
  }

  function selectTerm(termId: number) {
    if (termId === selectedTermId) return;
    guardTermChange(() => {
      setSelectedTermId(termId);
      setTransportationDraft(savedTransportationFor(termId));
    });
  }

  function applyVisibleTerms(termIds: Set<number>) {
    // With no term selected (or the selected one hidden), the first shown
    // term becomes the selection, as when Academics opens.
    if (selectedTermId === null || !termIds.has(selectedTermId)) {
      const firstId =
        ACADEMIC_TERMS.find((t) => termIds.has(t.id))?.id ?? null;
      guardTermChange(() => {
        setVisibleTermIds(termIds);
        setSelectedTermId(firstId);
        setTransportationDraft(
          firstId !== null
            ? savedTransportationFor(firstId)
            : EMPTY_SCHOOL_TRANSPORTATION,
        );
      });
    } else setVisibleTermIds(termIds);
  }

  function updateTransportation(
    field: keyof SchoolTransportationDetails,
    value: string,
  ) {
    setTransportationDraft((prev) => ({ ...prev, [field]: value }));
  }

  function handleSaveTransportation() {
    if (!selectedTerm || !transportationDirty || returnTimeError) return;
    const details: SchoolTransportationDetails = {
      departureTime: transportationDraft.departureTime,
      returnTime: transportationDraft.returnTime,
      transportationType: transportationDraft.transportationType.trim(),
      transportationNotes: transportationDraft.transportationNotes.trim(),
    };
    if (constituentId === undefined)
      setLocalTransportation((prev) => ({
        ...prev,
        [selectedTerm.id]: details,
      }));
    else
      saveSchoolTransportation(constituentId, {
        ...details,
        termId: selectedTerm.id,
        termStartDate: selectedTerm.startDate,
        termEndDate: selectedTerm.endDate,
      });
    setTransportationDraft(details);
    toast.success("School Transportation Details saved.");
  }

  function handleAssign(courses: AvailableCourse[]) {
    const newCourses: AssignedCourse[] = courses.map(
      (c, i) => ({
        id: nextId + i,
        termId: selectedTermId!,
        courseName: c.courseName,
        subject: c.subject,
      }),
    );
    setAssignedCourses((prev) => [...prev, ...newCourses]);
    setNextId((n) => n + courses.length);
    toast.success(
      `${courses.length} course${courses.length !== 1 ? "s" : ""} assigned successfully.`,
    );
  }

  function handleViewHomework(course: AssignedCourse) {
    setHomeworkCourse(course);
  }

  function handleViewGrades(course: AssignedCourse) {
    setGradesCourse(course);
  }

  // ── Homework navigation ────────────────────────────────────────────────────
  if (homeworkCourse && selectedTerm) {
    return (
      <YouthHomeworkView
        course={homeworkCourse}
        term={selectedTerm}
        onBack={() => setHomeworkCourse(null)}
      />
    );
  }

  // ── Grades navigation ──────────────────────────────────────────────────────
  if (gradesCourse && selectedTerm) {
    return (
      <YouthGradesView
        course={gradesCourse}
        term={selectedTerm}
        onBack={() => setGradesCourse(null)}
      />
    );
  }

  // ── Report Card navigation ─────────────────────────────────────────────────
  if (reportCardTerm) {
    return (
      <YouthReportCardView
        term={reportCardTerm}
        assignedCourses={assignedCourses.filter((c) => c.termId === reportCardTerm.id)}
        onBack={() => setReportCardTerm(null)}
      />
    );
  }

  return (
    <div className="space-y-5 w-full">
      {/* ── Academic Terms Card ── */}
      <div
        className="overflow-hidden w-full"
        style={{
          border: "1px solid var(--slds-g-color-border-base-1)",
          borderRadius: "var(--slds-c-card-radius-border)",
          backgroundColor:
            "var(--slds-g-color-background-base)",
        }}
      >
        {/* Card header */}
        <div
          className="px-4 py-3 flex items-center justify-between gap-4"
          style={{
            borderBottom:
              "1px solid var(--slds-g-color-border-base-1)",
            backgroundColor:
              "var(--slds-g-color-background-alt)",
          }}
        >
          <div>
            <h3
              className="text-[13px] font-semibold"
              style={{
                color: "var(--slds-g-color-text-default)",
              }}
            >
              Academic Terms
            </h3>
            <p
              className="slds-text-3 mt-0.5"
              style={{ color: "var(--slds-g-color-text-weak)" }}
            >
              Select an academic term to view and manage its
              assigned courses.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <Button
              className="h-8 rounded-full slds-text-4 text-white shadow-none"
              style={{ backgroundColor: "#145F33" }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.backgroundColor = "#0e4524")
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.backgroundColor = "#145F33")
              }
              onClick={() => setSelectTermsOpen(true)}
            >
              Select Terms
            </Button>
            {!readOnly && (
            <Button
              className="h-8 rounded-full slds-text-4 text-white shadow-none"
              style={{
                backgroundColor: selectedTermId ? "#145F33" : undefined,
                opacity: selectedTermId ? 1 : 0.5,
              }}
              disabled={!selectedTermId}
              onClick={() => setGramModalOpen(true)}
            >
              Grade Assignment &amp; Matriculation
            </Button>
            )}
            <Button
              className="h-8 rounded-full slds-text-4 text-white shadow-none"
              style={{
                backgroundColor: selectedTermId ? "#145F33" : undefined,
                opacity: selectedTermId ? 1 : 0.5,
              }}
              disabled={!selectedTermId}
              onClick={() => selectedTerm && setReportCardTerm(selectedTerm)}
            >
              Report Card
            </Button>
          </div>
        </div>

        {/* Terms table */}
        {visibleTerms.length === 0 ? (
          <div
            className="px-4 py-10 text-center"
            style={{ color: "var(--slds-g-color-text-weak)" }}
          >
            <GraduationCap className="w-8 h-8 mx-auto mb-2 opacity-40" />
            <p className="slds-text-4">
              No academic terms are available for this youth.
            </p>
          </div>
        ) : (
          <table className="w-full border-collapse">
            <thead
              style={{
                backgroundColor:
                  "var(--slds-g-color-background-alt)",
              }}
            >
              <tr>
                <th
                  className="px-4 py-2.5 text-left slds-form-label"
                  style={{
                    color: "var(--slds-g-color-text-weak)",
                  }}
                >
                  SCHOOL
                </th>
                <th
                  className="px-4 py-2.5 text-left slds-form-label"
                  style={{
                    color: "var(--slds-g-color-text-weak)",
                  }}
                >
                  TERM
                </th>
                <th
                  className="px-4 py-2.5 text-left slds-form-label"
                  style={{
                    color: "var(--slds-g-color-text-weak)",
                  }}
                >
                  START DATE
                </th>
                <th
                  className="px-4 py-2.5 text-left slds-form-label"
                  style={{
                    color: "var(--slds-g-color-text-weak)",
                  }}
                >
                  END DATE
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleTerms.map((term) => {
                const isSelected = term.id === selectedTermId;
                return (
                  <tr
                    key={term.id}
                    onClick={() => selectTerm(term.id)}
                    tabIndex={0}
                    aria-selected={isSelected}
                    role="row"
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        selectTerm(term.id);
                      }
                    }}
                    className="cursor-pointer focus:outline-none"
                    style={{
                      borderBottom:
                        "1px solid var(--slds-g-color-border-base-1)",
                      backgroundColor: isSelected
                        ? "#e8f5e9"
                        : undefined,
                      outline: isSelected ? "none" : undefined,
                    }}
                    onFocus={(e) => {
                      if (!isSelected)
                        e.currentTarget.style.backgroundColor =
                          "var(--slds-g-color-background-row-hover)";
                    }}
                    onBlur={(e) => {
                      if (!isSelected)
                        e.currentTarget.style.backgroundColor =
                          "";
                    }}
                    onMouseEnter={(e) => {
                      if (!isSelected)
                        e.currentTarget.style.backgroundColor =
                          "var(--slds-g-color-background-row-hover)";
                    }}
                    onMouseLeave={(e) => {
                      if (!isSelected)
                        e.currentTarget.style.backgroundColor =
                          "";
                    }}
                  >
                    <td
                      className="px-4 py-3 slds-text-4"
                      style={{
                        color:
                          "var(--slds-g-color-text-default)",
                      }}
                    >
                      <div className="flex items-center gap-2">
                        {isSelected && (
                          <span
                            className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                            style={{
                              backgroundColor: "#145F33",
                            }}
                            aria-hidden="true"
                          />
                        )}
                        {term.school}
                      </div>
                    </td>
                    <td
                      className="px-4 py-3 slds-text-4 font-medium"
                      style={{
                        color: isSelected
                          ? "#145F33"
                          : "var(--slds-g-color-text-default)",
                      }}
                    >
                      {term.term}
                    </td>
                    <td
                      className="px-4 py-3 slds-text-4"
                      style={{
                        color:
                          "var(--slds-g-color-text-default)",
                      }}
                    >
                      {term.startDate}
                    </td>
                    <td
                      className="px-4 py-3 slds-text-4"
                      style={{
                        color:
                          "var(--slds-g-color-text-default)",
                      }}
                    >
                      {term.endDate}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {/* School Transportation Details (US 20232) — selected term only */}
        {selectedTerm && (
          <div className="px-4 py-4 space-y-4">
            <div>
              <h4
                className="text-[13px] font-semibold"
                style={{
                  color: "var(--slds-g-color-text-default)",
                }}
              >
                School Transportation Details
              </h4>
              <p
                className="slds-text-3 mt-0.5"
                style={{ color: "var(--slds-g-color-text-weak)" }}
              >
                Academic Term:{" "}
                <span className="font-medium">
                  {selectedTerm.term}
                </span>
              </p>
            </div>

            {viewOnly(<>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="transport-departure-time"
                  className="slds-form-label"
                  style={{ color: "var(--slds-g-color-text-weak)" }}
                >
                  EXPECTED SCHOOL DEPARTURE TIME
                </label>
                <TimeInput
                  id="transport-departure-time"
                  value={transportationDraft.departureTime}
                  onChange={(v) =>
                    updateTransportation("departureTime", v)
                  }
                  placeholder="h:mm AM/PM"
                  surface="base"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="transport-return-time"
                  className="slds-form-label"
                  style={{ color: "var(--slds-g-color-text-weak)" }}
                >
                  EXPECTED SCHOOL RETURN TIME
                </label>
                <TimeInput
                  id="transport-return-time"
                  value={transportationDraft.returnTime}
                  onChange={(v) =>
                    updateTransportation("returnTime", v)
                  }
                  placeholder="h:mm AM/PM"
                  surface="base"
                  aria-invalid={returnTimeError || undefined}
                  aria-describedby={
                    returnTimeError
                      ? "transport-return-time-error"
                      : undefined
                  }
                />
                {returnTimeError && (
                  <p
                    id="transport-return-time-error"
                    role="alert"
                    className="slds-text-3 font-medium"
                    style={{ color: "#c23934" }}
                  >
                    Expected School Return Time must be after
                    Expected School Departure Time.
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="transport-type"
                className="slds-form-label"
                style={{ color: "var(--slds-g-color-text-weak)" }}
              >
                TRANSPORTATION TYPE
              </label>
              {/* TODO: switch to the agreed dropdown list once values are confirmed */}
              <Input
                id="transport-type"
                size="md"
                value={transportationDraft.transportationType}
                onChange={(e) =>
                  updateTransportation(
                    "transportationType",
                    e.target.value,
                  )
                }
                placeholder="Enter transportation type"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="transport-notes"
                className="slds-form-label"
                style={{ color: "var(--slds-g-color-text-weak)" }}
              >
                TRANSPORTATION NOTES
              </label>
              <Textarea
                id="transport-notes"
                size="md"
                rows={3}
                value={transportationDraft.transportationNotes}
                onChange={(e) =>
                  updateTransportation(
                    "transportationNotes",
                    e.target.value,
                  )
                }
                placeholder="Enter transportation notes"
              />
            </div>
            </>)}

            {!readOnly && (
            <div className="flex justify-end">
              <Button
                className="h-9 rounded-full slds-text-4 text-white shadow-none"
                style={{
                  backgroundColor: transportationDirty
                    ? "#145F33"
                    : undefined,
                  opacity: transportationDirty ? 1 : 0.5,
                }}
                disabled={!transportationDirty}
                onClick={handleSaveTransportation}
                onMouseEnter={(e) => {
                  if (transportationDirty)
                    e.currentTarget.style.backgroundColor =
                      "#0e4524";
                }}
                onMouseLeave={(e) => {
                  if (transportationDirty)
                    e.currentTarget.style.backgroundColor =
                      "#145F33";
                }}
              >
                Save
              </Button>
            </div>
            )}
          </div>
        )}
      </div>

      {/* ── Assigned Courses Card ── */}
      <div
        className="overflow-hidden w-full"
        style={{
          border: "1px solid var(--slds-g-color-border-base-1)",
          borderRadius: "var(--slds-c-card-radius-border)",
          backgroundColor:
            "var(--slds-g-color-background-base)",
        }}
      >
        {/* Card header */}
        <div
          className="px-4 py-3 flex items-center justify-between gap-4"
          style={{
            borderBottom:
              "1px solid var(--slds-g-color-border-base-1)",
            backgroundColor:
              "var(--slds-g-color-background-alt)",
          }}
        >
          <div>
            <h3
              className="text-[13px] font-semibold"
              style={{
                color: "var(--slds-g-color-text-default)",
              }}
            >
              Assigned Courses
            </h3>
            {selectedTerm ? (
              <p
                className="slds-text-3 mt-0.5"
                style={{
                  color: "var(--slds-g-color-text-weak)",
                }}
              >
                Academic Term:{" "}
                <span className="font-medium">
                  {selectedTerm.term}
                </span>
              </p>
            ) : (
              <p
                className="slds-text-3 mt-0.5"
                style={{
                  color: "var(--slds-g-color-text-weak)",
                }}
              >
                Select an academic term above to view assigned
                courses.
              </p>
            )}
          </div>
          {!readOnly && (
          <Button
            className="h-9 rounded-full slds-text-4 text-white shadow-none flex-shrink-0"
            style={{
              backgroundColor: selectedTermId
                ? "#145F33"
                : undefined,
              opacity: selectedTermId ? 1 : 0.5,
              cursor: selectedTermId
                ? "pointer"
                : "not-allowed",
            }}
            disabled={!selectedTermId}
            onClick={() =>
              selectedTermId && setAssignModalOpen(true)
            }
            onMouseEnter={(e) => {
              if (selectedTermId)
                e.currentTarget.style.backgroundColor =
                  "#0e4524";
            }}
            onMouseLeave={(e) => {
              if (selectedTermId)
                e.currentTarget.style.backgroundColor =
                  "#145F33";
            }}
          >
            Assign Courses
          </Button>
          )}
        </div>

        {/* Courses content */}
        {!selectedTermId ? (
          <div
            className="px-4 py-10 text-center"
            style={{ color: "var(--slds-g-color-text-weak)" }}
          >
            <BookOpen className="w-8 h-8 mx-auto mb-2 opacity-40" />
            <p className="slds-text-4">
              Select an Academic Term to view assigned courses.
            </p>
          </div>
        ) : termCourses.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <ClipboardList
              className="w-8 h-8 mx-auto mb-2 opacity-40"
              style={{ color: "var(--slds-g-color-text-weak)" }}
            />
            <p
              className="slds-text-4 mb-4"
              style={{ color: "var(--slds-g-color-text-weak)" }}
            >
              No courses have been assigned to this academic
              term.
            </p>
            {!readOnly && (
            <Button
              className="h-9 rounded-full slds-text-4 text-white shadow-none"
              style={{ backgroundColor: "#145F33" }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.backgroundColor =
                  "#0e4524")
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.backgroundColor =
                  "#145F33")
              }
              onClick={() => setAssignModalOpen(true)}
            >
              Assign Courses
            </Button>
            )}
          </div>
        ) : (
          <table className="w-full border-collapse">
            <thead
              style={{
                backgroundColor:
                  "var(--slds-g-color-background-alt)",
              }}
            >
              <tr>
                <th
                  className="px-4 py-2.5 text-left slds-form-label"
                  style={{
                    color: "var(--slds-g-color-text-weak)",
                  }}
                >
                  COURSE NAME
                </th>
                <th
                  className="px-4 py-2.5 text-left slds-form-label"
                  style={{
                    color: "var(--slds-g-color-text-weak)",
                  }}
                >
                  SUBJECT
                </th>
                <th
                  className="px-4 py-2.5 text-left slds-form-label"
                  style={{
                    color: "var(--slds-g-color-text-weak)",
                  }}
                >
                  HOMEWORK
                </th>
                <th
                  className="px-4 py-2.5 text-left slds-form-label"
                  style={{
                    color: "var(--slds-g-color-text-weak)",
                  }}
                >
                  GRADES
                </th>
              </tr>
            </thead>
            <tbody>
              {termCourses.map((course) => (
                <tr
                  key={course.id}
                  style={{
                    borderBottom:
                      "1px solid var(--slds-g-color-border-base-1)",
                  }}
                >
                  <td
                    className="px-4 py-3 slds-text-4 font-medium"
                    style={{
                      color: "var(--slds-g-color-text-default)",
                    }}
                  >
                    {course.courseName}
                  </td>
                  <td
                    className="px-4 py-3 slds-text-4"
                    style={{
                      color: "var(--slds-g-color-text-weak)",
                    }}
                  >
                    {course.subject}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => handleViewHomework(course)}
                      className="slds-text-4 font-medium hover:underline cursor-pointer focus:outline-none focus-visible:underline"
                      style={{ color: "#0176d3" }}
                      aria-label={`View homework for ${course.courseName}`}
                    >
                      View Homework
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => handleViewGrades(course)}
                      className="slds-text-4 font-medium hover:underline cursor-pointer focus:outline-none focus-visible:underline"
                      style={{ color: "#0176d3" }}
                      aria-label={`View grades for ${course.courseName}`}
                    >
                      View Grades
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Assign Courses Modal */}
      <AssignCoursesModal
        open={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        selectedTerm={selectedTerm}
        assignedCourses={assignedCourses}
        onAssign={handleAssign}
      />

      {/* Select Academic Terms Modal (US 20232) */}
      <SelectTermsModal
        open={selectTermsOpen}
        onClose={() => setSelectTermsOpen(false)}
        visibleTermIds={visibleTermIds}
        onApply={applyVisibleTerms}
      />

      {/* Unsaved School Transportation Details — same confirm as
          GradeAssignmentModal */}
      <Dialog
        open={pendingTermChange !== null}
        onOpenChange={(v) => !v && setPendingTermChange(null)}
      >
        <DialogContent className="max-w-sm p-0 gap-0" style={{ backgroundColor: "var(--slds-g-color-background-base)", borderColor: "var(--slds-g-color-border-base-1)" }}>
          <div className="px-5 py-4" style={{ borderBottom: "1px solid var(--slds-g-color-border-base-1)" }}>
            <DialogHeader>
              <DialogTitle className="text-[15px] font-semibold" style={{ color: "var(--slds-g-color-text-default)" }}>Discard unsaved changes?</DialogTitle>
            </DialogHeader>
            <p className="slds-text-4 mt-1" style={{ color: "var(--slds-g-color-text-weak)" }}>You have unsaved changes. Are you sure you want to leave?</p>
          </div>
          <div className="px-5 py-3 flex items-center justify-end gap-3">
            <Button variant="outline" className="h-9 rounded-full slds-text-4 shadow-none" style={{ border: "1px solid var(--slds-g-color-border-base-1)", backgroundColor: "var(--slds-g-color-background-base)", color: "var(--slds-g-color-text-default)" }} onClick={() => setPendingTermChange(null)}>Keep Editing</Button>
            <Button className="h-9 rounded-full slds-text-4 text-white shadow-none" style={{ backgroundColor: "#c23934" }} onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#a52b27")} onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#c23934")} onClick={() => { pendingTermChange?.run(); setPendingTermChange(null); }}>Discard Changes</Button>
          </div>
        </DialogContent>
      </Dialog>

      {gramModalOpen && selectedTerm && (
        <GradeAssignmentModal
          open={gramModalOpen}
          term={selectedTerm}
          savedData={gramDataByTerm[selectedTerm.id] ?? GRAM_EMPTY}
          onClose={() => setGramModalOpen(false)}
          onSave={(data) => {
            setGramDataByTerm((prev) => ({ ...prev, [selectedTerm.id]: data }));
            setGramModalOpen(false);
          }}
        />
      )}
    </div>
  );
}