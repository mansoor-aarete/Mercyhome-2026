import { isTransitioningRoleActive } from "./transitioningRoleStore";
import { roleOverrideDecision } from "./constituentRoleOverrideStore";

export interface Constituent {
  id: number;
  name: string;
  type: "Individual" | "Organization";
  role:
    | "Organization"
    | "Community Referral Organization"
    | "Employer"
    | "PSO Organization"
    | "School"
    | "Youth"
    | "MHBG Staff"
    | "Case Manager"
    | "Community Care Member"
    | "Contractor"
    | "Community Care Manager of Care Coordination"
    | "Community Care Staff"
    | "External Constituent"
    | "Friends First Mentee"
    | "Instructor"
    | "Friends First Mentor"
    | "Masters Level Administrative Staff"
    | "Nurse"
    | "Residential Program Authorization Agent"
    | "Tutor"
    // Transitioning (Transition Planning): only ever held as an ADDITIONAL
    // role, kept in data/transitioningRoleStore.ts (see hasRole below).
    | "Transitioning"
    // US 20445: added (never as the main role) when a Re-Admittance Request
    // is submitted with "Recommended: Yes" — constituentRoleOverrideStore.
    | "Readmission Requested"
    // US 20446: replaces Readmission Requested when the readmission is
    // approved; ended when the readmit is closed.
    | "Readmit";
  /** Extra roles held alongside `role` (e.g. a Youth who is also a
   *  Community Care Member). */
  additionalRoles?: Constituent["role"][];
  status: "Active" | "Inactive" | "Pending";
  program: string;
  lastUpdated: string;
  email?: string;
  phone?: string;
  endDate?: string | null;
  orgName?: string;
  startDate?: string;
  /** Set only on records created from a Friends First Mentor Application:
   *  the stable applicant id that links the record to the mentor. */
  ffMentorApplicantId?: string;
  /** Set only on records created when a Mentee Referral is submitted
   *  (US 20002): the Friends First mentee the record was created for. */
  ffMenteeId?: string;
  /** Individual details mapped from the application at Ready for Match
   *  (US 20039). Values keep the application's own formats (DOB is
   *  MM/DD/YYYY). */
  mentorDetails?: ConstituentMentorDetails;
}

export interface ConstituentMentorDetails {
  firstName: string;
  middleName: string;
  lastName: string;
  dob: string;
  sex: string;
  ethnicity: string;
  maritalStatus: string;
  religion: string;
  address: {
    line1: string;
    city: string;
    state: string;
    zip: string;
  };
}

/** True when the constituent holds `role` as main or additional role.
 *  "Transitioning" is an additional role saved in transitioningRoleStore
 *  (by Constituent ID), so the youth keeps their Youth role. */
export function hasRole(c: Constituent, role: Constituent["role"]): boolean {
  // US 20274: a role ended / added by Transition Automation.
  const decided = roleOverrideDecision(c.id, role);
  if (decided !== undefined) return decided;
  return (
    c.role === role ||
    !!c.additionalRoles?.includes(role) ||
    (role === "Transitioning" && isTransitioningRoleActive(String(c.id)))
  );
}

export function getConstituentStatus(
  c: Constituent,
): "Active" | "Inactive" {
  if (!c.endDate) return "Active";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const end = new Date(c.endDate);
  end.setHours(0, 0, 0, 0);
  return end >= today ? "Active" : "Inactive";
}

