// Seed DEFAULT public-website content into the central (core) database.
//
// Idempotent: every document is upserted by a natural key (slug / title), so
// re-running never duplicates rows and never clobbers content an admin has
// since edited from the CMS panel (we only $setOnInsert).
//
// EXCEPTION: the two dedicated programme landing pages ("training" / PHCTP and
// "medical" / Primary Health Care) are $set on every run, because their branding
// is part of the platform itself. The Super Admin still owns them afterwards via
// the Website CMS — just avoid re-seeding once you have customised them.
//
// Everything here is EDITABLE DATA, not code — the public site renders whatever
// the CMS contains. This script only provides a sensible starting point.
//
// Usage:
//   npm run seed:cms
import "../config/env.js";
import { awaitConnection, closeConnections } from "../config/connections.js";
import {
  CmsPage,
  ServiceOffering,
  NewsEvent,
  SuccessStory,
  ImpactCounter,
  DonationCause,
} from "../modules/core/models/index.js";

const log = (msg) => console.log(`[seed:cms] ${msg}`);

const HOME_SECTIONS = [
  {
    key: "leadership",
    type: "leadership",
    title: "Message from the Chairman & Executive Committee",
    subtitle: "The people who guide our mission",
    body: "A word from the leadership that steers GBSKS — every message, name and photo here is editable from the Website CMS.",
    order: 0,
    isActive: true,
    items: [
      { image: "", title: "Chairman", label: "Chairman, GBSKS", text: "Since our founding we have believed that education, skills and health can transform a family. Every programme we run is a promise to the communities we serve — delivered with dignity and full accountability." },
      { image: "", title: "Executive Committee", label: "Executive Committee", text: "Our committee volunteers its time to make sure every taka is treated as a trust and every project reaches the people who need it most." },
    ],
  },
  {
    key: "mission",
    type: "text",
    title: "Who we are",
    subtitle: "A non-profit serving communities since our founding",
    body:
      "Glory Bandhu Protim Samaj Kallayan Sangstha (GBSKS) works across Bangladesh to uplift communities through education, market-driven vocational training and accessible healthcare. Our programmes run from multiple branches and are open to everyone in need.",
    order: 1,
    isActive: true,
    items: [],
  },
  {
    key: "why",
    type: "services",
    title: "What we do",
    subtitle: "Three integrated programmes under one roof",
    body: "Education, skills and health — together they build lasting change for families and whole communities.",
    order: 2,
    isActive: true,
    items: [
      { icon: "school", title: "School Project", text: "Quality schooling and scholarships for under-privileged children.", link: "/school" },
      { icon: "training", title: "PHCTP Vocational Training", text: "Job-ready skills, certification and employment linkage.", link: "/site/training" },
      { icon: "medical", title: "Primary Health Care", text: "Affordable OPD/IPD care, diagnostics and medicine support.", link: "/site/medical" },
    ],
  },
  {
    key: "impact",
    type: "stats",
    title: "Our impact",
    subtitle: "Live figures from across our branches",
    body: "",
    order: 3,
    isActive: true,
    // Items left empty on purpose: the public site fills live stats from the API.
    items: [],
  },
  {
    key: "about",
    type: "about",
    title: "About GBSKS",
    subtitle: "Our history, mission and vision",
    body:
      "Glory Bandhu Protim Samaj Kallayan Sangstha (GBSKS) began as a small community initiative and grew into a multi-branch non-profit serving families across Bangladesh. Guided by compassion and accountability, we run an integrated school, a vocational training project (PHCTP) and a primary health care service — so that education, skills and health reach those who need them most.\n\nEverything we achieve is made possible by our donors, staff and volunteers, and every taka is treated as a trust.",
    order: 4,
    isActive: true,
    // Items with label "Mission"/"Vision" render as the two highlight cards;
    // the rest render as the 4-column highlight grid.
    items: [
      { icon: "target", label: "Mission", title: "Our Mission", text: "To empower under-served communities through education, skills training and accessible healthcare." },
      { icon: "eye", label: "Vision", title: "Our Vision", text: "A society where every person has the opportunity to live with dignity and purpose." },
      { icon: "school", title: "Education", text: "Quality schooling and scholarships for under-privileged children." },
      { icon: "training", title: "Skills Training", text: "Job-ready vocational training with certification and employment linkage." },
      { icon: "medical", title: "Healthcare", text: "Affordable primary health care, diagnostics and medicine support." },
      { icon: "heart", title: "Community Welfare", text: "Zakat, relief and welfare support delivered with dignity." },
    ],
  },
  {
    key: "gallery",
    type: "gallery",
    title: "Photo & Video Gallery",
    subtitle: "Moments from our branches",
    body: "A glimpse of our classrooms, training centres and health camps.",
    order: 5,
    isActive: true,
    items: [],
  },
  {
    key: "blog",
    type: "blog",
    title: "Blog & News",
    subtitle: "Stories and updates",
    body: "The latest news, events and articles from across GBSKS.",
    order: 6,
    isActive: true,
    items: [],
  },
  {
    key: "donors",
    type: "testimonials",
    title: "Our Best Donors",
    subtitle: "Voices of support",
    body: "Meet some of the donors who make our work possible.",
    order: 7,
    isActive: true,
    items: [
      { title: "Rahim Uddin", label: "Platinum Donor", text: "Giving back to the community is the greatest reward.", image: "" },
      { title: "Fatema Begum", label: "Monthly Supporter", text: "I am proud to support children's education.", image: "" },
      { title: "Abdul Karim", label: "Health Fund Patron", text: "Every taka reaches the people who need it most.", image: "" },
    ],
  },
  {
    key: "contact",
    type: "contact",
    title: "Contact Us",
    subtitle: "We'd love to hear from you",
    body: "",
    order: 8,
    isActive: true,
    items: [],
  },
  {
    key: "cta",
    type: "cta",
    title: "Be part of the change",
    subtitle: "Your Zakat, Sadaqah and support fund real families",
    body: "Donate today or volunteer with us — every contribution reaches the people who need it most.",
    link: "/donate",
    order: 9,
    isActive: true,
    items: [
      { title: "Donate now", link: "/donate" },
      { title: "Volunteer", link: "/apply?type=volunteer" },
    ],
  },
  {
    key: "reports",
    type: "reports",
    title: "Transparency & Annual Reports",
    subtitle: "Open books — download our latest reports and audited accounts",
    body: "We publish our annual reports and audited financial statements so donors and partners can see exactly how funds are used.",
    order: 10,
    isActive: true,
    items: [
      { title: "Annual Report 2024–2025", label: "Annual report", text: "Programme highlights, impact numbers and financial summary.", link: "" },
      { title: "Audited Financial Statement 2024–2025", label: "Audit", text: "Independent auditor's report and balance sheet.", link: "" },
      { title: "Child & Beneficiary Safeguarding Policy", label: "Policy", text: "Our safeguarding commitments and reporting channels.", link: "" },
    ],
  },
];

