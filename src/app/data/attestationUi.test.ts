// @vitest-environment jsdom
// US 20579 UI: Send for Attestation on the Documents Checklist (row action,
// bulk send, Attestation Status column, Attestation Details with resend and
// history, phone cards) and the youth's Documents tab — both screens read
// the same store and use the same dialogs, so a send on one shows on the
// other.
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { act, createElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { MemoryRouter } from "react-router"
import { DocumentsChecklistPanel } from "../components/admissions/DocumentsChecklistPanel"
import { YouthDocumentsArea } from "../components/admissions/youth-documents/YouthDocumentsArea"
import { youthScope } from "../lib/youthDocumentOwner"
import {
  __resetAttestationsForTest,
  getAttestationRequests,
  latestRequest,
} from "./attestationRequestStore"

const INFORMED = "consent-forms-1-yc-form-100-04-informed-consent-for-physical-and-mental-health-treatme"
const RUSH = "consent-forms-4-yc-form-100-26-rush-consent-form"
const COVID = "consent-forms-8-yc-form-460-01-covid-19-risks-procedures-and-expectations-18"

let host: HTMLDivElement
let root: Root
const width = window.innerWidth
const setWidth = (value: number) =>
  Object.defineProperty(window, "innerWidth", { configurable: true, value })

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
  ;(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Element.prototype.scrollIntoView ??= () => {}
  Element.prototype.hasPointerCapture ??= () => false
  setWidth(1280)
  __resetAttestationsForTest(true)
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  setWidth(width)
  __resetAttestationsForTest(true)
})

const click = (el: Element | null | undefined) => {
  expect(el).toBeTruthy()
  act(() => (el as HTMLElement).click())
}
const byText = (text: string, scope: ParentNode = document.body, sel = "button") =>
  [...scope.querySelectorAll(sel)].find((b) => b.textContent?.trim() === text) as HTMLElement | undefined
const dialog = () => document.body.querySelector('[role="dialog"]') as HTMLElement | null
const rowOf = (name: string) =>
  [...host.querySelectorAll("tbody tr")].find((tr) => tr.textContent?.includes(name)) as HTMLElement

const renderChecklist = () =>
  act(() => root.render(createElement(DocumentsChecklistPanel, { scope: youthScope("1") })))