export const CONSTITUENTS: Constituent[] = [
  // Mock mix: Youth only, Community Care only, and Youth + Community Care.
  {
    id: 9402,
    name: "Aaliyah Turner",
    type: "Individual",
    role: "Youth",
    additionalRoles: ["Community Care Member"],
    status: "Active",
    program: "Self-Awareness",
    lastUpdated: "2026-11-05",
    email: "aaliyah.turner@example.com",
    phone: "(555) 900-0002",
  },
  {
    id: 9401,
    name: "Jaylen Brooks",
    type: "Individual",
    role: "Youth",
    status: "Active",
    program: "Residential Treatment",
    lastUpdated: "2026-11-05",
    email: "jaylen.brooks@example.com",
    phone: "(555) 900-0001",
  },
  {
    id: 9405,
    name: "Devin Carter",
    type: "Individual",
    role: "Community Care Member",
    // Seed readmission RR-000003 is Recommended (role added on submit).
    additionalRoles: ["Readmission Requested"],
    status: "Active",
    program: "Self-Awareness",
    lastUpdated: "2026-11-03",
    email: "devin.carter@example.com",
    phone: "(555) 900-0005",
  },
  {
    id: 9404,
    name: "Sofia Ramirez",
    type: "Individual",
    role: "Youth",
    additionalRoles: ["Community Care Member"],
    status: "Active",
    program: "Residential Treatment",
    lastUpdated: "2026-11-04",
    email: "sofia.ramirez@example.com",
    phone: "(555) 900-0004",
  },
  {
    id: 9403,
    name: "Marcus Bell",
    type: "Individual",
    role: "Youth",
    status: "Active",
    program: "Day Treatment",
    lastUpdated: "2026-11-04",
    email: "marcus.bell@example.com",
    phone: "(555) 900-0003",
  },
  {
    id: 9406,
    name: "Nia Washington",
    type: "Individual",
    role: "Youth",
    additionalRoles: ["Community Care Member"],
    status: "Active",
    program: "Day Treatment",
    lastUpdated: "2026-11-03",
    email: "nia.washington@example.com",
    phone: "(555) 900-0006",
  },
  {
    id: 9408,
    name: "Imani Scott",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Family Support Services",
    lastUpdated: "2026-11-02",
    email: "imani.scott@example.com",
    phone: "(555) 900-0008",
  },
  {
    id: 9409,
    name: "Tyler Hughes",
    type: "Individual",
    role: "Youth",
    additionalRoles: ["Community Care Member"],
    status: "Active",
    program: "Self-Awareness",
    lastUpdated: "2026-11-01",
    email: "tyler.hughes@example.com",
    phone: "(555) 900-0009",
  },
  {
    id: 9407,
    name: "Ethan Price",
    type: "Individual",
    role: "Youth",
    status: "Active",
    program: "Self-Awareness",
    lastUpdated: "2026-11-02",
    email: "ethan.price@example.com",
    phone: "(555) 900-0007",
  },
  {
    id: 9410,
    name: "Grace Kim",
    type: "Individual",
    role: "Youth",
    status: "Active",
    program: "Residential Treatment",
    lastUpdated: "2026-10-31",
    email: "grace.kim@example.com",
    phone: "(555) 900-0010",
  },
  {
    id: 1,
    name: "Emily Johnson",
    type: "Individual",
    role: "Youth",
    // Seed readmission RR-000004 is Recommended (role added on submit).
    additionalRoles: ["Readmission Requested"],
    status: "Active",
    program: "Residential Treatment",
    lastUpdated: "2026-04-25",
    email: "emily.johnson@example.com",
    phone: "(555) 123-4567",
  },
  {
    id: 2,
    name: "Michael Rodriguez",
    type: "Individual",
    role: "Youth",
    status: "Active",
    program: "Day Treatment",
    lastUpdated: "2026-04-24",
    email: "michael.r@example.com",
    phone: "(555) 234-5678",
  },
  {
    id: 3,
    name: "Sarah Chen",
    type: "Individual",
    role: "External Constituent",
    status: "Active",
    program: "Family Support Services",
    lastUpdated: "2026-04-23",
    email: "sarah.chen@example.com",
    phone: "(555) 345-6789",
  },
  {
    id: 5,
    name: "David Thompson",
    type: "Individual",
    role: "Residential Program Authorization Agent",
    status: "Active",
    program: "Guardianship Services",
    lastUpdated: "2026-04-21",
    email: "d.thompson@example.com",
    phone: "(555) 567-8901",
  },
  {
    id: 6,
    name: "Gaurav Kamble",
    type: "Individual",
    role: "MHBG Staff",
    status: "Active",
    program: "—",
    lastUpdated: "2026-04-20",
    email: "",
    phone: "",
  },
  {
    id: 7,
    name: "Community Health Partners",
    type: "Organization",
    role: "Community Referral Organization",
    status: "Active",
    program: "Healthcare Services",
    lastUpdated: "2026-04-19",
    email: "info@healthpartners.org",
    phone: "(555) 789-0123",
  },
  {
    id: 8,
    name: "Robert Anderson",
    type: "Individual",
    role: "Youth",
    status: "Active",
    program: "Outpatient Services",
    lastUpdated: "2026-04-18",
    email: "robert.a@example.com",
    phone: "(555) 890-1234",
  },
  {
    id: 9,
    name: "Maria Garcia",
    type: "Individual",
    role: "External Constituent",
    status: "Active",
    program: "Family Support Services",
    lastUpdated: "2026-04-17",
    email: "maria.garcia@example.com",
    phone: "(555) 901-2345",
  },
  {
    id: 11,
    name: "James Miller",
    type: "Individual",
    role: "External Constituent",
    status: "Active",
    program: "Development & Fundraising",
    lastUpdated: "2026-04-15",
    email: "james.miller@example.com",
    phone: "(555) 123-4568",
  },
  {
    id: 12,
    name: "Patricia Lee",
    type: "Individual",
    role: "Youth",
    status: "Active",
    program: "Crisis Intervention",
    lastUpdated: "2026-04-14",
    email: "patricia.lee@example.com",
    phone: "(555) 234-5679",
  },
  {
    id: 13,
    name: "Educational Support Foundation",
    type: "Organization",
    role: "PSO Organization",
    status: "Active",
    program: "Educational Services",
    lastUpdated: "2026-04-13",
    email: "contact@edusfoundation.org",
    phone: "(555) 345-6780",
  },
  {
    id: 14,
    name: "Christopher Davis",
    type: "Individual",
    role: "Residential Program Authorization Agent",
    status: "Active",
    program: "Legal Services",
    lastUpdated: "2026-04-12",
    email: "c.davis@example.com",
    phone: "(555) 456-7891",
  },
  {
    id: 15,
    name: "Amanda Brown",
    type: "Individual",
    role: "Friends First Mentor",
    status: "Active",
    program: "Recreation Programs",
    lastUpdated: "2026-04-11",
    email: "amanda.b@example.com",
    phone: "(555) 567-8902",
  },
  {
    id: 17,
    name: "Kevin Martinez",
    type: "Individual",
    role: "Youth",
    status: "Inactive",
    program: "Outpatient Services",
    lastUpdated: "2026-03-15",
    email: "kevin.m@example.com",
    phone: "(555) 789-0124",
    endDate: "2026-03-01",
  },
  {
    id: 18,
    name: "Lisa Taylor",
    type: "Individual",
    role: "External Constituent",
    status: "Active",
    program: "Family Support Services",
    lastUpdated: "2026-04-09",
    email: "lisa.taylor@example.com",
    phone: "(555) 890-1235",
  },
  {
    id: 19,
    name: "Youth Mentorship Alliance",
    type: "Organization",
    role: "Community Referral Organization",
    status: "Active",
    program: "Mentorship Programs",
    lastUpdated: "2026-04-08",
    email: "info@youthmentorship.org",
    phone: "(555) 901-2346",
  },
  {
    id: 20,
    name: "Daniel White",
    type: "Individual",
    role: "Youth",
    status: "Active",
    program: "Residential Treatment",
    lastUpdated: "2026-04-07",
    email: "daniel.white@example.com",
    phone: "(555) 012-3457",
  },
  {
    id: 21,
    name: "Jennifer Moore",
    type: "Individual",
    role: "Friends First Mentor",
    status: "Pending",
    program: "Community Outreach",
    lastUpdated: "2026-04-06",
    email: "jennifer.m@example.com",
    phone: "(555) 123-4569",
  },
  {
    id: 23,
    name: "Thomas Harris",
    type: "Individual",
    role: "Residential Program Authorization Agent",
    status: "Active",
    program: "Guardianship Services",
    lastUpdated: "2026-04-04",
    email: "thomas.h@example.com",
    phone: "(555) 345-6781",
  },
  {
    id: 24,
    name: "Mental Health Alliance",
    type: "Organization",
    role: "Community Referral Organization",
    status: "Active",
    program: "Clinical Services",
    lastUpdated: "2026-04-03",
    email: "contact@mhalliance.org",
    phone: "(555) 456-7892",
  },
  {
    id: 25,
    name: "Rachel Clark",
    type: "Individual",
    role: "Youth",
    status: "Active",
    program: "Day Treatment",
    lastUpdated: "2026-04-02",
    email: "rachel.clark@example.com",
    phone: "(555) 567-8903",
  },
  // Demo Instructors (US 20096). Linked to Classes-module instructors only
  // through INSTRUCTOR_CONSTITUENT_LINKS (data/instructorConstituentLinks),
  // never by name. Ids sit well above the seed range so they never collide.
  {
    id: 9001,
    name: "Sandra Okafor",
    type: "Individual",
    role: "Instructor",
    status: "Active",
    program: "Demo – Instructor (US 20096)",
    lastUpdated: "2026-10-15",
    email: "",
    phone: "",
  },
  {
    id: 9002,
    name: "Angela Brooks",
    type: "Individual",
    role: "Instructor",
    status: "Active",
    program: "Demo – Instructor (US 20096)",
    lastUpdated: "2026-10-15",
    email: "",
    phone: "",
  }, // Demo Individual Contractors (US 20119). Contractor details start empty
  // so Add can be reviewed; two records demonstrate per-constituent isolation.
  {
    id: 9101,
    name: "Marcus Delgado",
    type: "Individual",
    role: "Contractor",
    status: "Active",
    program: "Demo – Contractor (US 20119)",
    lastUpdated: "2026-10-21",
    email: "",
    phone: "",
  },
  {
    id: 9102,
    name: "Priya Raman",
    type: "Individual",
    role: "Contractor",
    status: "Active",
    program: "Demo – Contractor (US 20119)",
    lastUpdated: "2026-10-21",
    email: "",
    phone: "",
  },
  // Demo MHBG Staff for Program Staff History (US 20130). Fictional.
  {
    id: 9201,
    name: "Maya Bennett",
    type: "Individual",
    role: "MHBG Staff",
    status: "Active",
    program: "Demo – Staff History (US 20130)",
    lastUpdated: "2026-10-23",
    email: "",
    phone: "",
  },
  {
    id: 9202,
    name: "Ethan Parker",
    type: "Individual",
    role: "MHBG Staff",
    status: "Active",
    program: "Demo – Staff History (US 20130)",
    lastUpdated: "2026-10-23",
    email: "",
    phone: "",
  },
  {
    id: 9203,
    name: "Sophia Collins",
    type: "Individual",
    role: "MHBG Staff",
    status: "Active",
    program: "Demo – Staff History (US 20130)",
    lastUpdated: "2026-10-23",
    email: "",
    phone: "",
  },
  {
    id: 9204,
    name: "Noah Reed",
    type: "Individual",
    role: "MHBG Staff",
    status: "Active",
    program: "Demo – Staff History (US 20130)",
    lastUpdated: "2026-10-23",
    email: "",
    phone: "",
  },
  {
    id: 9205,
    name: "Olivia Brooks",
    type: "Individual",
    role: "MHBG Staff",
    status: "Active",
    program: "Demo – Staff History (US 20130)",
    lastUpdated: "2026-10-23",
    email: "",
    phone: "",
  },
  {
    id: 9206,
    name: "Lucas Morgan",
    type: "Individual",
    role: "MHBG Staff",
    status: "Active",
    program: "Demo – Staff History (US 20130)",
    lastUpdated: "2026-10-23",
    email: "",
    phone: "",
  },
  {
    id: 9207,
    name: "Amelia Foster",
    type: "Individual",
    role: "MHBG Staff",
    status: "Active",
    program: "Demo – Staff History (US 20130)",
    lastUpdated: "2026-10-23",
    email: "",
    phone: "",
  },
  // DEMO fixture (development only): a Community Care Member with an
  // explicit enrollment in Program 1 (mockYouthProgramData.ts) so the
  // Constituent Pass tab can be exercised for this role. Not a real person.
  {
    id: 9301,
    name: "Demo Community Care Member",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Self-Awareness",
    lastUpdated: "2026-11-02",
    email: "",
    phone: "",
  },
  // PROTOTYPE (US 20512): one Community Care Member per My Members row
  // (data/communityCareMemberRows.ts, linked by its constituentId), so a
  // My Members name opens this Constituent Profile. Not real people.
  {
    id: 9411,
    name: "Maya Patel",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care Therapy",
    lastUpdated: "2026-11-05",
    email: "maya.patel@example.com",
    phone: "",
  },
  {
    id: 9412,
    name: "Dr. Samuel Brooks",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care Housing",
    lastUpdated: "2026-11-02",
    email: "samuel.brooks@example.com",
    phone: "",
  },
  {
    id: 9413,
    name: "Jordan Ellis",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care Employment",
    lastUpdated: "2026-10-30",
    email: "jordan.ellis@example.com",
    phone: "",
  },
  {
    id: 9414,
    name: "Rachel Nguyen",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Mentoring",
    lastUpdated: "2026-10-27",
    email: "rachel.nguyen@example.com",
    phone: "",
  },
  {
    id: 9415,
    name: "Carlos Mendoza",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care - Care Management",
    lastUpdated: "2026-10-24",
    email: "carlos.mendoza@example.com",
    phone: "",
  },
  {
    id: 9416,
    name: "Aisha Robinson",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care Scholar",
    lastUpdated: "2026-10-21",
    email: "aisha.robinson@example.com",
    phone: "",
  },
  {
    id: 9417,
    name: "Kevin O'Brien",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care - Care Coordination",
    lastUpdated: "2026-10-18",
    email: "kevin.obrien@example.com",
    phone: "",
  },
  {
    id: 9418,
    name: "Dr. Lena Fischer",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care Therapy",
    lastUpdated: "2026-10-15",
    email: "lena.fischer@example.com",
    phone: "",
  },
  {
    id: 9419,
    name: "Tasha Coleman",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care Housing",
    lastUpdated: "2026-10-12",
    email: "tasha.coleman@example.com",
    phone: "",
  },
  {
    id: 9420,
    name: "Brian Okafor",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care Employment",
    lastUpdated: "2026-10-09",
    email: "brian.okafor@example.com",
    phone: "",
  },
  {
    id: 9421,
    name: "Megan Walsh",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Mentoring",
    lastUpdated: "2026-10-06",
    email: "megan.walsh@example.com",
    phone: "",
  },
  {
    id: 9422,
    name: "Dr. Arjun Mehta",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care - Care Management",
    lastUpdated: "2026-10-03",
    email: "arjun.mehta@example.com",
    phone: "",
  },
  {
    id: 9423,
    name: "Lauren Diaz",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care Scholar",
    lastUpdated: "2026-09-30",
    email: "lauren.diaz@example.com",
    phone: "",
  },
  {
    id: 9424,
    name: "Marcus Webb",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care - Care Coordination",
    lastUpdated: "2026-09-27",
    email: "marcus.webb@example.com",
    phone: "",
  },
  {
    id: 9425,
    name: "Hannah Lindqvist",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care Therapy",
    lastUpdated: "2026-09-24",
    email: "hannah.lindqvist@example.com",
    phone: "",
  },
  {
    id: 9426,
    name: "Dr. Olivia Grant",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care Housing",
    lastUpdated: "2026-09-21",
    email: "olivia.grant@example.com",
    phone: "",
  },
  {
    id: 9427,
    name: "Darnell Price",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care Employment",
    lastUpdated: "2026-09-18",
    email: "darnell.price@example.com",
    phone: "",
  },
  {
    id: 9428,
    name: "Sofia Castillo",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Mentoring",
    lastUpdated: "2026-09-15",
    email: "sofia.castillo@example.com",
    phone: "",
  },
  {
    id: 9429,
    name: "Ryan Gallagher",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care - Care Management",
    lastUpdated: "2026-09-12",
    email: "ryan.gallagher@example.com",
    phone: "",
  },
  {
    id: 9430,
    name: "Dr. Nadia Rahman",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care Scholar",
    lastUpdated: "2026-09-09",
    email: "nadia.rahman@example.com",
    phone: "",
  },
  {
    id: 9431,
    name: "Erin McCarthy",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care - Care Coordination",
    lastUpdated: "2026-11-05",
    email: "erin.mccarthy@example.com",
    phone: "",
  },
  {
    id: 9432,
    name: "Victor Alvarez",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care Therapy",
    lastUpdated: "2026-11-02",
    email: "victor.alvarez@example.com",
    phone: "",
  },
  {
    id: 9433,
    name: "Jasmine Holt",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care Housing",
    lastUpdated: "2026-10-30",
    email: "jasmine.holt@example.com",
    phone: "",
  },
  {
    id: 9434,
    name: "Dr. Peter Novak",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care Employment",
    lastUpdated: "2026-10-27",
    email: "peter.novak@example.com",
    phone: "",
  },
  {
    id: 9435,
    name: "Monica Reyes",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Mentoring",
    lastUpdated: "2026-10-24",
    email: "monica.reyes@example.com",
    phone: "",
  },
  {
    id: 9436,
    name: "Trevor Banks",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care - Care Management",
    lastUpdated: "2026-10-21",
    email: "trevor.banks@example.com",
    phone: "",
  },
  {
    id: 9437,
    name: "Alicia Romero",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care Scholar",
    lastUpdated: "2026-10-18",
    email: "alicia.romero@example.com",
    phone: "",
  },
  {
    id: 9438,
    name: "Dr. Grace Chen",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care - Care Coordination",
    lastUpdated: "2026-10-15",
    email: "grace.chen@example.com",
    phone: "",
  },
  {
    id: 9439,
    name: "Isaac Turner",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care Therapy",
    lastUpdated: "2026-10-12",
    email: "isaac.turner@example.com",
    phone: "",
  },
  {
    id: 9440,
    name: "Bianca Morales",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care Housing",
    lastUpdated: "2026-10-09",
    email: "bianca.morales@example.com",
    phone: "",
  },
  {
    id: 9441,
    name: "Owen Fitzgerald",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care Employment",
    lastUpdated: "2026-10-06",
    email: "owen.fitzgerald@example.com",
    phone: "",
  },
  {
    id: 9442,
    name: "Dr. Keisha Barnes",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Mentoring",
    lastUpdated: "2026-10-03",
    email: "keisha.barnes@example.com",
    phone: "",
  },
  {
    id: 9443,
    name: "Natalie Brooks",
    type: "Individual",
    role: "Community Care Member",
    status: "Active",
    program: "Community Care - Care Management",
    lastUpdated: "2026-09-30",
    email: "natalie.brooks@example.com",
    phone: "",
  },
  // PROTOTYPE (Community care 001): Community Care staff for the Community
  // Care Team tab and the My Members supervisor view; same ids as
  // data/communityCareTeam.ts. Not real people.
  {
    id: 9601,
    name: "Susan Whitfield",
    type: "Individual",
    role: "Community Care Staff",
    status: "Active",
    program: "Community Care",
    lastUpdated: "2026-11-02",
    email: "susan.whitfield@example.com",
    phone: "",
  },
  {
    id: 9602,
    name: "Cynthia Lowe",
    type: "Individual",
    role: "Community Care Staff",
    status: "Active",
    program: "Community Care",
    lastUpdated: "2026-11-02",
    email: "cynthia.lowe@example.com",
    phone: "",
  },
  {
    id: 9603,
    name: "Jasmen Ortiz",
    type: "Individual",
    role: "Community Care Staff",
    status: "Active",
    program: "Community Care",
    lastUpdated: "2026-11-02",
    email: "jasmen.ortiz@example.com",
    phone: "",
  },
  // Demo Tutors (US 20273). One per Tutor Application TA-101 … TA-114, linked
  // only through TUTOR_CONSTITUENT_LINKS (data/tutorConstituentLinks), never
  // by name. Ids sit above the seed range so they never collide.
  {
    id: 9701,
    name: "Renata Alvarez",
    type: "Individual",
    role: "Tutor",
    status: "Active",
    program: "Demo – Tutor (US 20273)",
    lastUpdated: "2026-11-19",
    email: "renata.alvarez@example.com",
    phone: "(312) 555-0182",
  },
  {
    id: 9702,
    name: "Marcus Lindqvist",
    type: "Individual",
    role: "Tutor",
    status: "Active",
    program: "Demo – Tutor (US 20273)",
    lastUpdated: "2026-11-19",
    email: "m.lindqvist@example.com",
    phone: "(312) 555-0247",
  },
  {
    id: 9703,
    name: "Devon Okafor",
    type: "Individual",
    role: "Tutor",
    status: "Active",
    program: "Demo – Tutor (US 20273)",
    lastUpdated: "2026-11-19",
    email: "devon.okafor@example.com",
    phone: "(773) 555-0391",
  },
  {
    id: 9704,
    name: "Priya Chandran",
    type: "Individual",
    role: "Tutor",
    status: "Active",
    program: "Demo – Tutor (US 20273)",
    lastUpdated: "2026-11-19",
    email: "priya.chandran@example.com",
    phone: "(312) 555-0509",
  },
  {
    id: 9705,
    name: "Thomas Whitfield",
    type: "Individual",
    role: "Tutor",
    status: "Active",
    program: "Demo – Tutor (US 20273)",
    lastUpdated: "2026-11-19",
    email: "t.whitfield@example.com",
    phone: "(773) 555-0589",
  },
  {
    id: 9706,
    name: "Sofia Marchetti",
    type: "Individual",
    role: "Tutor",
    status: "Active",
    program: "Demo – Tutor (US 20273)",
    lastUpdated: "2026-11-19",
    email: "sofia.marchetti@example.com",
    phone: "(312) 555-0734",
  },
  {
    id: 9707,
    name: "Elijah Foster",
    type: "Individual",
    role: "Tutor",
    status: "Active",
    program: "Demo – Tutor (US 20273)",
    lastUpdated: "2026-11-19",
    email: "elijah.foster@example.com",
    phone: "(312) 555-0601",
  },
  {
    id: 9708,
    name: "Keisha Bramwell",
    type: "Individual",
    role: "Tutor",
    status: "Active",
    program: "Demo – Tutor (US 20273)",
    lastUpdated: "2026-11-19",
    email: "keisha.bramwell@example.com",
    phone: "(312) 555-0774",
  },
  {
    id: 9709,
    name: "Nadia Voss",
    type: "Individual",
    role: "Tutor",
    status: "Active",
    program: "Demo – Tutor (US 20273)",
    lastUpdated: "2026-11-19",
    email: "nadia.voss@example.com",
    phone: "(773) 555-0831",
  },
  {
    id: 9710,
    name: "Maya Thompson",
    type: "Individual",
    role: "Tutor",
    status: "Active",
    program: "Demo – Tutor (US 20273)",
    lastUpdated: "2026-11-19",
    email: "maya.thompson@example.com",
    phone: "(312) 555-0141",
  },
  {
    id: 9711,
    name: "Daniel Rodriguez",
    type: "Individual",
    role: "Tutor",
    status: "Active",
    program: "Demo – Tutor (US 20273)",
    lastUpdated: "2026-11-19",
    email: "daniel.rodriguez@example.com",
    phone: "(312) 555-0211",
  },
  {
    id: 9712,
    name: "Priya Shah",
    type: "Individual",
    role: "Tutor",
    status: "Active",
    program: "Demo – Tutor (US 20273)",
    lastUpdated: "2026-11-19",
    email: "priya.shah@example.com",
    phone: "(312) 555-0311",
  },
  {
    id: 9713,
    name: "Marcus Johnson",
    type: "Individual",
    role: "Tutor",
    status: "Active",
    program: "Demo – Tutor (US 20273)",
    lastUpdated: "2026-11-19",
    email: "marcus.johnson@example.com",
    phone: "(312) 555-0411",
  },
  {
    id: 9714,
    name: "Emily Carter",
    type: "Individual",
    role: "Tutor",
    status: "Active",
    program: "Demo – Tutor (US 20273)",
    lastUpdated: "2026-11-19",
    email: "emily.carter@example.com",
    phone: "(312) 555-0511",
  },
];

// Helper function to get unique values for filters
export const getUniquePrograms = (): string[] => {
  return Array.from(
    new Set(CONSTITUENTS.map((c) => c.program)),
  ).sort();
};

export const getUniqueTypes = (): (
  "Individual" | "Organization"
)[] => {
  return ["Individual", "Organization"];
};

export const getUniqueRoles = (): Constituent["role"][] => {
  // Include additional roles so they appear in the Role filter.
  return Array.from(
    new Set(
      CONSTITUENTS.flatMap((c) => [c.role, ...(c.additionalRoles ?? [])]),
    ),
  ).sort();
};

export const getUniqueStatuses = (): (
  "Active" | "Inactive" | "Pending"
)[] => {
  return ["Active", "Inactive", "Pending"];
};