const seedHomePage = async () => {
  await CmsPage.updateOne(
    { slug: "home" },
    {
      $setOnInsert: {
        slug: "home",
        title: "Home",
        subtitle: "Glory Bandhu Protim Samaj Kallayan Sangstha",
        hero: {
          heading: "Together we build a better Bangladesh",
          subheading:
            "GBSKS uplifts communities through education, vocational training and healthcare — delivered with dignity, across every branch.",
          image: "",
          ctaLabel: "Explore our programmes",
          ctaLink: "/site/training",
          // Multiple slides power the auto-rotating hero banner slider. Each is
          // fully editable from the Website CMS (Super Admin → Pages → Home).
          slides: [
            {
              image: "",
              heading: "Together we build a better Bangladesh",
              subheading: "GBSKS uplifts communities through education, vocational training and healthcare — delivered with dignity, across every branch.",
              ctaLabel: "Explore our programmes",
              ctaLink: "#programmes",
            },
            {
              image: "",
              heading: "Skills that lead to real jobs",
              subheading: "Our PHCTP vocational training project gives young people market-driven skills, certification and a path to employment.",
              ctaLabel: "See our training project",
              ctaLink: "/site/training",
            },
            {
              image: "",
              heading: "Healthcare within everyone's reach",
              subheading: "Affordable consultations, diagnostics and welfare discounts — so no family is ever denied care.",
              ctaLabel: "Visit health care",
              ctaLink: "/site/medical",
            },
          ],
        },
        seo: {
          title: "GBSKS — Glory Bandhu Protim Samaj Kallayan Sangstha",
          description:
            "A non-profit organisation providing education, vocational training and healthcare services across Bangladesh.",
          keywords: "GBSKS, NGO, Bangladesh, education, vocational training, healthcare, donation, zakat",
        },
        sections: HOME_SECTIONS,
        isPublished: true,
        order: 0,
        isActive: true,
      },
    },
    { upsert: true },
  );
  log("home CMS page seeded.");
};

