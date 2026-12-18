// Youth profile → Education and Vocation → Academics.
//
// US 20580 Part A: the Academics frame is driven by the youth's linked
// schools. No school linked → the Admissions school banner + empty state
// (Screen 01). Linked → a SCHOOL + ACADEMIC TERM top bar and four tabs
// (Courses · Grade & Matriculation · Report Cards · Transportation) holding
// today's academic content, scoped to the selected school + term. Linking
// and ending happen only in Manage schools. Past schools are read-only.
// The old Academic Terms table + Select Academic Terms modal are replaced by
// the School + Term dropdowns.

import React, { useEffect, useMemo, useState } from "react";
import {
  ClipboardList,
  Check,
  GraduationCap,
} from "@/app/lib/lucide-icons";
import { Alert, AlertDescription } from "../ui/alert";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card, CardContent } from "../ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { EmptyState } from "../ui/empty-state";
import { FieldError, FieldLabel } from "../ui/field";
import { Input } from "../ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { Textarea } from "../ui/textarea";
import { TimeInput } from "../ui/time-input";
import { toast } from "sonner@2.0.3";
import { YouthHomeworkView } from "./YouthHomeworkView";
import { YouthGradesView } from "./YouthGradesView";
import { YouthReportCardView } from "./YouthReportCardView";
import { EndRelationshipDialog } from "./academics/EndRelationshipDialog";
import { LinkSchoolsDialog } from "./academics/LinkSchoolsDialog";
import { ManageSchoolsDialog } from "./academics/ManageSchoolsDialog";
import { MissingTermNotice } from "./academics/MissingTermNotice";
import {
  EMPTY_SCHOOL_TRANSPORTATION,
  saveSchoolTransportation,
  useYouthSchoolTransportation,
  type SchoolTransportationDetails,
} from "../../data/youthSchoolTransportationStore";
import {
  admissionsSchoolForYouth,
  currentTerm,
  findSchool,
  formatIsoMdy,
  isSchoolReady,
  termOptionLabel,
  termStartIso,
  termsInPeriod,
  type SchoolTerm,
} from "../../data/academicSchools";
import {
  linkSchools,
  noticeFor,
  useYouthSchools,
  youthSchoolLinks,
  type YouthSchoolLink,
} from "../../data/youthSchoolStore";
import { resolveYouthConstituent } from "../../lib/youthIdentity";

// ─── Types ────────────────────────────────────────────────────────────────────

/** A school's academic term (same shape the academic sub-views use). */
type AcademicTerm = SchoolTerm;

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

// Existing demo courses (Roosevelt High School terms 1 and 2).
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

// ─── Assign Courses Modal ─────────────────────────────────────────────────────

interface AssignCoursesModalProps {
  open: boolean;
  onClose: () => void;
  selectedTerm: AcademicTerm | null;
  /** The selected school's course catalogue (US 20580). */
  catalogue: AvailableCourse[];
  assignedCourses: AssignedCourse[];
  onAssign: (courses: AvailableCourse[]) => void;
}

