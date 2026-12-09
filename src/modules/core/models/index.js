import { getConnection } from "../../../config/connections.js";
import defineOrganization from "./organization.js";
import defineBranch from "./branch.js";
import defineProject from "./project.js";
import defineIdentity from "./identity.js";
import defineRole from "./role.js";
import definePermission from "./permission.js";
import defineCoreSession from "./coreSession.js";
import defineCoreCounter from "./coreCounter.js";
import defineCoreAuditLog from "./coreAuditLog.js";
import { defineCmsPage, defineServiceOffering, defineNewsEvent, defineSuccessStory, defineImpactCounter, defineGalleryItem, defineAboutContent } from "./content.js";
import { defineDonationCause, defineDonation, defineDonationImpact, defineContactMessage, definePublicApplication } from "./engagement.js";

// Every core model is compiled on the DEDICATED core connection (its own
// database), never on the default/school connection.
const coreConnection = getConnection("core");
if (!coreConnection) {
  throw new Error("[core] The core database connection is unavailable — check MONGO_URI.");
}

export const Organization = defineOrganization(coreConnection);
export const Branch = defineBranch(coreConnection);
export const Project = defineProject(coreConnection);
export const Identity = defineIdentity(coreConnection);
export const Role = defineRole(coreConnection);
export const Permission = definePermission(coreConnection);
export const CoreSession = defineCoreSession(coreConnection);
export const CoreCounter = defineCoreCounter(coreConnection);
export const CoreAuditLog = defineCoreAuditLog(coreConnection);

// Public website content + engagement (all editable from the CMS).
export const CmsPage = defineCmsPage(coreConnection);
export const ServiceOffering = defineServiceOffering(coreConnection);
export const NewsEvent = defineNewsEvent(coreConnection);
export const SuccessStory = defineSuccessStory(coreConnection);
export const ImpactCounter = defineImpactCounter(coreConnection);
export const GalleryItem = defineGalleryItem(coreConnection);
export const AboutContent = defineAboutContent(coreConnection);
export const DonationCause = defineDonationCause(coreConnection);
export const Donation = defineDonation(coreConnection);
export const DonationImpact = defineDonationImpact(coreConnection);
export const ContactMessage = defineContactMessage(coreConnection);
export const PublicApplication = definePublicApplication(coreConnection);

export const coreConnectionRef = coreConnection;

export default {
  Organization,
  Branch,
  Project,
  Identity,
  Role,
  Permission,
  CoreSession,
  CoreCounter,
  CoreAuditLog,
  CmsPage,
  ServiceOffering,
  NewsEvent,
  SuccessStory,
  ImpactCounter,
  GalleryItem,
  AboutContent,
  DonationCause,
  Donation,
  DonationImpact,
  ContactMessage,
  PublicApplication,
};