const seedAboutPage = async () => {
  await CmsPage.updateOne(
    { slug: "about" },
    {
      $setOnInsert: {
        slug: "about",
        title: "About Us",
        subtitle: "Our mission, vision and values",
        hero: { heading: "About GBSKS", subheading: "Serving communities with compassion", image: "", ctaLabel: "", ctaLink: "" },
        seo: { title: "About — GBSKS", description: "Learn about GBSKS, our mission and the people we serve.", keywords: "GBSKS about, NGO mission" },
        sections: [
          { key: "mission", type: "text", title: "Our mission", body: "To empower under-served communities through education, skills training and accessible healthcare.", order: 1, isActive: true, items: [] },
          { key: "vision", type: "text", title: "Our vision", body: "A society where every person has the opportunity to live with dignity and purpose.", order: 2, isActive: true, items: [] },
        ],
        isPublished: true,
        order: 1,
        isActive: true,
      },
    },
    { upsert: true },
  );
  log("about CMS page seeded.");
};

const seedTransparencyPage = async () => {
  await CmsPage.updateOne(
    { slug: "transparency" },
    {
      $setOnInsert: {
        slug: "transparency",
        title: "Transparency & Accountability",
        subtitle: "How we stay accountable to the people we serve",
        hero: {
          heading: "Transparency & Accountability",
          subheading:
            "Every donation is treated as a trust. We publish how funds are used and keep our accounts open to donors and partners.",
          image: "",
          ctaLabel: "",
          ctaLink: "",
        },
        seo: {
          title: "Transparency & Accountability | GBSKS",
          description: "How GBSKS stays accountable — fund allocation, reporting and independent review.",
          keywords: "GBSKS transparency, accountability, NGO audit, donation reporting",
        },
        sections: [
          {
            key: "reporting",
            type: "text",
            title: "Reporting & governance",
            subtitle: "Open by default",
            body:
              "GBSKS maintains clear books for every programme and branch. Donations are ring-fenced for the cause they support, and programme reports are shared with donors and partners on request.",
            order: 1,
            isActive: true,
            items: [],
          },
        ],
        isPublished: true,
        order: 4,
        isActive: true,
      },
    },
    { upsert: true },
  );
  log("transparency CMS page seeded.");
};

// ---------------------------------------------------------------------------
// Dedicated landing pages. They render live data (courses / doctors / services
// / schemes) plus these editable CMS blocks, so the Super Admin controls every
// word, highlight and CTA of the Training and Medical landing pages from the
// single Website CMS.
// ---------------------------------------------------------------------------