describe("Documents Checklist", () => {
  it("Attestation Status column separate from Status; eligible rows get a checkbox and the action", () => {
    renderChecklist()
    const headers = [...host.querySelectorAll("thead th")].map((th) => th.textContent?.trim())
    expect(headers).toContain("Attestation Status")
    expect(headers).toContain("Status")
    const informed = rowOf("Informed Consent for Physical and Mental Health Treatment")
    expect(informed.textContent).toContain("Partially Attested")
    expect(informed.textContent).toContain("Pending") // the document Status is unchanged
    expect(byText("Send for Attestation", informed)).toBeTruthy()
    expect(byText("Upload", informed)).toBeTruthy()
    expect(rowOf("Publicity Release").textContent).toContain("Pending Attestation")
    expect(rowOf("Consent to Text and Email").textContent).toContain("Attested")
    expect(rowOf("Rush Consent Form").textContent).toContain("Not Sent")
    expect(informed.querySelector('[aria-label^="Select "]')).not.toBeNull()
  })

  it("bulk: tick two rows → Send for Attestation (2) → one block each; empty selection blocks", () => {
    renderChecklist()
    click(rowOf("Rush Consent Form").querySelector('[aria-label^="Select "]'))
    click(rowOf("COVID-19 Risks Procedures and Expectations 18+").querySelector('[aria-label^="Select "]'))
    click(byText("Send for Attestation (2)", host))
    const d = dialog()!
    expect(d.textContent).toContain("Send Documents for Attestation")
    const blocks = d.querySelectorAll('[aria-label^="YC-FORM"]')
    expect(blocks).toHaveLength(2)
    // Auto-filled: the youth and her mother, both ticked.
    expect(blocks[0].textContent).toContain("Emily Johnson")
    expect(blocks[0].textContent).toContain("Emily Bear")
    expect(blocks[0].textContent).toContain("Required Signatories")
    const boxes = blocks[0].querySelectorAll('[role="checkbox"]')
    expect([...boxes].every((b) => b.getAttribute("aria-checked") === "true")).toBe(true)
    // Untick both → the message, and sending is blocked.
    boxes.forEach((b) => click(b))
    expect(blocks[0].textContent).toContain("Select at least one recipient.")
    expect(byText("Send for Attestation", d)!.hasAttribute("disabled")).toBe(true)
    click(boxes[1])
    expect(byText("Send for Attestation", d)!.hasAttribute("disabled")).toBe(false)
    click(byText("Send for Attestation", d))
    expect(dialog()).toBeNull()
    const read = getAttestationRequests()
    if (read.status !== "ok") throw new Error()
    expect(latestRequest(read.requests, "1", RUSH)!.recipients.map((r) => r.name)).toEqual(["Emily Bear"])
    expect(latestRequest(read.requests, "1", COVID)!.recipients).toHaveLength(2)
    expect(rowOf("Rush Consent Form").textContent).toContain("Pending Attestation")
  })

  it("status opens Attestation Details: signatories, history newest first, resend to pending only", () => {
    renderChecklist()
    click(rowOf("Informed Consent for Physical and Mental Health Treatment").querySelector('button[aria-label^="Partially Attested"]'))
    const d = dialog()!
    expect(d.textContent).toContain("Attestation Details")
    expect(d.textContent).toContain("Attestation History")
    const tables = d.querySelectorAll("table")
    const signatories = [...tables[0].querySelectorAll("tbody tr")].map((tr) => tr.textContent)
    expect(signatories[0]).toMatch(/Emily Johnson.*Youth.*Attested.*\d{2}\/\d{2}\/2026 \d{1,2}:\d{2} (AM|PM)/)
    expect(signatories[1]).toMatch(/Emily Bear.*Parent\/Guardian.*Pending/)
    click(byText("Resend Attestation Request", d))
    const confirm = document.body.querySelector('[role="alertdialog"]')!
    expect(confirm.textContent).toContain("Resend to: Emily Bear (Parent/Guardian)")
    click(byText("Resend Attestation Request", confirm))
    const read = getAttestationRequests()
    if (read.status !== "ok") throw new Error()
    const r = latestRequest(read.requests, "1", INFORMED)!
    expect(r.events.map((e) => e.action)).toEqual(["Sent", "Resent", "Resent"])
    expect(r.events.at(-1)!.recipients).toEqual(["rel-101"])
  })

  it("phone (390): cards with Attestation Status and Send for Attestation in the ⋯ menu", () => {
    setWidth(390)
    renderChecklist()
    expect(host.querySelector("table")).toBeNull()
    const card = [...host.querySelectorAll("li")].find((li) =>
      li.textContent?.includes("Informed Consent for Physical and Mental Health Treatment"),
    )!
    expect(card.textContent).toContain("Attestation Status")
    expect(card.textContent).toContain("Partially Attested")
    expect(card.querySelector('button[aria-label*="Informed Consent"]')).not.toBeNull()
    // The row's controls are all on the card.
    expect(byText("Upload", card)).toBeTruthy()
    expect(byText("N/A", card)).toBeTruthy()
  })
})

describe("Documents tab: the same request as the Checklist", () => {
  const renderDocuments = async () => {
    await act(async () => {
      root.render(
        createElement(
          MemoryRouter,
          null,
          createElement(YouthDocumentsArea, { youthId: "1", youthName: "Emily Johnson" }),
        ),
      )
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })
  }

  it("shows the seeded status and a send from the Checklist", async () => {
    await renderDocuments()
    const headers = [...host.querySelectorAll("thead th")].map((th) => th.textContent?.trim())
    expect(headers).toContain("Attestation Status")
    expect(rowOf("Informed Consent for Physical and Mental Health Treatment").textContent).toContain("Partially Attested")
    expect(rowOf("Consent to Text and Email").textContent).toContain("Attested")
    expect(rowOf("Demo Consent (annual)").textContent).toContain("Not Sent")

    // Send from the Documents tab → the Checklist shows it too.
    click(byText("Send for Attestation", rowOf("Demo Consent (annual)")))
    click(byText("Send for Attestation", dialog()!))
    expect(rowOf("Demo Consent (annual)").textContent).toContain("Pending Attestation")

    // Resend from the Checklist's details → the Documents tab history shows it.
    act(() => root.unmount())
    root = createRoot(host)
    renderChecklist()
    click(rowOf("Informed Consent for Physical and Mental Health Treatment").querySelector('button[aria-label^="Partially Attested"]'))
    click(byText("Resend Attestation Request", dialog()!))
    click(byText("Resend Attestation Request", document.body.querySelector('[role="alertdialog"]')!))
    click(byText("Close", dialog()!))
    act(() => root.unmount())
    root = createRoot(host)
    await renderDocuments()
    click(rowOf("Informed Consent for Physical and Mental Health Treatment").querySelector('button[aria-label^="Partially Attested"]'))
    const history = dialog()!.querySelectorAll("table")[1]
    const resends = history.querySelector("tbody tr")!.lastElementChild!.textContent!
    expect(resends.split(",")).toHaveLength(2)
  })
})
