import type { ComponentType } from "react";

import { template as ownerWelcomeTemplate } from "./owner-welcome";
import { template as planChangeNoticeTemplate } from "./plan-change-notice";
import { template as processingFeeAcceptedTemplate } from "./processing-fee-accepted";
import { template as shopOfflineNoticeTemplate } from "./shop-offline-notice";
import { template as surveyInviteTemplate } from "./survey-invite";

export interface TemplateEntry {
  component: ComponentType<Record<string, unknown>>;
  subject: string | ((data: Record<string, unknown>) => string);
  displayName?: string;
  previewData?: Record<string, unknown>;
  /** Fixed recipient — overrides caller-provided recipientEmail when set. */
  to?: string;
}

/**
 * Template registry — maps template names to their React Email components.
 * Import and register new templates here after creating them in this directory.
 *
 * Example:
 *   import { template as welcomeTemplate } from './welcome'
 *   // then add to TEMPLATES: 'welcome': welcomeTemplate
 */
export const TEMPLATES: Record<string, TemplateEntry> = {
  "owner-welcome": ownerWelcomeTemplate,
  "plan-change-notice": planChangeNoticeTemplate,
  "processing-fee-accepted": processingFeeAcceptedTemplate,
  "shop-offline-notice": shopOfflineNoticeTemplate,
  "survey-invite": surveyInviteTemplate,
};