const TRAINING_SECTIONS = [
  {
    key: "about",
    type: "text",
    title: "About PHCTP",
    subtitle: "Primary Health Care And Vocational Training Project",
    body:
      "PHCTP — the Primary Health Care And Vocational Training Project — is GBSKS's flagship skills programme. We train young men and women in market-driven trades and link them to real jobs and self-employment. Every learner completes hands-on practical work and earns a recognised certificate, opening the door to a better livelihood.",
    order: 1,
    isActive: true,
    items: [],
  },
  {
    key: "courses",
    type: "courses",
    title: "Our Courses",
    subtitle: "Choose a trade, learn by doing",
    body: "All courses are delivered by our live training catalogue — fees, duration and seats update automatically as batches are published.",
    order: 2,
    isActive: true,
    items: [],
  },
  {
    key: "trades",
    type: "services",
    title: "Trades we teach",
    subtitle: "Practical, job-oriented skills",
    body: "Every course combines classroom learning with hands-on practice and a recognised certificate.",
    order: 3,
    isActive: true,
    items: [
      { icon: "briefcase", title: "Computer & IT", text: "Office applications, graphics and basic web skills.", link: "" },
      { icon: "briefcase", title: "Electrical", text: "House wiring, electronics and safety practices.", link: "" },
      { icon: "briefcase", title: "Tailoring & Fashion", text: "Cutting, stitching and garment finishing.", link: "" },
      { icon: "briefcase", title: "Parlour & Beauty Care", text: "Salon, skincare and beautician skills.", link: "" },
      { icon: "briefcase", title: "Block, Batik & Printing", text: "Traditional textile printing techniques.", link: "" },
      { icon: "award", title: "Job Placement Support", text: "Employer linkage and micro-entrepreneurship guidance.", link: "" },
    ],
  },
  {
    key: "batches",
    type: "services",
    title: "Batch schedules",
    subtitle: "Join the next intake",
    body: "Batches run at every branch throughout the year with morning and afternoon shifts. Seats are limited per trade — apply online to reserve yours.",
    order: 4,
    isActive: true,
    items: [
      { icon: "award", title: "Morning batch", text: "Classes run six days a week — ideal for full-time learners.", label: "9:00 AM – 12:00 PM", link: "/site/apply?type=training-enrollment&project=training" },
      { icon: "award", title: "Afternoon batch", text: "A flexible shift for working adults and students.", label: "2:00 PM – 5:00 PM", link: "/site/apply?type=training-enrollment&project=training" },
      { icon: "award", title: "Weekend batch", text: "Intensive weekend sessions for busy participants.", label: "Friday – Saturday", link: "/site/apply?type=training-enrollment&project=training" },
    ],
  },
  {
    key: "cta",
    type: "cta",
    title: "Start a skill, start a career",
    subtitle: "Applications are open",
    body: "Join the next batch and earn a recognised certificate — or verify a certificate you have already earned.",
    order: 5,
    isActive: true,
    items: [
      { title: "Apply Online", link: "/site/apply?type=training-enrollment&project=training" },
      { title: "Verify Certificate", link: "/site/verify" },
    ],
  },
];

const seedTrainingPage = async () => {
  await CmsPage.updateOne(
    { slug: "training" },
    {
      // $set (not $setOnInsert) — the PHCTP landing page branding is refreshed
      // on every seed so the platform always ships the correct title & hero.
      $set: {
        slug: "training",
        title: "PHCTP — Primary Health Care And Vocational Training Project",
        subtitle: "Skills that lead to real jobs",
        hero: {
          heading: "PHCTP — Primary Health Care And Vocational Training Project",
          subheading:
            "Hands-on vocational training in computer, electrical, tailoring, parlour, block & batik and more — with recognised certification and employment linkage.",
          image: "",
          ctaLabel: "Apply Online",
          ctaLink: "/site/apply?type=training-enrollment&project=training",
        },
        seo: {
          title: "PHCTP — Primary Health Care And Vocational Training Project | GBSKS",
          description: "Job-ready vocational courses, batch schedules, certification and employment linkage from GBSKS.",
          keywords: "PHCTP, GBSKS training, vocational courses, skills, computer, electrical, tailoring",
        },
        sections: TRAINING_SECTIONS,
        isPublished: true,
        order: 2,
        isActive: true,
      },
    },
    { upsert: true },
  );
  log("training CMS page seeded.");
};

