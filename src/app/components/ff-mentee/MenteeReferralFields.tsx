// Friends First Mentee Referral form body (US 20002), shared by the referral
// modal (MenteeReferralDialog, US 20236) and the mentee record's Mentee
// Referral section (US 20040). Extracted as-is from the modal: program
// toggle, Staff Recommendation, General / Referral Questions tabs with the
// CB / SB / WB field rules, staff-only Staff Observations and Details
// History. The caller owns the draft, errors, tab and the save actions.

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ClipboardList,
  Plus,
  Trash2,
} from "@/app/lib/lucide-icons";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "../ui/alert";
import { Button } from "../ui/button";
import { Card, CardContent } from "../ui/card";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { DateInput } from "../ui/date-input";
import { TimeInput } from "../ui/time-input";
import { EmptyState } from "../ui/empty-state";
import { FieldError, FieldLabel } from "../ui/field";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "../ui/toggle-group";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../ui/tabs";
import { GroupSection } from "./IntakeQuestionnaire";
import type { FFReferralFailure } from "../../data/ffMenteeStore";
import {
  GLOBAL_FIELDS,
  SUPPORT_LEVELS,
  calcAge,
  isRefRequired,
  refCellId,
  refFieldId,
  refGridAddId,
  referralValues,
  showsStaffRecommendation,
  visibleRefGroups,
  visibleRefItems,
  type RefCtx,
  type RefError,
  type RefField,
  type RefGrid,
  type RefGroup,
  type RefTab,
} from "../../data/ffReferralDefinitions";
import { newRowId } from "../../data/ffMenteeIntake";
import {
  SUB_PROGRAMMES,
  type FFGridRow,
  type FFReferralRecord,
  type FFSubProgramme,
} from "../../data/mockFriendsFirstData";

const HELP = "slds-text-3 text-[var(--slds-g-color-text-weak)]";

/** The editable part of a referral. */
export interface ReferralFormValues {
  program: FFSubProgramme | "";
  values: Record<string, string>;
  grids: Record<string, FFGridRow[]>;
}

/** Form values as saved on a referral (older top-level fields included). */
export const referralFormOf = (
  r: FFReferralRecord,
): ReferralFormValues => ({
  program: r.recommendedProgram,
  values: referralValues(r),
  grids: r.grids ?? {},
});

export const REFERRAL_FAILURE_TEXT: Record<FFReferralFailure, string> =
  {
    storage:
      "Browser storage could not be written. Your entries are still on this page — try again.",
    unreadable:
      "Saved Friends First data could not be read, so saving is disabled to avoid overwriting it. Contact support.",
    invalid: "Complete the highlighted fields.",
    locked: "This referral can't be changed in its current status.",
    "not-found": "This referral could not be found.",
    identity:
      "Mentee Name and Recommended Program Type are required before a mentee can be created.",
  };

/**
 * Moves focus to a field after its tab panel has mounted. Returns the
 * function that requests it.
 */
export function useFocusAfterRender(tab: RefTab) {
  const [focusId, setFocusId] = useState<string | null>(null);
  useEffect(() => {
    if (!focusId) return;
    const raf = requestAnimationFrame(() => {
      const el = document.getElementById(focusId);
      if (el) {
        el.scrollIntoView({ block: "center" });
        el.focus({ preventScroll: true });
      }
      setFocusId(null);
    });
    return () => cancelAnimationFrame(raf);
  }, [focusId, tab]);
  return setFocusId;
}

/** Long question prompts span both columns. */
const isQuestion = (label: string) =>
  label.length > 40 || label.trim().endsWith("?");

export interface MenteeReferralFieldsProps {
  form: ReferralFormValues;
  /** Applies a change to the caller's draft. */
  onFormChange: (
    update: (f: ReferralFormValues) => ReferralFormValues,
  ) => void;
  errors: RefError[];
  onErrorsChange: (
    update: (es: RefError[]) => RefError[],
  ) => void;
  tab: RefTab;
  onTabChange: (tab: RefTab) => void;
  /** Error summary link: switch tab and focus the field. */
  onErrorSelect: (e: RefError) => void;
  /** Read-only (e.g. a Closed referral in the modal). */
  locked: boolean;
  canStaff: boolean;
  /** Saved Details History of the referral (CB only). */
  history: NonNullable<FFReferralRecord["detailsHistory"]>;
  unreadable: boolean;
  /** Ends the error summary title, e.g. "submitted" or "saved". */
  errorAction?: string;
}

