import { ObjectId, catalogMeta, define } from "../../shared/schema.js";

// ---------------------------------------------------------------------------
// Public website CONTENT models (Core DB). All are GLOBAL catalogue data —
// fully editable from the Super Admin CMS with zero hard-coding in the UI.
// `sections` is an open, ordered list of typed blocks so new landing-page
// layouts need no code change.
// ---------------------------------------------------------------------------

export const defineCmsPage = (conn) =>
  define(conn, "CmsPage", {
    ...catalogMeta,
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    title: { type: String, required: true, trim: true },
    subtitle: { type: String, default: "" },
    // Optional theme colours stored alongside the landing page (same keys as the
    // organization profile).
    topBarColor: { type: String, default: "#ffffff", trim: true },
    navbarColor: { type: String, default: "#047857", trim: true },
    footerColor: { type: String, default: "#065f46", trim: true },
    primaryColor: { type: String, default: "#059669", trim: true },
    accentColor: { type: String, default: "#d97706", trim: true },
    headingColor: { type: String, default: "#0f172a", trim: true },
    subheadingColor: { type: String, default: "#047857", trim: true },
    hero: {
      eyebrow: { type: String, default: "" },
      heading: { type: String, default: "" },
      subheading: { type: String, default: "" },
      image: { type: String, default: "" },
      ctaLabel: { type: String, default: "" },
      ctaLink: { type: String, default: "" },
      // Multiple slides for the auto-rotating hero banner slider. When empty
      // the single hero.* fields above act as a one-slide fallback, so an
      // existing install keeps working with no data migration.
      slides: [
        {
          image: { type: String, default: "" },
          heading: { type: String, default: "" },
          subheading: { type: String, default: "" },
          ctaLabel: { type: String, default: "" },
          ctaLink: { type: String, default: "" },
        },
      ],
    },
    seo: {
      title: { type: String, default: "" },
      description: { type: String, default: "" },
      keywords: { type: String, default: "" },
    },
    // Ordered, typed blocks. `type` drives how the public site renders each
    // block: hero | text | stats | gallery | faq | map | services | cta.
    sections: [
      {
        key: { type: String, default: "" },
        type: { type: String, default: "text" },
        title: { type: String, default: "" },
        subtitle: { type: String, default: "" },
        body: { type: String, default: "" },
        image: { type: String, default: "" },
        link: { type: String, default: "" },
        items: [
          {
            icon: { type: String, default: "" },
            title: { type: String, default: "" },
            text: { type: String, default: "" },
            value: { type: String, default: "" },
            label: { type: String, default: "" },
            image: { type: String, default: "" },
            link: { type: String, default: "" },
          },
        ],
        order: { type: Number, default: 0 },
        isActive: { type: Boolean, default: true },
      },
    ],
    isPublished: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
  });

export const defineServiceOffering = (conn) =>
  define(conn, "ServiceOffering", {
    ...catalogMeta,
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    icon: { type: String, default: "" },
    image: { type: String, default: "" },
    projectKey: { type: String, default: "general", index: true }, // school | training | medical | general
    link: { type: String, default: "" },
    order: { type: Number, default: 0 },
  });

export const defineNewsEvent = (conn) =>
  define(conn, "NewsEvent", {
    ...catalogMeta,
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    excerpt: { type: String, default: "" },
    body: { type: String, default: "" },
    image: { type: String, default: "" },
    category: { type: String, default: "news", index: true }, // news | event | notice
    // Targeted notice board: which panels may see this item. Empty = untargeted
    // NEWS/EVENT (shown everywhere); a targeted NOTICE only appears on the
    // panels it names (public | school | training | medical | donor).
    targetPanels: { type: [String], default: [] },
    publishedAt: { type: Date, default: Date.now, index: true },
    order: { type: Number, default: 0 },
  });

export const defineSuccessStory = (conn) =>
  define(conn, "SuccessStory", {
    ...catalogMeta,
    title: { type: String, required: true, trim: true },
    personName: { type: String, default: "" },
    photo: { type: String, default: "" },
    story: { type: String, default: "" },
    projectKey: { type: String, default: "general", index: true },
    order: { type: Number, default: 0 },
  });

// The main landing page's Impact Counter Grid. Each card is fully CMS-managed
// (add / edit / delete / reorder). `valueType: "auto"` resolves a live DB count
// (metric), while "custom" shows the fixed `value` — so a card can be a live
// figure or a hand-entered number, always under the Super Admin's control.
export const defineImpactCounter = (conn) =>
  define(conn, "ImpactCounter", {
    ...catalogMeta,
    label: { type: String, required: true, trim: true },
    icon: { type: String, default: "building" },
    valueType: { type: String, default: "auto" }, // auto | custom
    metric: { type: String, default: "" }, // schoolBranches | medicalBranches | trainingBranches | branches | donors | staff | studentsTrainees | students | trainees | patients
    value: { type: Number, default: 0 },
    suffix: { type: String, default: "" },
    order: { type: Number, default: 0 },
  });

// The public GALLERY — a flat, fully CMS-managed list of photo cards. Each card
// carries a Cloudinary image, a Heading (title) and a Paragraph (text), shown in
// a 4-column grid on the home page and the dedicated /site/gallery page.
export const defineGalleryItem = (conn) =>
  define(conn, "GalleryItem", {
    ...catalogMeta,
    title: { type: String, default: "", trim: true },
    text: { type: String, default: "" },
    image: { type: String, default: "" },
    order: { type: Number, default: 0 },
  });

// The ABOUT content — a SINGLETON (one document) shared by the home page's
// About section and the dedicated /site/about page: organization story, mission,
// vision, a leadership message and up to 10 slider images. Fully CMS-managed.
export const defineAboutContent = (conn) =>
  define(conn, "AboutContent", {
    ...catalogMeta,
    heading: { type: String, default: "" },
    subheading: { type: String, default: "" },
    story: { type: String, default: "" },
    missionTitle: { type: String, default: "Our Mission" },
    missionText: { type: String, default: "" },
    visionTitle: { type: String, default: "Our Vision" },
    visionText: { type: String, default: "" },
    leadershipName: { type: String, default: "" },
    leadershipTitle: { type: String, default: "" },
    leadershipMessage: { type: String, default: "" },
    leadershipPhoto: { type: String, default: "" },
    // Up to 10 slider images (CMS-enforced cap); each may carry a caption.
    images: [
      {
        image: { type: String, default: "" },
        caption: { type: String, default: "" },
      },
    ],
  });