const MEDICAL_SECTIONS = [
  {
    key: "mission",
    type: "text",
    title: "Our healthcare mission",
    subtitle: "Primary health care for every family",
    body:
      "The Primary Health Care Project brings affordable, dignified medical care to communities across Bangladesh. From outpatient consultations and inpatient wards to diagnostics, pharmacy and maternal care, our branches serve everyone — regardless of a family's ability to pay.",
    order: 1,
    isActive: true,
    items: [],
  },
  {
    key: "services",
    type: "services",
    title: "Branch-wise medical services",
    subtitle: "Care under one roof",
    body: "From outpatient consultations to diagnostics, pharmacy and inpatient care — everything a family needs, at every branch.",
    order: 2,
    isActive: true,
    items: [
      { icon: "medical", title: "OPD & IPD", text: "Outpatient consultations and inpatient wards.", link: "" },
      { icon: "medical", title: "Diagnostics & Lab", text: "On-site pathology, imaging and health checks.", link: "" },
      { icon: "pill", title: "Pharmacy", text: "Subsidised medicines dispensed on-site.", link: "" },
      { icon: "medical", title: "Mother & Child Care", text: "Antenatal, delivery and child health services.", link: "" },
      { icon: "medical", title: "Emergency First Aid", text: "Immediate stabilisation and referral.", link: "" },
      { icon: "award", title: "Welfare Discounts", text: "Reduced fees for the poorest households.", link: "" },
    ],
  },
  {
    key: "doctors",
    type: "doctors",
    title: "Our Doctors",
    subtitle: "Consult qualified physicians",
    body: "Our live doctor directory — book an appointment online with any physician at any branch.",
    order: 3,
    isActive: true,
    items: [],
  },
  {
    key: "schedules",
    type: "services",
    title: "Doctor schedules & lab facilities",
    subtitle: "Plan your visit",
    body:
      "Specialist doctors run scheduled clinics at every branch, supported by trained nurses and a fully equipped laboratory. Walk in during clinic hours or book an appointment online.",
    order: 4,
    isActive: true,
    items: [
      { icon: "medical", title: "Medicine OPD", text: "General physician consultation.", label: "Daily 9:00 AM – 1:00 PM", link: "/site/apply?type=doctor-appointment&project=medical" },
      { icon: "medical", title: "Gynaecology & Child", text: "Women's and child health clinic.", label: "Sun – Thu 3:00 PM – 6:00 PM", link: "/site/apply?type=doctor-appointment&project=medical" },
      { icon: "medical", title: "Diagnostic lab", text: "Pathology, blood tests and imaging.", label: "Open 8:00 AM – 8:00 PM", link: "" },
    ],
  },
  {
    key: "welfare",
    type: "text",
    title: "Welfare discount schemes",
    subtitle: "Healthcare that no one is denied",
    body:
      "Eligible households receive generous welfare discounts on consultations, diagnostics, medicine and inpatient care. Bring your national ID and any welfare card to the reception desk — our team will assess your eligibility on the spot and apply the discount to your bill automatically.",
    order: 5,
    isActive: true,
    items: [],
  },
  {
    key: "cta",
    type: "cta",
    title: "Care when it matters most",
    subtitle: "Book a doctor or verify a health card",
    body: "Book an appointment online, or verify a digital health card instantly.",
    order: 6,
    isActive: true,
    items: [
      { title: "Book Doctor Appointment", link: "/site/apply?type=doctor-appointment&project=medical" },
      { title: "Verify Health Card", link: "/site/verify" },
    ],
  },
];

