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
//
// US 20580 Part B: Courses tab (Screens 06–09) — "No courses assigned yet"
// with the number of courses suggested for the youth's academic level,
// Assign courses (suggested pre-ticked), the assigned list and a read-only
// View grades from the report cards. Grade & Matriculation tab (Screens
// 10–11) — Grade and progress + Edit, with a warning + Notify when the level
// isn't active at the school. Both are saved per youth + school + term.
//
// US 20580 Part C: Transportation tab (Screen 14) — today's School
// Transportation Details in the new layout, plus Copy from previous term
// (the same school's previous term; fills the fields, nothing saved until
// Save).
//
// US 20580 Part D2: Report Cards tab — one table per selected term, one row
// per reporting period (Complete: View / Edit; Not entered: Enter), with a
// required report card document and the GPA worked out from the final
// grades. Saved in reportCardStore, which View grades also reads.

import React, { useEffect, useMemo, useState } from "react";
import { Check, GraduationCap } from "@/app/lib/lucide-icons";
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
import { TimeInput } from "../ui/time-input";
import { toast } from "sonner@2.0.3";
import { useIsMobile } from "../ui/use-mobile";
import { MobileCardList, MobileRecordCard } from "../pages/CommunityCareMobileList";
import { AssignCoursesDialog } from "./academics/AssignCoursesDialog";
import { CourseGradesDialog } from "./academics/CourseGradesDialog";
import { EndRelationshipDialog } from "./academics/EndRelationshipDialog";
import { GradeProgressDialog } from "./academics/GradeProgressDialog";
import { ReportCardsTab } from "./academics/ReportCardsTab";
import { LinkSchoolsDialog } from "./academics/LinkSchoolsDialog";
import { ManageSchoolsDialog } from "./academics/ManageSchoolsDialog";
import { MissingTermNotice } from "./academics/MissingTermNotice";
import {
  EMPTY_SCHOOL_TRANSPORTATION,
  TRANSPORTATION_TYPES,
  saveSchoolTransportation,
  useYouthSchoolTransportation,
  type SchoolTransportationDetails,
} from "../../data/youthSchoolTransportationStore";
import {
  admissionsSchoolForYouth,
  caseDetailsGradeForYouth,
  currentTerm,
  findSchool,
  formatIsoMdy,
  isLevelActive,
  isSchoolReady,
  previousTerm,
  suggestedCourses,
  termOptionLabel,
  termStartIso,
  termsInPeriod,
  type SchoolTerm,
} from "../../data/academicSchools";
import {
  coursesFor,
  defaultGradeProgress,
  gradeProgressFor,
  linkSchools,
  noticeFor,
  useYouthSchools,
  youthSchoolLinks,
  type AssignedCourseRecord,
  type YouthSchoolLink,
} from "../../data/youthSchoolStore";
import { useReportCards } from "../../data/reportCardStore";
import { resolveYouthConstituent } from "../../lib/youthIdentity";
import { useSchoolSetups } from "../../data/schoolSetupStore";
import { addSchoolRelationshipsForLinks } from "../../data/constituentRelationshipStore";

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
  const isMobile = useIsMobile();
  const read = useYouthSchools();
  // School setup (terms, levels, courses) — re-render when it changes.
  const setups = useSchoolSetups();
  const links = read.status === "ok" ? read.links : [];
  const notices = read.status === "ok" ? read.notices : [];
  const allCourses = read.status === "ok" ? read.courses : [];
  const allProgress = read.status === "ok" ? read.progress : [];
  // A linked school whose School org no longer exists is left out quietly.
  const { active, past } = useMemo(() => {
    const all = youthId
      ? youthSchoolLinks(links, youthId)
      : { active: [], past: [] };
    const known = (l: YouthSchoolLink) => !!findSchool(l.schoolId);
    return { active: all.active.filter(known), past: all.past.filter(known) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [links, youthId, setups]);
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
  const terms = useMemo(
    () => (link ? linkTerms(link) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [link, setups],
  );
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
  // The day the youth was enrolled in the selected term (on linking).
  const enrolledOn =
    link && !isPast && selectedTermId !== null
      ? link.enrolments.find((e) => e.termId === selectedTermId)?.date
      : undefined;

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
  // Courses + grade & progress belong to the selected school + term only.
  const [assignOpen, setAssignOpen] = useState(false);
  const [gradesCourse, setGradesCourse] =
    useState<AssignedCourseRecord | null>(null);
  const [editProgressOpen, setEditProgressOpen] = useState(false);
  // The youth's report cards — entered on the Report Cards tab and read by
  // the Courses tab's View grades (same store, so they stay in sync).
  const reportCards = useReportCards(youthId ?? "");

  const termCourses =
    youthId && link && selectedTermId !== null
      ? coursesFor(allCourses, youthId, link.schoolId, selectedTermId)
      : [];
  const caseDetailsGrade = youthId ? caseDetailsGradeForYouth(youthId) : "";
  const progress =
    (youthId && link && selectedTermId !== null
      ? gradeProgressFor(allProgress, youthId, link.schoolId, selectedTermId)
      : undefined) ?? defaultGradeProgress(caseDetailsGrade);
  const level = progress.academicLevel;
  const suggestedCount =
    school && selectedTerm ? suggestedCourses(school, selectedTerm.id, level).length : 0;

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
  // Copy from previous term: the SAME school's previous term (by dates),
  // only when it has saved details.
  const prevTerm =
    school && selectedTerm ? previousTerm(school, selectedTerm.id) : null;
  const previousDetails = prevTerm ? savedTransportationFor(prevTerm.id) : null;
  const canCopyPrevious =
    !!previousDetails &&
    Object.values(previousDetails).some((v) => v.trim() !== "");
  const transportationTypes = [
    ...TRANSPORTATION_TYPES,
    ...(transportationDraft.transportationType &&
    !(TRANSPORTATION_TYPES as readonly string[]).includes(
      transportationDraft.transportationType,
    )
      ? [transportationDraft.transportationType]
      : []),
  ];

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
    addSchoolRelationshipsForLinks(youthId, result.value);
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

  const suggestedLine = !level
    ? "Set the academic level in Grade & Matriculation to see suggested courses."
    : suggestedCount === 0
      ? `No courses are suggested for ${level}.`
      : `${suggestedCount} course${suggestedCount === 1 ? " is" : "s are"} suggested for ${level}.`;
  const levelNotActive = !!level && !!school && !isLevelActive(school, level);
  const progressRows: [string, string, React.ReactNode?][] = [
    [
      "Academic level",
      level,
      levelNotActive ? <Badge variant="warning">Not active at this school</Badge> : null,
    ],
    ["Status", progress.status],
    ["Graduated", progress.graduated],
    ["Matriculation", progress.matriculation],
    ...(progress.matriculation === "Post Secondary"
      ? ([
          ["Post Secondary", progress.postSecondary],
          ["Post Secondary Comments", progress.postSecondaryComments],
        ] as [string, string][])
      : []),
  ];
  const viewGradesButton = (course: AssignedCourseRecord) => (
    <Button
      variant="link"
      size="inline"
      className="max-md:min-h-11 max-md:self-start"
      aria-label={`View grades for ${course.courseName}`}
      onClick={() => setGradesCourse(course)}
    >
      View grades
    </Button>
  );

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
              {enrolledOn && (
                <p className="mb-2 slds-text-3 text-[var(--slds-g-color-text-weak)] max-md:mb-0">
                  Enrolled automatically on {formatIsoMdy(enrolledOn)}
                </p>
              )}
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

          {/* Courses (Screens 06–09) */}
          <TabsContent value="courses">
            {noTerm || !selectedTerm ? noTermBody : termCourses.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-10 text-center">
                <p className="slds-text-5 font-semibold">No courses assigned yet</p>
                <p className="slds-text-4 text-[var(--slds-g-color-text-weak)]">
                  {suggestedLine}
                </p>
                {!locked && (
                  <Button className="mt-2" onClick={() => setAssignOpen(true)}>
                    Assign courses
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="slds-text-5 font-semibold">
                    Assigned courses ({termCourses.length})
                  </h3>
                  {!locked && (
                    <Button variant="outline-primary" onClick={() => setAssignOpen(true)}>
                      Assign courses
                    </Button>
                  )}
                </div>
                {isMobile ? (
                  <MobileCardList label="Assigned courses">
                    {termCourses.map((course) => (
                      <MobileRecordCard
                        key={course.id}
                        title={course.courseName}
                        fields={[["Subject", course.subject]]}
                        actions={viewGradesButton(course)}
                      />
                    ))}
                  </MobileCardList>
                ) : (
                  <div className="overflow-x-auto rounded-[8px] border">
                    <Table aria-label="Assigned courses">
                      <TableHeader>
                        <TableRow>
                          <TableHead>Course name</TableHead>
                          <TableHead>Subject</TableHead>
                          <TableHead>Grades</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {termCourses.map((course) => (
                          <TableRow key={course.id}>
                            <TableCell>{course.courseName}</TableCell>
                            <TableCell>{course.subject}</TableCell>
                            <TableCell>{viewGradesButton(course)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
            )}
          </TabsContent>

          {/* Grade & Matriculation (Screens 10–11) */}
          <TabsContent value="grade">
            {noTerm || !selectedTerm ? noTermBody : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="slds-text-5 font-semibold">Grade and progress</h3>
                  {!locked && (
                    <Button variant="outline-primary" onClick={() => setEditProgressOpen(true)}>
                      Edit
                    </Button>
                  )}
                </div>
                <dl className="divide-y rounded-[8px] border">
                  {progressRows.map(([label, value, extra]) => (
                    <div
                      key={label}
                      className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-4 px-4 py-3 max-md:grid-cols-1 max-md:gap-1"
                    >
                      <dt className="slds-text-4 text-[var(--slds-g-color-text-weak)]">{label}</dt>
                      <dd className="flex min-w-0 flex-wrap items-center gap-2 slds-text-4 font-semibold break-words">
                        {value || "Not set"}
                        {extra}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </TabsContent>

          {/* Report Cards (Part D2) — per term: Enter / Edit / View */}
          <TabsContent value="reportCards">
            {noTerm || !selectedTerm || !school ? noTermBody : (
              <ReportCardsTab
                key={selectedTerm.id}
                youthId={youthId ?? ""}
                school={school}
                term={selectedTerm}
                assigned={termCourses}
                editable={!locked && !!youthId}
              />
            )}
          </TabsContent>

          {/* Transportation (Screen 14) — US 20232 School Transportation
              Details, per youth + school + term */}
          <TabsContent value="transportation">
            {noTerm || !selectedTerm ? noTermBody : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="slds-text-5 font-semibold">
                    School transportation · {selectedTerm.term}
                  </h3>
                  {!locked && canCopyPrevious && previousDetails && (
                    <Button
                      variant="link"
                      size="inline"
                      className="max-md:min-h-11"
                      onClick={() => setTransportationDraft({ ...previousDetails })}
                    >
                      Copy from previous term
                    </Button>
                  )}
                </div>
                <fieldset disabled={locked} className="min-w-0">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="min-w-0 space-y-1.5">
                      <label htmlFor="transport-departure-time" className={FIELD_LABEL}>
                        EXPECTED DEPARTURE TIME
                      </label>
                      <TimeInput
                        id="transport-departure-time"
                        value={transportationDraft.departureTime}
                        onChange={(v) => updateTransportation("departureTime", v)}
                        placeholder="h:mm AM/PM"
                        surface="base"
                      />
                    </div>
                    <div className="min-w-0 space-y-1.5">
                      <label htmlFor="transport-return-time" className={FIELD_LABEL}>
                        EXPECTED RETURN TIME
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
                    <div className="min-w-0 space-y-1.5">
                      <label htmlFor="transport-type" className={FIELD_LABEL}>
                        TRANSPORTATION TYPE
                      </label>
                      <Select
                        value={transportationDraft.transportationType}
                        onValueChange={(v) => updateTransportation("transportationType", v)}
                        disabled={locked}
                      >
                        <SelectTrigger id="transport-type" className="w-full">
                          <SelectValue placeholder="Select an option" />
                        </SelectTrigger>
                        <SelectContent>
                          {transportationTypes.map((t) => (
                            <SelectItem key={t} value={t}>
                              {t}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="min-w-0 space-y-1.5">
                      <label htmlFor="transport-notes" className={FIELD_LABEL}>
                        NOTES
                      </label>
                      <Input
                        id="transport-notes"
                        size="md"
                        value={transportationDraft.transportationNotes}
                        onChange={(e) => updateTransportation("transportationNotes", e.target.value)}
                        placeholder="Enter transportation notes"
                      />
                    </div>
                  </div>
                </fieldset>
                {!locked && (
                  <div className="flex flex-wrap items-center gap-3">
                    <Button
                      disabled={!transportationDirty || returnTimeError}
                      onClick={handleSaveTransportation}
                    >
                      Save
                    </Button>
                    <p className="slds-text-4 text-[var(--slds-g-color-text-weak)]">
                      Return time must be after departure time.
                    </p>
                  </div>
                )}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>

      {/* Courses + Grade & Matriculation dialogs (selected school + term) */}
      {assignOpen && !locked && youthId && school && selectedTerm && (
        <AssignCoursesDialog
          youthId={youthId}
          school={school}
          term={selectedTerm}
          level={level}
          assigned={termCourses}
          onClose={() => setAssignOpen(false)}
        />
      )}
      {gradesCourse && selectedTerm && (
        <CourseGradesDialog
          course={gradesCourse}
          term={selectedTerm}
          reportCards={reportCards}
          onClose={() => setGradesCourse(null)}
        />
      )}
      {editProgressOpen && !locked && youthId && school && selectedTerm && (
        <GradeProgressDialog
          youthId={youthId}
          youthName={youthName}
          school={school}
          term={selectedTerm}
          current={progress}
          caseDetailsGrade={caseDetailsGrade}
          onClose={() => setEditProgressOpen(false)}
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

      {dialogs}
    </Card>
  );
}