export function MenteeReferralFields({
  form,
  onFormChange,
  errors,
  onErrorsChange,
  tab,
  onTabChange,
  onErrorSelect,
  locked,
  canStaff,
  history,
  unreadable,
  errorAction = "submitted",
}: MenteeReferralFieldsProps) {
  const errorMap = useMemo(
    () =>
      Object.fromEntries(errors.map((e) => [e.id, e.message])),
    [errors],
  );
  const ctx: RefCtx = {
    program: form.program,
    values: form.values,
    canStaff,
  };

  const setValue = (key: string, v: string) => {
    onFormChange((d) => ({
      ...d,
      values: { ...d.values, [key]: v },
    }));
    if (errorMap[refFieldId(key)])
      onErrorsChange((es) =>
        es.filter((e) => e.id !== refFieldId(key)),
      );
  };
  const setRows = (key: string, rows: FFGridRow[]) =>
    onFormChange((d) => ({
      ...d,
      grids: { ...d.grids, [key]: rows },
    }));

  // ── Field rendering ──

  const describe = (...ids: (string | false | undefined)[]) =>
    ids.filter(Boolean).join(" ") || undefined;

  const renderField = (field: RefField, context: string) => {
    const id = refFieldId(field.key);
    const v = form.values[field.key] ?? "";
    const required = isRefRequired(field, ctx);
    const err = errorMap[id];
    const invalid = !!err || undefined;
    const errId = err ? `${id}-error` : undefined;
    const helpId = field.help ? `${id}-help` : undefined;
    const describedBy = describe(errId, helpId);
    const wide =
      field.type === "long" ||
      field.type === "level" ||
      isQuestion(field.label);

    if (field.type === "age") {
      const age = calcAge(form.values.candidateDob ?? "");
      return (
        <div key={field.key}>
          <FieldLabel htmlFor={id}>{field.label}</FieldLabel>
          <Input
            id={id}
            size="md"
            readOnly
            value={age === null ? "" : `${age}`}
            placeholder="Calculated from birthdate"
          />
        </div>
      );
    }

    if (field.type === "level") {
      const labelId = `${id}-label`;
      return (
        <div key={field.key} className="sm:col-span-2">
          <FieldLabel
            id={labelId}
            required={required}
            error={!!err}
          >
            {field.label}
            <span className="sr-only"> — {context}</span>
          </FieldLabel>
          <ToggleGroup
            type="single"
            variant="brand"
            disabled={locked}
            value={v}
            onValueChange={(val) => setValue(field.key, val)}
            aria-labelledby={labelId}
            aria-describedby={describedBy}
          >
            {SUPPORT_LEVELS.map((level, i) => (
              <ToggleGroupItem
                key={level}
                value={level}
                // Error focus target: the selected item, else the first.
                id={
                  (v ? v === level : i === 0) ? id : undefined
                }
                aria-invalid={invalid}
              >
                {level}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <FieldError id={`${id}-error`}>{err}</FieldError>
        </div>
      );
    }

    let control: React.ReactNode;
    switch (field.type) {
      case "long":
        control = (
          <Textarea
            id={id}
            size="md"
            rows={3}
            disabled={locked}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            value={v}
            onChange={(e) =>
              setValue(field.key, e.target.value)
            }
          />
        );
        break;
      case "date":
        control = (
          <DateInput
            id={id}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            disabled={locked}
            value={v}
            onChange={(val) => setValue(field.key, val)}
          />
        );
        break;
      case "time":
        control = (
          <TimeInput
            id={id}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            disabled={locked}
            value={v}
            onChange={(val) => setValue(field.key, val)}
          />
        );
        break;
      default:
        control = (
          <Input
            id={id}
            size="md"
            disabled={locked}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            type={
              field.type === "email"
                ? "email"
                : field.type === "phone" ||
                    field.type === "extension"
                  ? "tel"
                  : "text"
            }
            inputMode={
              field.type === "extension"
                ? "numeric"
                : field.type === "phone"
                  ? "tel"
                  : undefined
            }
            autoComplete="off"
            value={v}
            onChange={(e) =>
              setValue(field.key, e.target.value)
            }
          />
        );
    }
    return (
      <div
        key={field.key}
        className={wide ? "sm:col-span-2" : undefined}
      >
        <FieldLabel
          htmlFor={id}
          required={required}
          error={!!err}
        >
          {field.label}
          <span className="sr-only"> — {context}</span>
        </FieldLabel>
        {control}
        {field.help && (
          <p id={helpId} className={`${HELP} mt-1`}>
            {field.help}
          </p>
        )}
        <FieldError id={`${id}-error`}>{err}</FieldError>
      </div>
    );
  };

  const renderGrid = (grid: RefGrid) => {
    const rows = form.grids[grid.key] ?? [];
    const update = (
      rowId: string,
      col: string,
      val: string,
    ) =>
      setRows(
        grid.key,
        rows.map((r) =>
          r.id === rowId ? { ...r, [col]: val } : r,
        ),
      );
    return (
      <fieldset
        key={grid.key}
        className="sm:col-span-2 space-y-3"
      >
        <legend>
          <FieldLabel>{grid.label}</FieldLabel>
        </legend>
        {rows.length === 0 && (
          <p className={HELP}>No authorizations added.</p>
        )}
        {rows.map((row, i) => (
          <Card key={row.id} variant="section">
            <CardContent
              size="sm"
              className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_2fr_auto] gap-3 items-end"
            >
              {grid.columns.map((c) => {
                const cid = refCellId(grid.key, row.id, c.key);
                return (
                  <div key={c.key}>
                    <FieldLabel htmlFor={cid}>
                      {c.label}
                      <span className="sr-only">
                        , authorization {i + 1}
                      </span>
                    </FieldLabel>
                    {c.type === "date" ? (
                      <DateInput
                        id={cid}
                        disabled={locked}
                        value={row[c.key] ?? ""}
                        onChange={(val) =>
                          update(row.id, c.key, val)
                        }
                      />
                    ) : (
                      <Input
                        id={cid}
                        size="md"
                        disabled={locked}
                        value={row[c.key] ?? ""}
                        onChange={(e) =>
                          update(row.id, c.key, e.target.value)
                        }
                      />
                    )}
                  </div>
                );
              })}
              {!locked && (
                <Button
                  type="button"
                  variant="ghost-destructive"
                  size="icon"
                  aria-label={`Remove authorization ${i + 1}`}
                  onClick={() =>
                    setRows(
                      grid.key,
                      rows.filter((r) => r.id !== row.id),
                    )
                  }
                >
                  <Trash2 />
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
        {!locked && (
          <Button
            id={refGridAddId(grid.key)}
            type="button"
            variant="outline"
            onClick={() =>
              setRows(grid.key, [
                ...rows,
                {
                  id: newRowId(),
                  dateSent: "",
                  dateReceived: "",
                  consentWith: "",
                },
              ])
            }
          >
            <Plus />
            {grid.addLabel}
          </Button>
        )}
      </fieldset>
    );
  };

  const renderGroup = (g: RefGroup, first: boolean) => (
    <GroupSection key={g.id} title={g.title} first={first}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {visibleRefItems(g, ctx).map((item) =>
          item.kind === "grid"
            ? renderGrid(item)
            : renderField(item, g.title),
        )}
        {g.staffOnly &&
          form.program === "Community-Based" && (
            <div>
              <FieldLabel htmlFor="rf-so-program">
                Recommended Program Type
              </FieldLabel>
              <Input
                id="rf-so-program"
                size="md"
                readOnly
                value={form.program}
              />
            </div>
          )}
      </div>
    </GroupSection>
  );

  const programId = refFieldId(GLOBAL_FIELDS.program);
  const programErr = errorMap[programId];
  const tabErrors = (t: RefTab) =>
    errors.filter((e) => e.tab === t).length;
  const tabLabel = (t: RefTab, name: string) =>
    tabErrors(t) ? `${name} (${tabErrors(t)})` : name;
  const noProgram = (what: string) => (
    <div className="p-6">
      <EmptyState
        icon={ClipboardList}
        title="Select a program"
        description={`Choose a Recommended Program Type above to see ${what}.`}
      />
    </div>
  );

  return (
    <>
      {(unreadable || errors.length > 0) && (
        <div className="space-y-4 px-6 pt-5">
          {unreadable && (
            <Alert variant="error">
              <AlertCircle />
              <AlertTitle>Saving is unavailable</AlertTitle>
              <AlertDescription>
                {REFERRAL_FAILURE_TEXT.unreadable}
              </AlertDescription>
            </Alert>
          )}

          {errors.length > 0 && (
            <Alert variant="error">
              <AlertCircle />
              <AlertTitle>
                {errors.length === 1
                  ? "1 field needs attention"
                  : `${errors.length} fields need attention`}{" "}
                before this referral can be {errorAction}.
              </AlertTitle>
              <AlertDescription>
                <ul className="list-disc pl-5">
                  {errors.slice(0, 8).map((e) => (
                    <li key={e.id}>
                      <Button
                        type="button"
                        variant="link"
                        size="xs"
                        onClick={() => onErrorSelect(e)}
                      >
                        {e.label}
                        {e.tab
                          ? ` (${e.tab === "general" ? "General" : "Referral Questions"})`
                          : ""}
                      </Button>
                      {" — "}
                      {e.message}
                    </li>
                  ))}
                  {errors.length > 8 && (
                    <li>and {errors.length - 8} more.</li>
                  )}
                </ul>
              </AlertDescription>
            </Alert>
          )}
        </div>
      )}

      <GroupSection title="Program Recommendation" first>
        <div className="space-y-4">
          <div>
            <FieldLabel
              id={`${programId}-label`}
              required
              error={!!programErr}
            >
              Recommended Program Type
            </FieldLabel>
            <ToggleGroup
              type="single"
              variant="brand"
              size="lg"
              disabled={locked}
              value={form.program}
              onValueChange={(p) => {
                // Single choice: re-clicking the selection keeps it.
                if (!p) return;
                onFormChange((d) => ({
                  ...d,
                  program: p as FFSubProgramme,
                }));
                onErrorsChange((es) =>
                  es.filter((e) => e.id !== programId),
                );
              }}
              aria-labelledby={`${programId}-label`}
              aria-describedby={
                programErr
                  ? `${programId}-error`
                  : undefined
              }
            >
              {SUB_PROGRAMMES.map((p, i) => (
                <ToggleGroupItem
                  key={p}
                  value={p}
                  // Error focus target: the selected item, else the first.
                  id={
                    (
                      form.program
                        ? form.program === p
                        : i === 0
                    )
                      ? programId
                      : undefined
                  }
                  aria-invalid={!!programErr || undefined}
                >
                  {p}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <FieldError id={`${programId}-error`}>
              {programErr}
            </FieldError>
          </div>
          {showsStaffRecommendation(form.program) &&
            renderField(
              {
                kind: "field",
                key: GLOBAL_FIELDS.staffRecommendation,
                label: "Staff Recommendation",
                type: "long",
              },
              "Program Recommendation",
            )}
        </div>
      </GroupSection>

      <div className="border-t border-[var(--slds-g-color-border-base-1)]">
        <Tabs
          value={tab}
          onValueChange={(t) => onTabChange(t as RefTab)}
        >
          <div className="px-6 pt-4">
            <TabsList aria-label="Referral sections">
              <TabsTrigger value="general">
                {tabLabel("general", "General")}
              </TabsTrigger>
              <TabsTrigger value="questions">
                {tabLabel(
                  "questions",
                  "Referral Questions",
                )}
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="general">
            {!form.program ? (
              noProgram("the fields for this referral")
            ) : (
              <>
                {visibleRefGroups(ctx, "general").map(
                  (g, i) => renderGroup(g, i === 0),
                )}
                {form.program === "Community-Based" && (
                  <GroupSection title="Details History">
                    <div className="space-y-3">
                      {history.length === 0 ? (
                        <p className={HELP}>
                          No details history recorded.
                        </p>
                      ) : (
                        <ol
                          className="space-y-3"
                          aria-label="Details history, newest first"
                        >
                          {[...history]
                            .reverse()
                            .map((h) => (
                              <li key={h.id}>
                                <Card
                                  variant="section"
                                  surface="alt"
                                >
                                  <CardContent
                                    size="xs"
                                    className="slds-text-4 space-y-1"
                                  >
                                    <p className="font-semibold">
                                      Saved {h.savedAt}
                                    </p>
                                    <ul>
                                      {h.changes.map(
                                        (c) => (
                                          <li key={c.key}>
                                            <span className="text-[var(--slds-g-color-text-weak)]">
                                              {c.label}:
                                            </span>{" "}
                                            {c.from
                                              ? `${c.from} → `
                                              : ""}
                                            {c.to ||
                                              "(cleared)"}
                                          </li>
                                        ),
                                      )}
                                    </ul>
                                  </CardContent>
                                </Card>
                              </li>
                            ))}
                        </ol>
                      )}
                      <p className={HELP}>
                        Changes to Contact Details and
                        Follow Up are recorded here each
                        time the referral is saved.
                      </p>
                    </div>
                  </GroupSection>
                )}
              </>
            )}
          </TabsContent>

          <TabsContent value="questions">
            {!form.program
              ? noProgram("the referral questions")
              : visibleRefGroups(ctx, "questions").map(
                  (g, i) => renderGroup(g, i === 0),
                )}
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}