const seedMedicalPage = async () => {
  await CmsPage.updateOne(
    { slug: "medical" },
    {
      // $set (not $setOnInsert) — the Primary Health Care landing page branding
      // is refreshed on every seed so the platform always ships the right title.
      $set: {
        slug: "medical",
        title: "Primary Health Care Project",
        subtitle: "Healthcare within everyone's reach",
        hero: {
          heading: "Primary Health Care Project",
          subheading:
            "Affordable OPD & IPD care, diagnostics, pharmacy and welfare discount schemes — delivered with dignity across every branch.",
          image: "",
          ctaLabel: "Book Doctor Appointment",
          ctaLink: "/site/apply?type=doctor-appointment&project=medical",
        },
        seo: {
          title: "Primary Health Care Project | GBSKS",
          description: "Branch-wise medical services, doctor schedules, diagnostics, pharmacy and welfare discount schemes from GBSKS.",
          keywords: "GBSKS medical, primary health care, doctors, diagnostics, welfare discount, health card",
        },
        sections: MEDICAL_SECTIONS,
        isPublished: true,
        order: 3,
        isActive: true,
      },
    },
    { upsert: true },
  );
  log("medical CMS page seeded.");
};

const SERVICES = [
  { title: "Quality Schooling", description: "Modern curriculum with qualified teachers and a supportive environment.", projectKey: "school", icon: "school", order: 1, link: "/school" },
  { title: "Scholarships", description: "Financial support so no child is left behind because of poverty.", projectKey: "school", icon: "award", order: 2, link: "/school" },
  { title: "Vocational Courses", description: "Hands-on skills training that leads to real jobs and self-employment.", projectKey: "training", icon: "training", order: 3, link: "/site/training" },
  { title: "Job Placement", description: "We connect trained graduates with employers and micro-entrepreneurship.", projectKey: "training", icon: "briefcase", order: 4, link: "/site/training" },
  { title: "OPD & IPD Care", description: "Outpatient and inpatient healthcare for all, with welfare discounts.", projectKey: "medical", icon: "medical", order: 5, link: "/site/medical" },
  { title: "Diagnostics & Pharmacy", description: "Lab tests and subsidised medicines under one roof.", projectKey: "medical", icon: "pill", order: 6, link: "/site/medical" },
];

const seedServices = async () => {
  for (const svc of SERVICES) {
    // Only the destination link is kept in sync on re-seed (it points at the
    // dedicated landing pages); all admin-editable copy stays $setOnInsert so
    // the script never clobbers content edited from the CMS panel.
    const { link, ...rest } = svc;
    await ServiceOffering.updateOne(
      { title: svc.title },
      { $setOnInsert: { ...rest, isActive: true }, $set: { link } },
      { upsert: true },
    );
  }
  log(`services seeded: ${SERVICES.length}`);
};

const NEWS = [
  {
    title: "GBSKS opens new vocational training batch",
    slug: "new-vocational-training-batch",
    excerpt: "A new batch of trainees begins hands-on skills training this month.",
    body: "Our district branch welcomed a new cohort into the vocational training programme. Trainees will complete several months of practical training and receive nationally recognised certification.",
    category: "news",
  },
  {
    title: "Free health camp serves hundreds",
    slug: "free-health-camp",
    excerpt: "A three-day medical camp provided free check-ups and medicine.",
    body: "Doctors, nurses and volunteers came together for a community health camp, offering free consultations, diagnostics and medicines to those who could not otherwise afford care.",
    category: "event",
  },
  // "notice" items are shown on the public Notice Board section of the home page.
  {
    title: "Admission open for the next PHCTP batch",
    slug: "notice-phctp-admission-open",
    excerpt: "Online applications are now open for the upcoming vocational training intake.",
    body: "Applications for the next PHCTP vocational training batch are now open at every branch. Apply online to reserve a seat — limited seats per trade.",
    category: "notice",
  },
  {
    title: "Qurbani & Zakat collection centres open",
    slug: "notice-zakat-collection-open",
    excerpt: "Donate your Zakat and Qurbani through any branch or online via bKash/Nagad.",
    body: "Our Zakat and Qurbani collection centres are now open at all branches. You may also donate online through bKash or Nagad — every contribution is receipted and reported.",
    category: "notice",
  },
];

