# Mercy Home — Global Implementation Guidelines

These rules apply to **every task** in this project without exception. Read and follow before writing any code.

---

## 1. Follow Requirements Strictly

- Implement **only** what is defined in the provided requirements, Figma designs, or acceptance criteria.
- **Never invent** APIs, schemas, backend behavior, business rules, workflows, or data structures.
- **Never add** hidden functionality, speculative features, or unsupported logic.
- If requirements are unclear: **stop, flag the ambiguity, and ask for clarification**. Do not guess.

---

## 2. SLDS 2 Compliance

All UI must align with Salesforce Lightning Design System 2 and Mercy Home's existing design tokens.

### Use these tokens — never hardcode values:
| Token | Use for |
|---|---|
| `var(--slds-g-color-text-default)` | Primary text |
| `var(--slds-g-color-text-weak)` | Labels, captions, metadata |
| `var(--slds-g-color-background-base)` | Page / card backgrounds |
| `var(--slds-g-color-background-alt)` | Table headers, alt rows |
| `var(--slds-g-color-border-base-1)` | All borders and dividers |
| `var(--slds-g-color-neutral-95)` | Disabled / secondary button backgrounds |
| `#145F33` | Mercy Home brand green — primary action buttons |
| `#c23934` | Required field asterisks, error states |
| `#0176d3` | Edit/info icon color |

### Typography — use SLDS classes, never Tailwind `text-*` or hardcoded px:
| Class | Size | Use for |
|---|---|---|
| `slds-form-label` | 12px, uppercase, tracking | All form field labels |
| `slds-text-4` | 13px | Form inputs, buttons |
| `slds-text-3` | 12px | Metadata, captions |
| `slds-text-6` | 16px | Body text |
| `slds-page-header-title` | 24px | Page titles |

### Avoid:
- Hardcoded hex colors (`#3e3e3c`, `#dddbda`, etc.) — use SLDS tokens instead
- Tailwind `text-sm`, `text-lg`, `text-[13px]` etc. — use SLDS utility classes
- Bootstrap, Material UI, or non-SLDS styling patterns
- Unapproved Tailwind overrides

---

## 3. Mercy Home Branding

- **Primary green**: `#145F33` (hover: `#0e4524`)
- **Fully rounded buttons**: `rounded-full` on all action buttons
- **Error/required red**: `#c23934`
- The experience should feel **calm, structured, human-centered, and emotionally considerate**
- Avoid: over-designed UI, heavy visual clutter, unnecessary motion, excessively dense layouts

---

## 4. Date & Time Input Standards

### Dates
- Format: **MM/DD/YYYY** (never `YYYY-MM-DD` in UI-facing inputs)
- Leading zeros must be preserved (`04/06/2026` not `4/6/2026`)
- Invalid dates must be prevented; partial entries need validation feedback

### Times
- Format: **12-hour clock — `hh:mm AM/PM`** (never 24-hour)
- Smart auto-formatting: typing `4` → `4:00 PM` (context-aware AM/PM)
- `430` → `4:30 PM`, `915` → `9:15 AM`, `12` → `12:00 PM`
- Allow manual AM/PM override; preserve keyboard accessibility

---

## 5. Form & Component Patterns

- **Form labels**: `slds-form-label` class + `color: var(--slds-g-color-text-weak)` + required asterisk in `#c23934`
- **Inputs**: `h-9 slds-text-4` + `borderColor: var(--slds-g-color-border-base-1)`
- **Spacing between label and input**: `space-y-1.5`
- **Buttons**: `rounded-full`, SLDS-compliant height (`h-9`), Mercy green for primary
- **Modals**: two-tab structure (Connection / Details) where applicable; `max-w-5xl`, `max-h-[90vh]`
- **Tables**: sticky headers, SLDS alt background on `thead`, hairline `border-b` rows
- **Empty states**: dashed border, centered text in `var(--slds-g-color-text-weak)`

---

## 6. UX Standards

- Match approved Figma behavior exactly
- Preserve layout consistency, information hierarchy, and interaction patterns
- Support responsive behavior (collapse grids at ~1000px)
- Maintain accessibility: keyboard nav, focus states, ARIA labels, semantic HTML, AA color contrast
- Respect the emotional sensitivity of Mercy Home workflows

---

## 7. Accessibility Floor

- Body text: AA contrast (4.5:1 minimum)
- Interactive elements: 3:1 contrast minimum, state communicated beyond color alone
- All form inputs must have associated `<Label>` with `htmlFor`
- All dialogs must have `aria-describedby`
- Logical tab order throughout

---

## 8. Code Quality

- **No hardcoded styles** — use tokens
- **No dead code** — remove unused state, handlers, imports
- **No duplicate logic** — reuse existing handlers and components
- **No temporary hacks** in production code
- Token-driven styling, clean architecture, minimal duplication

---

## 9. Verification Checklist (before any task is complete)

**Functional:**
- [ ] All acceptance criteria implemented
- [ ] Required fields validated
- [ ] Conditional logic working
- [ ] Error and edge cases handled
- [ ] Date/time formatting correct (MM/DD/YYYY, 12-hour)

**UX:**
- [ ] Figma alignment preserved
- [ ] Typography uses SLDS classes
- [ ] Spacing uses SLDS tokens
- [ ] Mercy green (`#145F33`) on primary actions
- [ ] Fully rounded buttons (`rounded-full`)

**Code:**
- [ ] No hardcoded hex colors
- [ ] No hardcoded font sizes
- [ ] No unused imports or state
- [ ] SLDS border tokens on all inputs

---

## 10. Final Rule

Before delivering any implementation, ask:

> Does this match acceptance criteria? Does it preserve UX intent? Does it follow SLDS 2? Does it align with Mercy Home branding? Does it avoid assumptions? Would it pass UX, engineering, and accessibility review?

If the answer to any of these is **no** — refine before delivery.
