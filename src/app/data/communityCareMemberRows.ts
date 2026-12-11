// Community Care "My Members" rows, moved as-is from
// components/pages/CommunityCareMemberPage.tsx (which re-exports them) so
// data modules such as communityCareTaskStore can use them without
// importing a page component (that import formed a circular dependency).

const pad2 = (n: number) => String(n).padStart(2, "0")
const isLeapYear = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0

/** Demo DOB (MM/DD/YYYY) whose birthday falls `days` from today, so the
 *  Upcoming Birthdays card can be demoed on any day (Community care 001). */
function demoDob(days: number, birthYear: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  const month = d.getMonth() + 1
  const day = month === 2 && d.getDate() === 29 && !isLeapYear(birthYear) ? 28 : d.getDate()
  return `${pad2(month)}/${pad2(day)}/${birthYear}`
}

// My Members: the Community Care Staff working with Community Care
// members, with their relationship role. Each name links to the member's
// Constituent Profile through `constituentId` (data/mockConstituents.ts).
export const MEMBER_ROWS = [
  { id: 1, constituentId: 9411, name: "Maya Patel", relationship: "Housing Coordinator", program: "Community Care Therapy", lastContact: "11/05/2026", dob: "03/14/1990" },
  { id: 2, constituentId: 9412, name: "Dr. Samuel Brooks", relationship: "Therapist", program: "Community Care Housing", lastContact: "11/02/2026", dob: "07/22/1978" },
  { id: 3, constituentId: 9413, name: "Jordan Ellis", relationship: "Vocation Coach", program: "Community Care Employment", lastContact: "10/30/2026", dob: "01/09/1995" },
  { id: 4, constituentId: 9414, name: "Rachel Nguyen", relationship: "Care Manager", program: "Mentoring", lastContact: "10/27/2026", dob: demoDob(0, 1987) },
  { id: 5, constituentId: 9415, name: "Carlos Mendoza", relationship: "Vocation Coach", program: "Community Care - Care Management", lastContact: "10/24/2026", dob: "05/30/1983" },
  { id: 6, constituentId: 9416, name: "Aisha Robinson", relationship: "Care Manager", program: "Community Care Scholar", lastContact: "10/21/2026", dob: "09/18/1991" },
  { id: 7, constituentId: 9417, name: "Kevin O'Brien", relationship: "Housing Coordinator", program: "Community Care - Care Coordination", lastContact: "10/18/2026", dob: "04/02/1976" },
  { id: 8, constituentId: 9418, name: "Dr. Lena Fischer", relationship: "Therapist", program: "Community Care Therapy", lastContact: "10/15/2026", dob: "06/11/1981" },
  { id: 9, constituentId: 9419, name: "Tasha Coleman", relationship: "Vocation Coach", program: "Community Care Housing", lastContact: "10/12/2026", dob: demoDob(3, 1993) },
  { id: 10, constituentId: 9420, name: "Brian Okafor", relationship: "Housing Coordinator", program: "Community Care Employment", lastContact: "10/09/2026", dob: "08/25/1985" },
  { id: 11, constituentId: 9421, name: "Megan Walsh", relationship: "Vocation Coach", program: "Mentoring", lastContact: "10/06/2026", dob: "02/14/1992" },
  { id: 12, constituentId: 9422, name: "Dr. Arjun Mehta", relationship: "Therapist", program: "Community Care - Care Management", lastContact: "10/03/2026", dob: "02/29/1988" },
  { id: 13, constituentId: 9423, name: "Lauren Diaz", relationship: "Housing Coordinator", program: "Community Care Scholar", lastContact: "09/30/2026", dob: "10/05/1989" },
  { id: 14, constituentId: 9424, name: "Marcus Webb", relationship: "Vocation Coach", program: "Community Care - Care Coordination", lastContact: "09/27/2026", dob: "12/27/1980" },
  { id: 15, constituentId: 9425, name: "Hannah Lindqvist", relationship: "Care Manager", program: "Community Care Therapy", lastContact: "09/24/2026", dob: demoDob(9, 1979) },
  { id: 16, constituentId: 9426, name: "Dr. Olivia Grant", relationship: "Therapist", program: "Community Care Housing", lastContact: "09/21/2026", dob: "03/03/1974" },
  { id: 17, constituentId: 9427, name: "Darnell Price", relationship: "Care Manager", program: "Community Care Employment", lastContact: "09/18/2026", dob: "07/07/1986" },
  { id: 18, constituentId: 9428, name: "Sofia Castillo", relationship: "Vocation Coach", program: "Mentoring", lastContact: "09/15/2026", dob: "01/21/1997" },
  { id: 19, constituentId: 9429, name: "Ryan Gallagher", relationship: "Housing Coordinator", program: "Community Care - Care Management", lastContact: "09/12/2026", dob: "05/16/1984" },
  { id: 20, constituentId: 9430, name: "Dr. Nadia Rahman", relationship: "Therapist", program: "Community Care Scholar", lastContact: "09/09/2026", dob: "09/29/1982" },
  { id: 21, constituentId: 9431, name: "Erin McCarthy", relationship: "Care Manager", program: "Community Care - Care Coordination", lastContact: "11/05/2026", dob: "04/19/1994" },
  { id: 22, constituentId: 9432, name: "Victor Alvarez", relationship: "Housing Coordinator", program: "Community Care Therapy", lastContact: "11/02/2026", dob: demoDob(17, 1988) },
  { id: 23, constituentId: 9433, name: "Jasmine Holt", relationship: "Vocation Coach", program: "Community Care Housing", lastContact: "10/30/2026", dob: "06/30/1996" },
  { id: 24, constituentId: 9434, name: "Dr. Peter Novak", relationship: "Therapist", program: "Community Care Employment", lastContact: "10/27/2026", dob: "10/26/1971" },
  { id: 25, constituentId: 9435, name: "Monica Reyes", relationship: "Housing Coordinator", program: "Mentoring", lastContact: "10/24/2026", dob: "08/08/1990" },
  { id: 26, constituentId: 9436, name: "Trevor Banks", relationship: "Care Manager", program: "Community Care - Care Management", lastContact: "10/21/2026", dob: "12/19/1987" },
  { id: 27, constituentId: 9437, name: "Alicia Romero", relationship: "Vocation Coach", program: "Community Care Scholar", lastContact: "10/18/2026", dob: "03/25/1993" },
  { id: 28, constituentId: 9438, name: "Dr. Grace Chen", relationship: "Therapist", program: "Community Care - Care Coordination", lastContact: "10/15/2026", dob: "11/02/1977" },
  { id: 29, constituentId: 9439, name: "Isaac Turner", relationship: "Vocation Coach", program: "Community Care Therapy", lastContact: "10/12/2026", dob: "01/31/1999" },
  { id: 30, constituentId: 9440, name: "Bianca Morales", relationship: "Care Manager", program: "Community Care Housing", lastContact: "10/09/2026", dob: demoDob(28, 1985) },
  { id: 31, constituentId: 9441, name: "Owen Fitzgerald", relationship: "Housing Coordinator", program: "Community Care Employment", lastContact: "10/06/2026", dob: "07/14/1980" },
  { id: 32, constituentId: 9442, name: "Dr. Keisha Barnes", relationship: "Therapist", program: "Mentoring", lastContact: "10/03/2026", dob: "05/05/1975" },
  { id: 33, constituentId: 9443, name: "Natalie Brooks", relationship: "Care Manager", program: "Community Care - Care Management", lastContact: "09/30/2026", dob: "10/12/1991" },
].map((r) => ({
  ...r,
  roles: ["Community Care Staff"] as string[],
  assigned: "You",
  // PROTOTYPE: a placeholder email built from the name (the same one their
  // Constituent record holds), used by the Community Care Event Copy
  // emails / Export attendee list.
  email: `${r.name.replace(/^Dr\.\s+/, "").toLowerCase().replace(/[^a-z\s]/g, "").trim().replace(/\s+/g, ".")}@example.com`,
}))
// `program` holds the member's Community Need (COMMUNITY_NEED_OPTIONS),
// shown as "Community Need" (Community care 001, PROTOTYPE values).