function AssignCoursesModal({
  open,
  onClose,
  selectedTerm,
  catalogue,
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

  const filtered = catalogue.filter(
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
    const toAssign = catalogue.filter((c) =>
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

const FIELD_LABEL = "slds-form-label text-[var(--slds-g-color-text-weak)]";
// Warning-orange text: Badge's "orange" tone formula (Hope Orange token).
const WARNING_TEXT =
  "text-[color:color-mix(in_srgb,var(--color-brand-accent)_70%,black)]";
const NO_TERM_MESSAGE =
  "Courses appear here once the school has a term. Grades, report cards and transportation follow the same rule.";

type AcademicsTab = "courses" | "grade" | "reportCards" | "transportation";
const ACADEMICS_TABS: { value: AcademicsTab; label: string }[] = [
  { value: "courses", label: "Courses" },
  { value: "grade", label: "Grade & Matriculation" },
  { value: "reportCards", label: "Report Cards" },
  { value: "transportation", label: "Transportation" },
];

const schoolNameOf = (l: YouthSchoolLink) =>
  findSchool(l.schoolId)?.name ?? `School ${l.schoolId}`;

/** The terms shown for a link: the school's terms inside the link period,
 *  plus any term the youth was enrolled in. */
function linkTerms(link: YouthSchoolLink): SchoolTerm[] {
  const school = findSchool(link.schoolId);
  if (!school) return [];
  const inPeriod = termsInPeriod(
    school,
    link.startDate,
    link.status === "Ended" ? link.endDate : undefined,
  );
  const enrolled = link.enrolments
    .map((e) => school.terms.find((t) => t.id === e.termId))
    .filter((t): t is SchoolTerm => !!t);
  return [...inPeriod, ...enrolled]
    .filter((t, i, all) => all.findIndex((x) => x.id === t.id) === i)
    .sort((a, b) => termStartIso(a).localeCompare(termStartIso(b)));
}

/** Default term: a past school's last term; otherwise the term the youth was
 *  last enrolled in, else the school's current term. */
function defaultTermId(link: YouthSchoolLink, terms: SchoolTerm[]): number | null {
  if (terms.length === 0) return null;
  if (link.status === "Ended") return terms[terms.length - 1].id;
  const last = link.enrolments[link.enrolments.length - 1];
  if (last && terms.some((t) => t.id === last.termId)) return last.termId;
  const school = findSchool(link.schoolId);
  const current = school ? currentTerm(school) : null;
  return current && terms.some((t) => t.id === current.id)
    ? current.id
    : terms[terms.length - 1].id;
}

// Demo assigned courses per youth (prototype). Michael Rodriguez (2) keeps
// the existing mock courses on Roosevelt High School's terms 1 and 2;
// Emily Johnson (1) has courses on her past school.
const INITIAL_ASSIGNED_BY_YOUTH: Record<string, AssignedCourse[]> = {
  "1": [
    { id: 41, termId: 102, courseName: "English I", subject: "English Language Arts" },
    { id: 42, termId: 102, courseName: "Biology", subject: "Science" },
    { id: 43, termId: 102, courseName: "World Geography", subject: "Social Studies" },
  ],
  "2": [
    ...INITIAL_ASSIGNED,
    { id: 61, termId: 202, courseName: "English I", subject: "English Language Arts" },
    { id: 62, termId: 202, courseName: "Algebra I", subject: "Mathematics" },
    { id: 63, termId: 202, courseName: "U.S. History", subject: "Social Studies" },
    { id: 53, termId: 4, courseName: "English II", subject: "English Language Arts" },
    { id: 54, termId: 4, courseName: "Algebra II", subject: "Mathematics" },
    { id: 55, termId: 4, courseName: "Chemistry", subject: "Science" },
    { id: 51, termId: 801, courseName: "English I", subject: "English Language Arts" },
    { id: 52, termId: 801, courseName: "Algebra II", subject: "Mathematics" },
  ],
};

interface YouthAcademicsViewProps {
  /** Youth's stable Constituent ID. School links, School Transportation
   *  Details and notifications are saved against it. */
  constituentId?: number;
  /** Optional (US 20513, phones): view only — schools and terms can be
   *  switched, but linking, ending, Notify and every edit are hidden. */
  readOnly?: boolean;
}

export function YouthAcademicsView({
  constituentId,
  readOnly = false,
}: YouthAcademicsViewProps = {}) {
  const youthId =
    constituentId !== undefined ? String(constituentId) : undefined;
  const youthName =
    (youthId && resolveYouthConstituent(youthId)?.name) || "This youth";
  const youthFirstName = youthName.split(" ")[0] || youthName;

  // ── School links (US 20580) ────────────────────────────────────────────────
  const read = useYouthSchools();
  const links = read.status === "ok" ? read.links : [];
  const notices = read.status === "ok" ? read.notices : [];
  const { active, past } = youthId
    ? youthSchoolLinks(links, youthId)
    : { active: [], past: [] };
  const admissions = youthId ? admissionsSchoolForYouth(youthId) : null;
  const admissionsLinked =
    !!admissions && active.some((l) => l.schoolId === admissions.school.id);

  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);
  const link =
    [...active, ...past].find((l) => l.id === selectedLinkId) ??
    active[0] ??
    null;
  const school = link ? findSchool(link.schoolId) : undefined;
  const isPast = link?.status === "Ended";
  // Past schools are read-only history; phones are view only (US 20513).
  const locked = readOnly || isPast;
  const terms = useMemo(() => (link ? linkTerms(link) : []), [link]);
  const [termByLink, setTermByLink] = useState<Record<string, number>>({});
  const selectedTermId = link
    ? (termByLink[link.id] !== undefined &&
      terms.some((t) => t.id === termByLink[link.id])
        ? termByLink[link.id]
        : defaultTermId(link, terms))
    : null;
  const selectedTerm = terms.find((t) => t.id === selectedTermId) ?? null;
  const noTerm = !!link && (!school || !isSchoolReady(school) || terms.length === 0);
  const isCurrentTerm =
    !!school && !!selectedTerm && currentTerm(school)?.id === selectedTerm.id;

  const [tab, setTab] = useState<AcademicsTab>("courses");
  const [manageOpen, setManageOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [endTarget, setEndTarget] = useState<YouthSchoolLink | null>(null);
  const [endedBanner, setEndedBanner] = useState<{
    school: string;
    date: string;
  } | null>(null);

  // School Transportation Details (US 20232), per Youth + Academic Term.
  const storedTransportation =
    useYouthSchoolTransportation(constituentId);
  const [localTransportation, setLocalTransportation] = useState<
    Record<number, SchoolTransportationDetails>
  >({});
  const [transportationDraft, setTransportationDraft] =
    useState<SchoolTransportationDetails>(() =>
      selectedTermId !== null
        ? savedTransportationFor(selectedTermId)
        : EMPTY_SCHOOL_TRANSPORTATION,
    );
  // The draft follows the selected term (school or term switch).
  useEffect(() => {
    setTransportationDraft(
      selectedTermId !== null
        ? savedTransportationFor(selectedTermId)
        : EMPTY_SCHOOL_TRANSPORTATION,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTermId]);
  // A school/term change waiting on the "Discard unsaved changes?" confirm.
  const [pendingTermChange, setPendingTermChange] = useState<{
    run: () => void;
  } | null>(null);
  const [assignedCourses, setAssignedCourses] = useState<AssignedCourse[]>(
    () => (youthId ? (INITIAL_ASSIGNED_BY_YOUTH[youthId] ?? []) : []),
  );
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [nextId, setNextId] = useState(100);
  const [homeworkCourse, setHomeworkCourse] =
    useState<AssignedCourse | null>(null);
  const [gradesCourse, setGradesCourse] =
    useState<AssignedCourse | null>(null);
  const [gramModalOpen, setGramModalOpen] = useState(false);
  const [gramDataByTerm, setGramDataByTerm] = useState<Record<number, GramData>>({});

  const termCourses = assignedCourses.filter(
    (c) => c.termId === selectedTermId,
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
    !locked &&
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

  /** Runs a change that leaves the current school/term, confirming first
   *  when its School Transportation Details have unsaved changes. */
  function guardTermChange(run: () => void) {
    if (transportationDirty) setPendingTermChange({ run });
    else run();
  }

  function selectSchool(linkId: string) {
    if (link && linkId === link.id) return;
    guardTermChange(() => {
      setSelectedLinkId(linkId);
      setEndedBanner(null);
    });
  }

  function selectTerm(termId: number) {
    if (!link || termId === selectedTermId) return;
    guardTermChange(() =>
      setTermByLink((prev) => ({ ...prev, [link.id]: termId })),
    );
  }

  function linkAdmissionsSchool() {
    if (!youthId || !admissions) return;
    const result = linkSchools(youthId, [admissions.school.id]);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(`${admissions.school.name} linked.`);
    setSelectedLinkId(result.value[0].id);
    setEndedBanner(null);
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
    if (selectedTermId === null) return;
    const newCourses: AssignedCourse[] = courses.map((c, i) => ({
      id: nextId + i,
      termId: selectedTermId,
      courseName: c.courseName,
      subject: c.subject,
    }));
    setAssignedCourses((prev) => [...prev, ...newCourses]);
    setNextId((n) => n + courses.length);
    toast.success(
      `${courses.length} course${courses.length !== 1 ? "s" : ""} assigned successfully.`,
    );
  }

  // ── Homework / Grades navigation (unchanged) ───────────────────────────────
  if (homeworkCourse && selectedTerm) {
    return (
      <YouthHomeworkView
        course={homeworkCourse}
        term={selectedTerm}
        readOnly={locked}
        onBack={() => setHomeworkCourse(null)}
      />
    );
  }
  if (gradesCourse && selectedTerm) {
    return (
      <YouthGradesView
        course={gradesCourse}
        term={selectedTerm}
        readOnly={locked}
        onBack={() => setGradesCourse(null)}
      />
    );
  }

  const manageButton = !readOnly && youthId && (
    <Button
      variant="outline-primary"
      className="shrink-0"
      onClick={() => setManageOpen(true)}
    >
      Manage schools
    </Button>
  );

  // ── Dialogs (shared by every state) ────────────────────────────────────────
  const dialogs = youthId && (
    <>
      {manageOpen && (
        <ManageSchoolsDialog
          youthId={youthId}
          youthName={youthName}
          onClose={() => setManageOpen(false)}
          onLinkSchool={() => {
            setManageOpen(false);
            setLinkOpen(true);
          }}
          onEnd={(l) => {
            setManageOpen(false);
            setEndTarget(l);
          }}
          onViewHistory={(l) => {
            setManageOpen(false);
            selectSchool(l.id);
          }}
        />
      )}
      {linkOpen && (
        <LinkSchoolsDialog
          youthId={youthId}
          youthFirstName={youthFirstName}
          onClose={() => setLinkOpen(false)}
          onLinked={(made) => {
            if (made[0]) selectSchool(made[0].id);
          }}
        />
      )}
      {endTarget && (
        <EndRelationshipDialog
          link={endTarget}
          onClose={() => setEndTarget(null)}
          onEnded={(ended) => {
            setEndTarget(null);
            // The page shows the next active school (or the empty state).
            guardTermChange(() => {
              setSelectedLinkId(null);
              setEndedBanner({
                school: schoolNameOf(ended),
                date: formatIsoMdy(ended.endDate),
              });
            });
          }}
        />
      )}
    </>
  );

  const endedAlert = endedBanner && (
    <Alert variant="success" role="status">
      <Check aria-hidden="true" />
      <AlertDescription>
        <p>
          <strong>
            Relationship with {endedBanner.school} ended on {endedBanner.date}.
          </strong>{" "}
          Its records are kept under Past schools in the school list.
        </p>
      </AlertDescription>
    </Alert>
  );

  // ── No school linked (Screen 01) ───────────────────────────────────────────
  if (!link) {
    return (
      <Card variant="section" className="w-full">
        <CardContent size="sm" className="space-y-5 py-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="slds-text-6 font-semibold">Academics</h2>
              <p className="slds-text-4 text-[var(--slds-g-color-text-weak)]">
                School, courses, grades, report cards and transportation.
              </p>
            </div>
            {manageButton}
          </div>
          {endedAlert}
          {admissions && !admissionsLinked && (
            <Alert variant="success">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                <p className="min-w-0">
                  <strong>School found in Admissions:</strong>{" "}
                  {admissions.school.name} (ID {admissions.school.id}) ·{" "}
                  {admissions.grade}
                </p>
                {!readOnly && (
                  <Button onClick={linkAdmissionsSchool}>
                    Link this school
                  </Button>
                )}
              </AlertDescription>
            </Alert>
          )}
          <div className="flex flex-col items-center gap-4 py-8">
            <EmptyState
              icon={GraduationCap}
              tone="brand"
              title="No school linked yet"
              description="Link a school in Manage schools to see its terms, courses, grades and report cards."
              className="[&>p:last-child]:max-w-md"
            />
            {!readOnly && youthId && (
              <Button onClick={() => setManageOpen(true)}>
                Manage schools
              </Button>
            )}
          </div>
        </CardContent>
        {dialogs}
      </Card>
    );
  }

  // ── School linked: School + Term top bar, tabs (Screens 04, 15–22) ─────────
  const firstActive = active[0];
  const otherActive = active.filter((l) => l.id !== link.id);
  const schoolLabel = isPast
    ? `${schoolNameOf(link)} (past)`
    : schoolNameOf(link);

  const noTermBody = (
    <p className="py-10 text-center slds-text-4 text-[var(--slds-g-color-text-weak)] max-w-lg mx-auto">
      {NO_TERM_MESSAGE}
    </p>
  );

  const gram = selectedTermId !== null ? gramDataByTerm[selectedTermId] ?? GRAM_EMPTY : GRAM_EMPTY;

  return (
    <Card variant="section" className="w-full">
      <CardContent size="sm" className="space-y-4 py-5">
        {/* Top bar */}
        <div className="flex flex-wrap items-end gap-4 max-md:flex-col max-md:items-stretch">
          <div className="w-64 min-w-0 max-md:w-full">
            <FieldLabel htmlFor="academics-school">School</FieldLabel>
            <Select
              value={link.id}
              onValueChange={(v) => selectSchool(v)}
            >
              <SelectTrigger id="academics-school" className="w-full">
                <SelectValue>{schoolLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {active.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {schoolNameOf(l)}
                  </SelectItem>
                ))}
                {past.length > 0 && (
                  <SelectGroup>
                    <SelectLabel className={FIELD_LABEL}>Past schools</SelectLabel>
                    {past.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {schoolNameOf(l)}{" "}
                        <span className="text-[var(--slds-g-color-text-weak)]">
                          · read-only
                        </span>
                      </SelectItem>
                    ))}
                  </SelectGroup>
                )}
              </SelectContent>
            </Select>
          </div>
          {noTerm ? (
            <p className={`pb-2 slds-text-4 font-semibold ${WARNING_TEXT}`}>
              No term yet
            </p>
          ) : (
            <div className="flex min-w-0 flex-wrap items-end gap-3 max-md:w-full max-md:flex-col max-md:items-stretch">
              <div className="w-[22rem] min-w-0 max-w-full max-md:w-full">
                <FieldLabel htmlFor="academics-term">Academic Term</FieldLabel>
                <Select
                  value={selectedTermId !== null ? String(selectedTermId) : ""}
                  onValueChange={(v) => selectTerm(Number(v))}
                >
                  <SelectTrigger id="academics-term" className="w-full">
                    <SelectValue placeholder="Select a term" />
                  </SelectTrigger>
                  <SelectContent>
                    {terms.map((t) => (
                      <SelectItem key={t.id} value={String(t.id)}>
                        {termOptionLabel(t)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {isPast ? (
                <Badge variant="neutral" className="mb-2 self-start md:self-auto">
                  Ended
                </Badge>
              ) : isCurrentTerm ? (
                <Badge variant="success" className="mb-2 self-start md:self-auto">
                  Current term
                </Badge>
              ) : null}
            </div>
          )}
          {manageButton && <div className="ml-auto max-md:hidden">{manageButton}</div>}
        </div>

        {/* Context line / banners */}
        {isPast ? (
          <Alert className="bg-[var(--slds-g-color-background-alt)]">
            <AlertDescription>
              <p>
                <strong>
                  {schoolNameOf(link)} · {formatIsoMdy(link.startDate)} –{" "}
                  {formatIsoMdy(link.endDate)}.
                </strong>{" "}
                This is read-only history. Nothing can be edited.
              </p>
            </AlertDescription>
          </Alert>
        ) : endedAlert ? (
          endedAlert
        ) : firstActive && link.id !== firstActive.id ? (
          <p className="slds-text-4 text-[var(--slds-g-color-text-weak)]">
            Everything below belongs to{" "}
            <strong className="text-[var(--slds-g-color-text-default)]">
              {schoolNameOf(link)}
            </strong>
            . Changes here do not affect{" "}
            {otherActive.map(schoolNameOf).join(", ")}.
          </p>
        ) : (
          <p className="slds-text-4 text-[var(--slds-g-color-text-weak)]">
            Choose a school above to see and update its terms, courses, grades,
            report cards and transportation.
          </p>
        )}

        {noTerm && !isPast && youthId && school && (
          <MissingTermNotice
            youthId={youthId}
            youthName={youthName}
            schoolId={school.id}
            schoolName={school.name}
            notice={noticeFor(notices, youthId, school.id, "term")}
            readOnly={readOnly}
          />
        )}

        {/* Tabs */}
        <Tabs value={tab} onValueChange={(v) => setTab(v as AcademicsTab)} className="gap-4">
          <TabsList variant="underline" separated>
            {ACADEMICS_TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value} variant="underline">
                {t.label}
                {noTerm && (
                  <>
                    <span
                      aria-hidden="true"
                      className="size-2 rounded-full bg-[var(--color-brand-accent)]"
                    />
                    <span className="sr-only">(no term yet)</span>
                  </>
                )}
              </TabsTrigger>
            ))}
          </TabsList>

          {/* Courses — today's Assigned Courses */}
          <TabsContent value="courses">
            {noTerm || !selectedTerm ? noTermBody : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-[13px] font-semibold text-[var(--slds-g-color-text-default)]">
                      Assigned Courses
                    </h3>
                    <p className="slds-text-3 mt-0.5 text-[var(--slds-g-color-text-weak)]">
                      Academic Term: <span className="font-medium">{selectedTerm.term}</span>
                    </p>
                  </div>
                  {!locked && (
                    <Button onClick={() => setAssignModalOpen(true)}>
                      Assign Courses
                    </Button>
                  )}
                </div>
                {termCourses.length === 0 ? (
                  <div className="px-4 py-10 text-center">
                    <ClipboardList
                      className="w-8 h-8 mx-auto mb-2 opacity-40 text-[var(--slds-g-color-text-weak)]"
                    />
                    <p className="slds-text-4 text-[var(--slds-g-color-text-weak)]">
                      No courses have been assigned to this academic term.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-[8px] border">
                    <Table aria-label="Assigned Courses">
                      <TableHeader>
                        <TableRow>
                          <TableHead>Course Name</TableHead>
                          <TableHead>Subject</TableHead>
                          <TableHead>Homework</TableHead>
                          <TableHead>Grades</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {termCourses.map((course) => (
                          <TableRow key={course.id}>
                            <TableCell className="font-medium">{course.courseName}</TableCell>
                            <TableCell className="text-[var(--slds-g-color-text-weak)]">{course.subject}</TableCell>
                            <TableCell>
                              <Button
                                variant="link"
                                size="inline"
                                className="max-md:min-h-11"
                                aria-label={`View homework for ${course.courseName}`}
                                onClick={() => setHomeworkCourse(course)}
                              >
                                View Homework
                              </Button>
                            </TableCell>
                            <TableCell>
                              <Button
                                variant="link"
                                size="inline"
                                className="max-md:min-h-11"
                                aria-label={`View grades for ${course.courseName}`}
                                onClick={() => setGradesCourse(course)}
                              >
                                View Grades
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
            )}
          </TabsContent>

          {/* Grade & Matriculation — today's Grade Assignment & Matriculation */}
          <TabsContent value="grade">
            {noTerm || !selectedTerm ? noTermBody : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-[13px] font-semibold text-[var(--slds-g-color-text-default)]">
                      Grade Assignment &amp; Matriculation
                    </h3>
                    <p className="slds-text-3 mt-0.5 text-[var(--slds-g-color-text-weak)]">
                      Academic Term: <span className="font-medium">{selectedTerm.term}</span>
                    </p>
                  </div>
                  {!locked && (
                    <Button onClick={() => setGramModalOpen(true)}>
                      Grade Assignment &amp; Matriculation
                    </Button>
                  )}
                </div>
                <dl className="grid grid-cols-1 gap-x-6 gap-y-3 md:grid-cols-2">
                  {([
                    ["Academic Level", gram.academicLevel],
                    ["Status", gram.status],
                    ["Graduated", gram.graduated],
                    ["Matriculation", gram.matriculation],
                    ["Post Secondary", gram.postSecondary],
                    ["Post Secondary Comments", gram.postSecondaryComments],
                  ] as const).map(([label, value]) => (
                    <div key={label}>
                      <dt className={FIELD_LABEL}>{label}</dt>
                      <dd className="slds-text-4 break-words">{value || "—"}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </TabsContent>

          {/* Report Cards — today's report card view */}
          <TabsContent value="reportCards">
            {noTerm || !selectedTerm ? noTermBody : (
              <YouthReportCardView
                key={selectedTerm.id}
                term={selectedTerm}
                assignedCourses={termCourses}
                readOnly={locked}
              />
            )}
          </TabsContent>

          {/* Transportation — today's School Transportation Details */}
          <TabsContent value="transportation">
            {noTerm || !selectedTerm ? noTermBody : (
              <div className="space-y-4">
                <div>
                  <h3 className="text-[13px] font-semibold text-[var(--slds-g-color-text-default)]">
                    School Transportation Details
                  </h3>
                  <p className="slds-text-3 mt-0.5 text-[var(--slds-g-color-text-weak)]">
                    Academic Term: <span className="font-medium">{selectedTerm.term}</span>
                  </p>
                </div>
                <fieldset disabled={locked} className="min-w-0 space-y-4">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="space-y-1.5">
                      <label htmlFor="transport-departure-time" className={FIELD_LABEL}>
                        EXPECTED SCHOOL DEPARTURE TIME
                      </label>
                      <TimeInput
                        id="transport-departure-time"
                        value={transportationDraft.departureTime}
                        onChange={(v) => updateTransportation("departureTime", v)}
                        placeholder="h:mm AM/PM"
                        surface="base"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="transport-return-time" className={FIELD_LABEL}>
                        EXPECTED SCHOOL RETURN TIME
                      </label>
                      <TimeInput
                        id="transport-return-time"
                        value={transportationDraft.returnTime}
                        onChange={(v) => updateTransportation("returnTime", v)}
                        placeholder="h:mm AM/PM"
                        surface="base"
                        aria-invalid={returnTimeError || undefined}
                        aria-describedby={returnTimeError ? "transport-return-time-error" : undefined}
                      />
                      <FieldError id="transport-return-time-error" role="alert">
                        {returnTimeError
                          ? "Expected School Return Time must be after Expected School Departure Time."
                          : null}
                      </FieldError>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="transport-type" className={FIELD_LABEL}>
                      TRANSPORTATION TYPE
                    </label>
                    {/* TODO: switch to the agreed dropdown list once values are confirmed */}
                    <Input
                      id="transport-type"
                      size="md"
                      value={transportationDraft.transportationType}
                      onChange={(e) => updateTransportation("transportationType", e.target.value)}
                      placeholder="Enter transportation type"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="transport-notes" className={FIELD_LABEL}>
                      TRANSPORTATION NOTES
                    </label>
                    <Textarea
                      id="transport-notes"
                      size="md"
                      rows={3}
                      value={transportationDraft.transportationNotes}
                      onChange={(e) => updateTransportation("transportationNotes", e.target.value)}
                      placeholder="Enter transportation notes"
                    />
                  </div>
                </fieldset>
                {!locked && (
                  <div className="flex justify-end">
                    <Button
                      disabled={!transportationDirty || returnTimeError}
                      onClick={handleSaveTransportation}
                    >
                      Save
                    </Button>
                  </div>
                )}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>

      {/* Assign Courses Modal (the selected school's course catalogue) */}
      {selectedTerm && school && (
        <AssignCoursesModal
          open={assignModalOpen}
          onClose={() => setAssignModalOpen(false)}
          selectedTerm={selectedTerm}
          catalogue={school.courses}
          assignedCourses={assignedCourses}
          onAssign={handleAssign}
        />
      )}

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
          savedData={gram}
          onClose={() => setGramModalOpen(false)}
          onSave={(data) => {
            setGramDataByTerm((prev) => ({ ...prev, [selectedTerm.id]: data }));
            setGramModalOpen(false);
          }}
        />
      )}

      {dialogs}
    </Card>
  );
}