const seedNews = async () => {
  for (const item of NEWS) {
    await NewsEvent.updateOne(
      { slug: item.slug },
      { $setOnInsert: { ...item, publishedAt: new Date(), isActive: true } },
      { upsert: true },
    );
  }
  log(`news/events seeded: ${NEWS.length}`);
};

const STORIES = [
  { title: "From dropout to skilled electrician", personName: "Rahim Uddin", projectKey: "training", order: 1, story: "After leaving school early, Rahim joined our vocational training programme. Today he runs his own electrical services business and supports his family." },
  { title: "A second chance at education", personName: "Fatema Begum", projectKey: "school", order: 2, story: "With a GBSKS scholarship, Fatema returned to school and is now among the top students in her class." },
  { title: "Care when it mattered most", personName: "Abdul Karim", projectKey: "medical", order: 3, story: "A welfare discount at our clinic made life-saving treatment affordable for Abdul Karim's mother." },
];

const seedStories = async () => {
  for (const item of STORIES) {
    await SuccessStory.updateOne({ title: item.title }, { $setOnInsert: { ...item, isActive: true } }, { upsert: true });
  }
  log(`success stories seeded: ${STORIES.length}`);
};

const CAUSES = [
  { title: "Educate a Child", slug: "educate-a-child", description: "Fund a year of schooling, books and uniforms for a child in need.", targetAmount: 500000, order: 1 },
  { title: "Skills for Employment", slug: "skills-for-employment", description: "Sponsor vocational training that turns into real employment.", targetAmount: 300000, order: 2 },
  { title: "Community Health Fund", slug: "community-health-fund", description: "Support free clinics, medicines and health camps.", targetAmount: 400000, order: 3 },
];

const seedCauses = async () => {
  for (const item of CAUSES) {
    await DonationCause.updateOne({ slug: item.slug }, { $setOnInsert: { ...item, isActive: true } }, { upsert: true });
  }
  log(`donation causes seeded: ${CAUSES.length}`);
};

// Default impact-counter cards. Each is fully editable from the CMS; the
// "auto" cards resolve a live DB count (see publicController.getHome metrics).
const IMPACT_COUNTERS = [
  { label: "School Branches", icon: "school", valueType: "auto", metric: "schoolBranches", order: 1 },
  { label: "Medical Branches", icon: "medical", valueType: "auto", metric: "medicalBranches", order: 2 },
  { label: "Training (PHCTP) Branches", icon: "training", valueType: "auto", metric: "trainingBranches", order: 3 },
  { label: "Total Donors", icon: "heart", valueType: "auto", metric: "donors", order: 4 },
  { label: "Total Organization Staff", icon: "staff", valueType: "auto", metric: "staff", order: 5 },
  { label: "Students & Trainees Served", icon: "award", valueType: "auto", metric: "studentsTrainees", order: 6 },
  { label: "Patients Served", icon: "medical", valueType: "auto", metric: "patients", order: 7 },
];

const seedImpactCounters = async () => {
  for (const item of IMPACT_COUNTERS) {
    await ImpactCounter.updateOne({ label: item.label }, { $setOnInsert: { ...item, isActive: true } }, { upsert: true });
  }
  log(`impact counters seeded: ${IMPACT_COUNTERS.length}`);
};

const run = async () => {
  await awaitConnection("core");
  await seedHomePage();
  await seedAboutPage();
  await seedTransparencyPage();
  await seedTrainingPage();
  await seedMedicalPage();
  await seedServices();
  await seedNews();
  await seedStories();
  await seedCauses();
  await seedImpactCounters();
  log("done.");
};

run()
  .then(async () => {
    await closeConnections();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("[seed:cms] FAILED:", err.message);
    await closeConnections().catch(() => {});
    process.exit(1);
  });
